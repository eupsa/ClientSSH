import { create } from 'zustand'
import { toast } from 'sonner'
import type { Snippet } from '../../shared/autocomplete'
import { errorMessage } from './errors'

// Snippets salvos (I.autocomplete). Ficam no cofre; aqui só a cópia p/ a interface.
interface State {
  list: Snippet[]
  load: () => Promise<void>
  save: (s: Omit<Snippet, 'id'> & { id?: string }) => Promise<boolean>
  remove: (id: string) => Promise<boolean>
}

export const useSnippets = create<State>((set, get) => ({
  list: [],
  load: async () => {
    const r = await window.api.snippets.list()
    if (r.ok) set({ list: r.value })
  },
  save: async (s) => {
    const r = await window.api.snippets.save(s)
    if (!r.ok) toast.error(errorMessage(r.error))
    else await get().load()
    return r.ok
  },
  remove: async (id) => {
    const r = await window.api.snippets.delete(id)
    if (!r.ok) toast.error(errorMessage(r.error))
    else await get().load()
    return r.ok
  }
}))

// Snippets que valem p/ uma conexão (todos os servidores ou ela na lista).
export const snippetsFor = (list: readonly Snippet[], connId: string): Snippet[] =>
  list.filter((s) => !s.connIds || s.connIds.includes(connId))
