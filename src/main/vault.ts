import { open, readFile, rename, stat } from 'node:fs/promises'
import { join } from 'node:path'
import {
  CryptoError,
  DEFAULT_KDF,
  VAULT_MAGIC,
  decryptWithPassword,
  encryptWithPassword,
  seal,
  type KdfParams
} from './crypto.ts'
import type { AuthType, ErrorCode, Group } from '../shared/vault'
import { DEFAULT_PREFS, sanitizePrefs, type Prefs } from '../shared/prefs.ts'
import { timingSafeEqual } from 'node:crypto'
import { deriveKey, newSalt } from './crypto.ts'

export const SCHEMA_VERSION = 1

export interface Connection {
  id: string
  name: string
  host: string
  port: number
  username: string
  groupId?: string
  authType: AuthType
  password?: string
  privateKey?: string
  passphrase?: string
}


export interface VaultData {
  schemaVersion: number
  connections: Connection[]
  groups: Group[]
  // "host:port" → fingerprint SHA256 (SPEC §V7)
  knownHosts: Record<string, string>
  prefs: Prefs
}

export function emptyVault(): VaultData {
  return {
    schemaVersion: SCHEMA_VERSION,
    connections: [],
    groups: [],
    knownHosts: {},
    prefs: structuredClone(DEFAULT_PREFS)
  }
}

export class VaultError extends Error {
  code: ErrorCode
  constructor(code: ErrorCode) {
    super(code)
    this.name = 'VaultError'
    this.code = code
  }
}

interface Session {
  key: Buffer
  salt: Buffer
  params: KdfParams
  data: VaultData
}

export class Vault {
  readonly file: string
  private kdf: KdfParams
  private session: Session | null = null
  private saving: Promise<void> = Promise.resolve()
  private idleTimer: ReturnType<typeof setTimeout> | null = null
  onLock: () => void = () => {}

  constructor(dir: string, kdf: KdfParams = DEFAULT_KDF) {
    this.file = join(dir, 'vault.bin')
    this.kdf = kdf
  }

  async exists(): Promise<boolean> {
    return stat(this.file).then(
      () => true,
      () => false
    )
  }

  get unlocked(): boolean {
    return this.session !== null
  }

  get data(): VaultData {
    if (!this.session) throw new VaultError('locked')
    return this.session.data
  }

  async create(password: string): Promise<void> {
    if (await this.exists()) throw new VaultError('exists')
    const data = emptyVault()
    const r = await encryptWithPassword(VAULT_MAGIC, password, encode(data), this.kdf)
    await atomicWrite(this.file, r.sealed)
    this.start({ key: r.key, salt: r.salt, params: r.params, data })
  }

  async unlock(password: string): Promise<void> {
    let buf: Buffer
    try {
      buf = await readFile(this.file)
    } catch {
      throw new VaultError('missing')
    }
    let opened
    try {
      opened = await decryptWithPassword(buf, VAULT_MAGIC, password)
    } catch (e) {
      if (e instanceof CryptoError && e.code === 'auth-failed') throw new VaultError('auth-failed')
      throw new VaultError('corrupt')
    }
    const data = decode(opened.plaintext)
    opened.plaintext.fill(0)
    this.start({ key: opened.key, salt: opened.salt, params: opened.params, data })
  }

  // Troca a senha mestra: confere a atual contra a chave em memória, gera sal/chave novos e regrava.
  async changePassword(current: string, next: string): Promise<void> {
    const s = this.session
    if (!s) throw new VaultError('locked')
    const check = await deriveKey(current, s.salt, s.params)
    const same = check.length === s.key.length && timingSafeEqual(check, s.key)
    check.fill(0)
    if (!same) throw new VaultError('auth-failed')
    const salt = newSalt()
    const key = await deriveKey(next, salt, this.kdf)
    if (this.session !== s) {
      key.fill(0)
      throw new VaultError('locked') // trancou no meio
    }
    const sealed = seal(VAULT_MAGIC, key, salt, this.kdf, encode(s.data))
    const job = this.saving.then(() => atomicWrite(this.file, sealed))
    this.saving = job.catch(() => {})
    await job
    s.key.fill(0)
    s.key = key
    s.salt = salt
    s.params = this.kdf
    this.touch()
  }

  // V5: zera a chave da memória. Sessões SSH abertas não dependem do cofre.
  lock(): void {
    if (!this.session) return
    this.session.key.fill(0)
    this.session = null
    this.clearIdle()
    this.onLock()
  }

  // Muda os dados e grava. Gravações ficam em fila p/ nunca intercalar no mesmo .tmp.
  update<T>(mutate: (d: VaultData) => T): Promise<T> {
    const s = this.session
    if (!s) return Promise.reject(new VaultError('locked'))
    let out: T
    try {
      out = mutate(s.data)
    } catch (e) {
      return Promise.reject(e)
    }
    // Cifra já: um lock() antes da fila andar zera a chave e gravaria lixo.
    const sealed = seal(VAULT_MAGIC, s.key, s.salt, s.params, encode(s.data))
    const job = this.saving.then(() => atomicWrite(this.file, sealed))
    this.saving = job.catch(() => {})
    this.touch()
    return job.then(() => out)
  }

  // Atividade do usuário: reinicia o contador de auto-lock.
  touch(): void {
    if (!this.session) return
    this.clearIdle()
    const min = this.session.data.prefs.autoLockMinutes
    if (min > 0) {
      // unref: o timer sozinho não segura o processo vivo
      this.idleTimer = setTimeout(() => this.lock(), min * 60_000)
      this.idleTimer.unref?.()
    }
  }

  private start(s: Session): void {
    this.session = s
    this.touch()
  }

  private clearIdle(): void {
    if (this.idleTimer) clearTimeout(this.idleTimer)
    this.idleTimer = null
  }
}

function encode(d: VaultData): Buffer {
  return Buffer.from(JSON.stringify(d), 'utf8')
}

function decode(buf: Buffer): VaultData {
  let d: VaultData
  try {
    d = JSON.parse(buf.toString('utf8'))
  } catch {
    throw new VaultError('corrupt')
  }
  if (typeof d?.schemaVersion !== 'number') throw new VaultError('corrupt')
  // V9: versão maior = cofre gravado por app mais novo; não arriscar perder campos.
  if (d.schemaVersion > SCHEMA_VERSION) throw new VaultError('newer-schema')
  return { ...emptyVault(), ...d, prefs: sanitizePrefs(d.prefs) }
}

// V6: grava em .tmp, fsync, rename. Crash no meio deixa o vault.bin anterior intacto.
export async function atomicWrite(file: string, buf: Buffer): Promise<void> {
  const tmp = `${file}.tmp`
  const fh = await open(tmp, 'w', 0o600)
  try {
    await fh.writeFile(buf)
    await fh.sync()
  } finally {
    await fh.close()
  }
  await rename(tmp, file)
}
