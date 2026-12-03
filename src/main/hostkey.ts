import { createHash } from 'node:crypto'

// Fingerprint no formato do OpenSSH: "SHA256:<base64 sem padding>".
export function fingerprint(key: Buffer): string {
  return 'SHA256:' + createHash('sha256').update(key).digest('base64').replace(/=+$/, '')
}

// Tipo da chave = 1ª string do blob no formato SSH (uint32 tamanho + texto).
export function keyType(key: Buffer): string {
  if (key.length < 4) return 'desconhecido'
  const len = key.readUInt32BE(0)
  return len > 0 && len < 64 && key.length >= 4 + len ? key.toString('ascii', 4, 4 + len) : 'desconhecido'
}

export const hostId = (host: string, port: number): string => `${host.toLowerCase()}:${port}`

export type HostKeyStatus = 'known' | 'new' | 'changed'

// V7
export function checkHostKey(known: Record<string, string>, id: string, fp: string): HostKeyStatus {
  const saved = known[id]
  if (saved === undefined) return 'new'
  return saved === fp ? 'known' : 'changed'
}
