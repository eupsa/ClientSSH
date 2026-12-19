export type SessionStatus = 'connecting' | 'verifying' | 'ready' | 'closed' | 'error'

export interface StatusEvent {
  sessionId: string
  status: SessionStatus
  message?: string
  // V26: queda de rede (não auth, não chave recusada, não exit do shell) → pode reconectar sozinho
  retry?: boolean
}

// V26: reconexão automática. Espera 1, 2, 4, 8, 16, 30 s (teto) com ±20% de variação, até RECONNECT_MAX tentativas.
export const RECONNECT_MAX = 10
export function reconnectDelay(attempt: number, rnd: number = Math.random()): number {
  const base = Math.min(1000 * 2 ** attempt, 30_000)
  return Math.round(base * (0.8 + 0.4 * rnd))
}

/** V25: o renderer devolve ack ao main a cada ACK_EVERY bytes que o xterm processou. */
export const ACK_EVERY = 64 * 1024

export interface HostKeyPrompt {
  sessionId: string
  host: string
  port: number
  keyType: string
  fingerprint: string
  // fingerprint salvo antes, quando a chave mudou
  previous?: string
}
