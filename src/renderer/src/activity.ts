// V5: avisa o main que o usuário está ativo (reinicia o auto-lock). Throttle p/ não inundar o IPC.
const THROTTLE_MS = 10_000
let last = 0

function ping(): void {
  const now = Date.now()
  if (now - last < THROTTLE_MS) return
  last = now
  window.api.vault.activity()
}

export function trackActivity(): void {
  for (const ev of ['pointerdown', 'keydown', 'wheel'] as const) {
    window.addEventListener(ev, ping, { passive: true, capture: true })
  }
}
