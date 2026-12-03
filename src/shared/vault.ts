// Tipos compartilhados main/preload/renderer. Nada de segredo trafega p/ o renderer (SPEC §V1).

export type VaultStatus = { exists: boolean; unlocked: boolean }

export type VaultErrorCode =
  | 'exists'
  | 'missing'
  | 'locked'
  | 'weak-password'
  | 'invalid-input'
  | 'auth-failed'
  | 'corrupt'
  | 'newer-schema'

export type Result = { ok: true } | { ok: false; error: VaultErrorCode }

export const MIN_PASSWORD = 8
