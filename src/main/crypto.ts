import { createCipheriv, createDecipheriv, randomBytes, scrypt } from 'node:crypto'

// Formato binário (SPEC §I.vaultfmt):
// magic(6) | ver u8 | N u32 | r u32 | p u32 | salt 16 | iv 12 | tag 16 | ciphertext
// AAD do GCM = tudo antes do tag (magic..iv), então adulterar o header invalida o arquivo.

export const VAULT_MAGIC = 'CSSHV1'
export const EXPORT_MAGIC = 'CSSHX1'
const VERSION = 1
const SALT_LEN = 16
const IV_LEN = 12
const TAG_LEN = 16
const KEY_LEN = 32
const HEADER_LEN = 6 + 1 + 12 + SALT_LEN + IV_LEN

export interface KdfParams {
  N: number
  r: number
  p: number
}

// §I.kdf
export const DEFAULT_KDF: KdfParams = { N: 2 ** 17, r: 8, p: 1 }
const MAX_MEM = 256 * 1024 * 1024

export type CryptoErrorCode = 'bad-format' | 'bad-version' | 'bad-params' | 'auth-failed'

export class CryptoError extends Error {
  code: CryptoErrorCode
  constructor(code: CryptoErrorCode, message: string) {
    super(message)
    this.name = 'CryptoError'
    this.code = code
  }
}

// Limites p/ um arquivo importado malicioso não travar o app com scrypt gigante.
export function checkParams({ N, r, p }: KdfParams): void {
  const powerOf2 = N > 1 && (N & (N - 1)) === 0
  if (!powerOf2 || N > 2 ** 20 || r < 1 || r > 32 || p < 1 || p > 16 || 128 * N * r > MAX_MEM) {
    throw new CryptoError('bad-params', 'Parâmetros de derivação de chave inválidos')
  }
}

export function deriveKey(password: string, salt: Buffer, params: KdfParams): Promise<Buffer> {
  checkParams(params)
  return new Promise((resolve, reject) => {
    scrypt(password.normalize('NFC'), salt, KEY_LEN, { ...params, maxmem: MAX_MEM }, (err, key) =>
      err ? reject(err) : resolve(key)
    )
  })
}

export function newSalt(): Buffer {
  return randomBytes(SALT_LEN)
}

// V3: IV aleatório novo a cada chamada.
export function seal(
  magic: string,
  key: Buffer,
  salt: Buffer,
  params: KdfParams,
  plaintext: Buffer
): Buffer {
  const header = Buffer.alloc(HEADER_LEN)
  let o = header.write(magic, 0, 'ascii')
  o = header.writeUInt8(VERSION, o)
  o = header.writeUInt32BE(params.N, o)
  o = header.writeUInt32BE(params.r, o)
  o = header.writeUInt32BE(params.p, o)
  o += salt.copy(header, o)
  randomBytes(IV_LEN).copy(header, o)

  const iv = header.subarray(HEADER_LEN - IV_LEN)
  const cipher = createCipheriv('aes-256-gcm', key, iv).setAAD(header)
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()])
  return Buffer.concat([header, cipher.getAuthTag(), ciphertext])
}

export interface Parsed {
  params: KdfParams
  salt: Buffer
  header: Buffer
  tag: Buffer
  ciphertext: Buffer
}

export function parse(buf: Buffer, magic: string): Parsed {
  if (buf.length < HEADER_LEN + TAG_LEN || buf.toString('ascii', 0, 6) !== magic) {
    throw new CryptoError('bad-format', 'Arquivo não reconhecido')
  }
  if (buf.readUInt8(6) !== VERSION) {
    throw new CryptoError('bad-version', 'Versão de arquivo não suportada')
  }
  const params = { N: buf.readUInt32BE(7), r: buf.readUInt32BE(11), p: buf.readUInt32BE(15) }
  checkParams(params)
  return {
    params,
    salt: Buffer.from(buf.subarray(19, 19 + SALT_LEN)),
    header: buf.subarray(0, HEADER_LEN),
    tag: buf.subarray(HEADER_LEN, HEADER_LEN + TAG_LEN),
    ciphertext: buf.subarray(HEADER_LEN + TAG_LEN)
  }
}

export function openWithKey(parsed: Parsed, key: Buffer): Buffer {
  const iv = parsed.header.subarray(HEADER_LEN - IV_LEN)
  const decipher = createDecipheriv('aes-256-gcm', key, iv).setAAD(parsed.header)
  decipher.setAuthTag(parsed.tag)
  try {
    return Buffer.concat([decipher.update(parsed.ciphertext), decipher.final()])
  } catch {
    // Senha errada e arquivo adulterado são indistinguíveis no GCM.
    throw new CryptoError('auth-failed', 'Senha incorreta ou arquivo corrompido')
  }
}

export interface Opened {
  plaintext: Buffer
  key: Buffer
  salt: Buffer
  params: KdfParams
}

export async function encryptWithPassword(
  magic: string,
  password: string,
  plaintext: Buffer,
  params: KdfParams = DEFAULT_KDF
): Promise<Opened & { sealed: Buffer }> {
  const salt = newSalt()
  const key = await deriveKey(password, salt, params)
  return { sealed: seal(magic, key, salt, params, plaintext), plaintext, key, salt, params }
}

export async function decryptWithPassword(
  buf: Buffer,
  magic: string,
  password: string
): Promise<Opened> {
  const parsed = parse(buf, magic)
  const key = await deriveKey(password, parsed.salt, parsed.params)
  return { plaintext: openWithKey(parsed, key), key, salt: parsed.salt, params: parsed.params }
}

