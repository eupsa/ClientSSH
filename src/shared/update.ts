// Atualização automática (SPEC I.update). Estado que o main manda para a interface.

// auto: baixa e instala sozinho (Windows NSIS, AppImage, .deb).
// manual: só avisa e abre o download no navegador (mac sem assinatura Apple, Windows portátil).
// off: app fora do pacote (dev) ou formato sem atualização.
export type UpdateMode = 'auto' | 'manual' | 'off'
export type UpdatePhase = 'idle' | 'checking' | 'none' | 'available' | 'downloading' | 'ready' | 'error'
export type UpdateError = 'offline' | 'failed'

export interface UpdateState {
  mode: UpdateMode
  phase: UpdatePhase
  current: string // versão instalada
  version?: string // versão nova
  percent?: number
  error?: UpdateError
  autoCheck: boolean // procurar sozinho (preferência, fora do cofre)
}

export const UPDATE_REPO = 'eupsa/ClientSSH'
