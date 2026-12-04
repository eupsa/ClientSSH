import { create } from 'zustand'
import type { Transfer } from '../../shared/files'

interface State {
  items: Record<string, Transfer>
  // muda quando uma transferência termina → painéis do destino recarregam
  finished: { to: string; dest: string; at: number } | null
  clear: () => Promise<void>
}

export const useTransfers = create<State>((set, get) => ({
  items: {},
  finished: null,
  clear: async () => {
    await window.api.transfer.clear()
    const items = Object.fromEntries(
      Object.entries(get().items).filter(([, t]) => t.status === 'queued' || t.status === 'running')
    )
    set({ items })
  }
}))

export function wireTransfers(): () => void {
  return window.api.transfer.onUpdate((t) => {
    const prev = useTransfers.getState().items[t.id]
    useTransfers.setState((s) => ({
      items: { ...s.items, [t.id]: t },
      finished:
        t.status !== prev?.status && (t.status === 'done' || t.status === 'error')
          ? { to: t.to, dest: destOf(t), at: Date.now() }
          : s.finished
    }))
  })
}

// Onde a transferência escreve: 'local' (este computador) ou o id da sessão SSH de destino.
export function destOf(t: Transfer): string {
  return t.direction === 'download' ? 'local' : t.direction === 'copy' ? (t.toSessionId ?? '') : t.sessionId
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let v = n / 1024
  let i = 0
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024
    i++
  }
  return `${v.toLocaleString('pt-BR', { maximumFractionDigits: v < 10 ? 1 : 0 })} ${units[i]}`
}