// ---- Formato CSSHV2 (SPEC §I.vaultfmt2): chave de dados (DK) aleatória + slots que a embrulham ----
// magic(6) | headerLen u32 | header JSON | iv 12 | tag 16 | ciphertext. AAD = magic..header.

export const VAULT2_MAGIC = 'CSSHV2'

export interface Slot extends KdfParams {
  salt: string
  iv: string
  tag: string
  wrapped: string
}

export interface Header2 {
  v: 2
  slots: { password: Slot; recovery?: Slot }
}

export function newDataKey(): Buffer {
  return randomBytes(KEY_LEN)
}

// Embrulha a DK com a chave derivada do segredo (senha mestra ou chave de recuperação).
export async function makeSlot(
  secret: string,
  dk: Buffer,
  params: KdfParams,
  salt: Buffer = newSalt(),
  kek?: Buffer
): Promise<Slot> {
  const k = kek ?? (await deriveKey(secret, salt, params))
  const iv = randomBytes(IV_LEN)
  const c = createCipheriv('aes-256-gcm', k, iv)
  const wrapped = Buffer.concat([c.update(dk), c.final()])
  if (!kek) k.fill(0)
  const b64 = (b: Buffer): string => b.toString('base64')
  return { ...params, salt: b64(salt), iv: b64(iv), tag: b64(c.getAuthTag()), wrapped: b64(wrapped) }
}

export async function openSlot(slot: Slot, secret: string): Promise<Buffer> {
  const params = { N: slot.N, r: slot.r, p: slot.p }
  const k = await deriveKey(secret, Buffer.from(slot.salt, 'base64'), params)
  const d = createDecipheriv('aes-256-gcm', k, Buffer.from(slot.iv, 'base64'))
  d.setAuthTag(Buffer.from(slot.tag, 'base64'))
  try {
    return Buffer.concat([d.update(Buffer.from(slot.wrapped, 'base64')), d.final()])
  } catch {
    throw new CryptoError('auth-failed', 'Senha incorreta')
  } finally {
    k.fill(0)
  }
}

export function seal2(header: Header2, dk: Buffer, plaintext: Buffer): Buffer {
  const json = Buffer.from(JSON.stringify(header), 'utf8')
  const head = Buffer.alloc(10)
  head.write(VAULT2_MAGIC, 0, 'ascii')
  head.writeUInt32BE(json.length, 6)
  const aad = Buffer.concat([head, json])
  const iv = randomBytes(IV_LEN) // V3
  const c = createCipheriv('aes-256-gcm', dk, iv).setAAD(aad)
  const ct = Buffer.concat([c.update(plaintext), c.final()])
  return Buffer.concat([aad, iv, c.getAuthTag(), ct])
}

export interface Parsed2 {
  header: Header2
  aad: Buffer
  iv: Buffer
  tag: Buffer
  ciphertext: Buffer
}

function checkSlot(s: unknown): asserts s is Slot {
  const o = s as Slot
  if (!o || typeof o !== 'object' || ![o.salt, o.iv, o.tag, o.wrapped].every((x) => typeof x === 'string')) {
    throw new CryptoError('bad-format', 'Arquivo não reconhecido')
  }
  checkParams({ N: o.N, r: o.r, p: o.p })
}

export function parse2(buf: Buffer): Parsed2 {
  const bad = (): never => {
    throw new CryptoError('bad-format', 'Arquivo não reconhecido')
  }
  if (buf.length < 10 || buf.toString('ascii', 0, 6) !== VAULT2_MAGIC) bad()
  const len = buf.readUInt32BE(6)
  const end = 10 + len
  if (len > 64 * 1024 || buf.length < end + IV_LEN + TAG_LEN) bad()
  let header: Header2
  try {
    header = JSON.parse(buf.toString('utf8', 10, end))
  } catch {
    return bad()
  }
  if (header?.v !== 2) throw new CryptoError('bad-version', 'Versão de arquivo não suportada')
  checkSlot(header.slots?.password)
  if (header.slots.recovery !== undefined) checkSlot(header.slots.recovery)
  return {
    header,
    aad: buf.subarray(0, end),
    iv: buf.subarray(end, end + IV_LEN),
    tag: buf.subarray(end + IV_LEN, end + IV_LEN + TAG_LEN),
    ciphertext: buf.subarray(end + IV_LEN + TAG_LEN)
  }
}

export function open2(p: Parsed2, dk: Buffer): Buffer {
  const d = createDecipheriv('aes-256-gcm', dk, p.iv).setAAD(p.aad)
  d.setAuthTag(p.tag)
  try {
    return Buffer.concat([d.update(p.ciphertext), d.final()])
  } catch {
    throw new CryptoError('auth-failed', 'Arquivo corrompido')
  }
}

// ---- Chave de recuperação (SPEC §I.recovery): 120 bits em base32 Crockford, 6 grupos de 4 ----
const B32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'

export function newRecoveryCode(): string {
  const bytes = randomBytes(15)
  let bits = 0
  let acc = 0
  let out = ''
  for (const b of bytes) {
    acc = (acc << 8) | b
    bits += 8
    while (bits >= 5) {
      out += B32[(acc >>> (bits - 5)) & 31]
      bits -= 5
    }
  }
  return out.match(/.{4}/g)!.join('-')
}

// Tolera minúscula, espaço, sem hífen e as trocas comuns O→0, I/L→1. Inválida → null.
export function normalizeRecoveryCode(s: string): string | null {
  const c = s.toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1')
  if (c.length !== 24 || [...c].some((ch) => !B32.includes(ch))) return null
  return c.match(/.{4}/g)!.join('-')
}
