// Tipos compartilhados main/preload/renderer. Nada de segredo trafega p/ o renderer (SPEC §V1).

export type VaultStatus = {
  exists: boolean
  unlocked: boolean
  // cofre tem chave de recuperação (I.recovery)
  recovery: boolean
  // Touch ID ligado / disponível neste Mac (I.bio)
  bio: boolean
  bioAvailable: boolean
}

export type ErrorCode =
  | 'exists'
  | 'missing'
  | 'locked'
  | 'weak-password'
  | 'invalid-input'
  | 'invalid-key'
  | 'not-found'
  | 'auth-failed'
  | 'corrupt'
  | 'newer-schema'
  | 'denied'
  | 'failed'
  | 'session-closed'
  | 'bad-file'
  | 'newer-file'
  | 'key-needs-passphrase'
  | 'bad-passphrase'

export type Result<T = undefined> = { ok: true; value: T } | { ok: false; error: ErrorCode }

export const MIN_PASSWORD = 8

export type AuthType = 'password' | 'key'

export interface Group {
  id: string
  name: string
}

// O que o renderer vê de uma conexão: só flags no lugar dos segredos.
export interface ConnMeta {
  id: string
  name: string
  host: string
  port: number
  username: string
  groupId?: string
  authType: AuthType
  hasPassword: boolean
  hasKey: boolean
  hasPassphrase: boolean
  autocomplete: boolean // I.autocomplete ligado nesta conexão
}

// Segredos: undefined = manter o atual, '' = apagar, texto = substituir.
export interface ConnInput {
  id?: string
  name: string
  host: string
  port: number
  username: string
  groupId?: string
  authType: AuthType
  password?: string
  privateKey?: string
  keyPath?: string
  passphrase?: string
  autocomplete?: boolean // undefined = manter
}

export interface ConnList {
  groups: Group[]
  connections: ConnMeta[]
}

// Prévia do ~/.ssh/config: só flags, nunca a chave (V1).
export interface SshImportHost {
  alias: string
  host: string
  port: number
  username: string
  auth: 'key' | 'key-locked' | 'password'
  exists: boolean
}

export interface SshImportPreview {
  hosts: SshImportHost[]
  skipped: { include: boolean; match: boolean }
}

// Importação de .clientssh (SPEC I.export, V8)
export type ImportMode = 'merge' | 'replace'

export interface ImportSummary {
  exportedAt: string
  connections: number
  groups: number
  knownHosts: number
  conflicts: number // ids que já existem neste cofre
}
