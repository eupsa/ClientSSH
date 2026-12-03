import { isAbsolute } from 'node:path'
import { VaultError } from './vault.ts'

// Fronteira de confiança (SPEC §V10): caminhos vindos do renderer.
const MAX = 4096

function bad(): never {
  throw new VaultError('invalid-input')
}

export function remotePath(v: unknown): string {
  if (typeof v !== 'string' || !v.startsWith('/') || v.length > MAX || v.includes('\0')) bad()
  return v
}

export function localPath(v: unknown): string {
  if (typeof v !== 'string' || !isAbsolute(v) || v.length > MAX || v.includes('\0')) bad()
  return v
}

// Nome de um item (mkdir/rename): sem separador, sem "." / "..".
export function itemName(v: unknown): string {
  if (typeof v !== 'string') bad()
  const s = v.trim()
  if (!s || s.length > 255 || s === '.' || s === '..' || /[/\\\0]/.test(s)) bad()
  return s
}

export function names(v: unknown): string[] {
  if (!Array.isArray(v) || v.length === 0 || v.length > 10_000) bad()
  return v.map(itemName)
}
