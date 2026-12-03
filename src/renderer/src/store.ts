import { create } from 'zustand'
import { toast } from 'sonner'
import type { ConnMeta, ErrorCode, Group, Result } from '../../shared/vault'
import { errorMessage } from './errors'

type Phase = 'loading' | 'setup' | 'locked' | 'unlocked'

interface State {
  phase: Phase
  groups: Group[]
  connections: ConnMeta[]
  // Diálogo de conexão: undefined = fechado, null = nova, ConnMeta = editar
  editing: ConnMeta | null | undefined
  // boas-vindas da 1ª abertura (I.welcome): fica até o user sair dos primeiros passos
  welcome: boolean
  finishWelcome: () => void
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
  welcome: false,
  finishWelcome: () => set({ welcome: false }),
  init: async () => {
    const s = await window.api.vault.status()
    if (s.unlocked) return get().unlocked()
    set({ phase: s.exists ? 'locked' : 'setup', welcome: !s.exists })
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
// Atenção: p/ operações sem retorno (Result<undefined>) use ok(): o valor é undefined mesmo no sucesso.
export async function call<T>(p: Promise<Result<T>>): Promise<T | undefined> {
  const r = await p
  return r.ok ? r.value : fail(r.error)
}

// Operação sem retorno: true no sucesso, false (com toast) no erro.
export async function ok(p: Promise<Result<unknown>>): Promise<boolean> {
  const r = await p
  if (!r.ok) fail(r.error)
  return r.ok
}

function fail(error: ErrorCode): undefined {
  if (error === 'locked') useApp.getState().locked()
  toast.error(errorMessage(error))
  return undefined
}
