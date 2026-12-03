export type SessionStatus = 'connecting' | 'verifying' | 'ready' | 'closed' | 'error'

export interface StatusEvent {
  sessionId: string
  status: SessionStatus
  message?: string
}

export interface HostKeyPrompt {
  sessionId: string
  host: string
  port: number
  keyType: string
  fingerprint: string
  // fingerprint salvo antes, quando a chave mudou
  previous?: string
}
