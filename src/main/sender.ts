// V23: só a página do próprio app (renderer) pode chamar o main. Sem import de electron p/ testar.
// rendererUrl = o que a janela principal carrega: servidor do Vite no dev, file://…/index.html no pacote.
export function trustedSender(frameUrl: string | undefined, rendererUrl: string): boolean {
  if (!frameUrl) return false
  try {
    const u = new URL(frameUrl)
    const r = new URL(rendererUrl)
    if (r.protocol === 'file:') return u.protocol === 'file:' && u.pathname === r.pathname
    return u.origin === r.origin
  } catch {
    return false
  }
}
