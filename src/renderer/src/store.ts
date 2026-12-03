import { create } from 'zustand'
import { toast } from 'sonner'
import type { ConnMeta, Group, Result } from '../../shared/vault'
import { errorMessage } from './errors'

type Phase = 'loading' | 'setup' | 'locked' | 'unlocked'

interface State {
  phase: Phase
  groups: Group[]
  connections: ConnMeta[]
  // Diálogo de conexão: undefined = fechado, null = nova, ConnMeta = editar
  editing: ConnMeta | null | undefined
  init: () => Promise<void>
  refresh: () => Promise<void>
  unlocked: () => Promise<void>
  locked: () => void
  edit: (c: ConnMeta | null | undefined) => void
}

export const useApp = create<State>((set, get) => ({
  phase: 'loading',
  groups: [],
  connections: [],
  editing: undefined,
  init: async () => {
    const s = await window.api.vault.status()
    if (s.unlocked) return get().unlocked()
    set({ phase: s.exists ? 'locked' : 'setup' })
  },
  refresh: async () => {
    const r = await window.api.conn.list()
    if (r.ok) set({ groups: r.value.groups, connections: r.value.connections })
    else if (r.error === 'locked') get().locked()
    else toast.error(errorMessage(r.error))
  },
  unlocked: async () => {
    set({ phase: 'unlocked' })
    await get().refresh()
  },
  locked: () => set({ phase: 'locked', groups: [], connections: [], editing: undefined }),
  edit: (editing) => set({ editing })
}))

// Mostra erro em toast; devolve o valor quando ok.
export async function call<T>(p: Promise<Result<T>>): Promise<T | undefined> {
  const r = await p
  if (r.ok) return r.value
  if (r.error === 'locked') useApp.getState().locked()
  toast.error(errorMessage(r.error))
  return undefined
}
