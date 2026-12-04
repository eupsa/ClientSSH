import { open, readFile, rename, stat } from 'node:fs/promises'
import { join } from 'node:path'
import {
  CryptoError,
  DEFAULT_KDF,
  VAULT_MAGIC,
  decryptWithPassword,
  makeSlot,
  newDataKey,
  newRecoveryCode,
  normalizeRecoveryCode,
  open2,
  openSlot,
  parse2,
  seal2,
  type Header2,
  type KdfParams,
  type Parsed2,
  type Slot
} from './crypto.ts'
import type { AuthType, ErrorCode, Group } from '../shared/vault'
import { DEFAULT_PREFS, sanitizePrefs, type Prefs } from '../shared/prefs.ts'
import type { Snippet } from '../shared/autocomplete.ts'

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
  autocomplete?: false // autocomplete desligado só nesta conexão (I.autocomplete)
}

export interface VaultData {
  schemaVersion: number
  connections: Connection[]
  groups: Group[]
  // "host:port" → fingerprint SHA256 (SPEC §V7)
  knownHosts: Record<string, string>
  prefs: Prefs
  // I.autocomplete: id da conexão → comandos digitados (mais recente primeiro, sem segredos, V22)
  history: Record<string, string[]>
  snippets: Snippet[]
}

export function emptyVault(): VaultData {
  return {
    schemaVersion: SCHEMA_VERSION,
    connections: [],
    groups: [],
    knownHosts: {},
    history: {},
    snippets: [],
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
  dk: Buffer
  header: Header2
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

  // Cria o cofre (I.vaultfmt2) e devolve a chave de recuperação, p/ mostrar uma única vez (V16).
  async create(password: string): Promise<string> {
    if (await this.exists()) throw new VaultError('exists')
    const dk = newDataKey()
    const code = newRecoveryCode()
    const header: Header2 = {
      v: 2,
      slots: { password: await makeSlot(password, dk, this.kdf), recovery: await makeSlot(code, dk, this.kdf) }
    }
    const data = emptyVault()
    await this.write(seal2(header, dk, encode(data)))
    this.start({ dk, header, data })
    return code
  }

  async unlock(password: string): Promise<void> {
    const buf = await this.read()
    if (buf.toString('ascii', 0, 6) === VAULT_MAGIC) return this.migrate(buf, password)
    const parsed = parsed2(buf)
    const dk = await openSlot(parsed.header.slots.password, password).catch(authFailed)
    this.start({ dk, header: parsed.header, data: body(parsed, dk) })
  }

  // Touch ID (I.bio): DK vinda do safeStorage. Não abre → auth-failed (bio.bin velho).
  async unlockWithKey(key: Buffer): Promise<void> {
    const parsed = parsed2(await this.read())
    let plain: Buffer
    try {
      plain = open2(parsed, key)
    } catch {
      throw new VaultError('auth-failed')
    }
    this.start({ dk: Buffer.from(key), header: parsed.header, data: decode(plain) })
  }

  // Esqueci a senha: chave de recuperação abre a DK e vira uma senha mestra nova (V15).
  async recover(code: string, password: string): Promise<void> {
    const norm = normalizeRecoveryCode(code)
    const parsed = parsed2(await this.read())
    const slot = parsed.header.slots.recovery
    if (!norm || !slot) throw new VaultError('auth-failed')
    const dk = await openSlot(slot, norm).catch(authFailed)
    const data = body(parsed, dk)
    const header: Header2 = { ...parsed.header, slots: { ...parsed.header.slots, password: await makeSlot(password, dk, this.kdf) } }
    await this.write(seal2(header, dk, encode(data)))
    this.start({ dk, header, data })
  }

  async hasRecovery(): Promise<boolean> {
    if (this.session) return !!this.session.header.slots.recovery
    try {
      return !!parse2(await readFile(this.file)).header.slots.recovery
    } catch {
      return false
    }
  }

  // Troca a senha mestra: confere a atual no slot e reescreve só o slot (V15).
  async changePassword(current: string, next: string): Promise<void> {
    const s = await this.verify(current)
    await this.replaceSlot(s, 'password', await makeSlot(next, s.dk, this.kdf))
  }

  // Gera chave de recuperação nova (a antiga deixa de valer). Pede a senha mestra.
  async newRecovery(password: string): Promise<string> {
    const s = await this.verify(password)
    const code = newRecoveryCode()
    await this.replaceSlot(s, 'recovery', await makeSlot(code, s.dk, this.kdf))
    return code
  }

  // Cópia da DK p/ o Touch ID guardar no safeStorage. Só o main vê (V1).
  dataKey(): Buffer {
    if (!this.session) throw new VaultError('locked')
    return Buffer.from(this.session.dk)
  }

  // Começar do zero (I.reset): tranca e tira o cofre do caminho sem apagar.
  async reset(): Promise<void> {
    this.lock()
    await this.saving
    if (await this.exists()) await rename(this.file, `${this.file}.${Date.now()}.old`)
  }

  private async verify(password: string): Promise<Session> {
    const s = this.session
    if (!s) throw new VaultError('locked')
    const dk = await openSlot(s.header.slots.password, password).catch(authFailed)
    dk.fill(0)
    if (this.session !== s) throw new VaultError('locked') // trancou no meio
    return s
  }

  private async replaceSlot(s: Session, name: 'password' | 'recovery', slot: Slot): Promise<void> {
    if (this.session !== s) throw new VaultError('locked')
    const header: Header2 = { ...s.header, slots: { ...s.header.slots, [name]: slot } }
    await this.write(seal2(header, s.dk, encode(s.data)))
    s.header = header
    this.touch()
  }

  // CSSHV1 → CSSHV2: a chave antiga (scrypt da senha) vira o embrulho do slot de senha.
  private async migrate(buf: Buffer, password: string): Promise<void> {
    let opened
    try {
      opened = await decryptWithPassword(buf, VAULT_MAGIC, password)
    } catch (e) {
      if (e instanceof CryptoError && e.code === 'auth-failed') throw new VaultError('auth-failed')
      throw new VaultError('corrupt')
    }
    const data = decode(opened.plaintext)
    opened.plaintext.fill(0)
    const dk = newDataKey()
    const header: Header2 = { v: 2, slots: { password: await makeSlot('', dk, opened.params, opened.salt, opened.key) } }
    opened.key.fill(0)
    await this.write(seal2(header, dk, encode(data)))
    this.start({ dk, header, data })
  }

  private async read(): Promise<Buffer> {
    try {
      return await readFile(this.file)
    } catch {
      throw new VaultError('missing')
    }
  }

  // Gravações em fila p/ nunca intercalar no mesmo .tmp.
  private write(sealed: Buffer): Promise<void> {
    const job = this.saving.then(() => atomicWrite(this.file, sealed))
    this.saving = job.catch(() => {})
    return job
  }

  // V5: zera a chave da memória. Sessões SSH abertas não dependem do cofre.
  lock(): void {
    if (!this.session) return
    this.session.dk.fill(0)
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
    const job = this.write(seal2(s.header, s.dk, encode(s.data)))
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

function authFailed(e: unknown): never {
  if (e instanceof CryptoError && e.code === 'auth-failed') throw new VaultError('auth-failed')
  throw e
}

function parsed2(buf: Buffer): Parsed2 {
  try {
    return parse2(buf)
  } catch {
    throw new VaultError('corrupt')
  }
}

// Slot abriu mas o corpo não: arquivo adulterado/corrompido.
function body(p: Parsed2, dk: Buffer): VaultData {
  try {
    return decode(open2(p, dk))
  } catch (e) {
    if (e instanceof VaultError) throw e
    throw new VaultError('corrupt')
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
  const out = { ...emptyVault(), ...d, prefs: sanitizePrefs(d.prefs) }
  // campos novos (cofre de versão anterior) ou corrompidos voltam vazios
  if (!out.history || typeof out.history !== 'object' || Array.isArray(out.history)) out.history = {}
  if (!Array.isArray(out.snippets)) out.snippets = []
  return out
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
