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
function checkParams({ N, r, p }: KdfParams): void {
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
