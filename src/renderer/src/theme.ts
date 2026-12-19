import { useSyncExternalStore } from 'react'

// O main define nativeTheme.themeSource; aqui só seguimos o prefers-color-scheme resultante.
// O evento 'change' só sai no próximo frame (janela oculta não tem frame), então
// applyTheme também é chamado direto depois de trocar o tema.
const mq = window.matchMedia('(prefers-color-scheme: dark)')
const subs = new Set<() => void>()

export function applyTheme(): void {
  document.documentElement.classList.toggle('dark', mq.matches)
  document.documentElement.dataset.csshTheme = mq.matches ? 'dark' : 'light' // tokens do @clientssh/ui
  subs.forEach((f) => f())
}

export function wireTheme(): void {
  applyTheme()
  mq.addEventListener('change', applyTheme)
}

export const useDark = (): boolean =>
  useSyncExternalStore(
    (cb) => (subs.add(cb), () => subs.delete(cb)),
    () => mq.matches
  )
