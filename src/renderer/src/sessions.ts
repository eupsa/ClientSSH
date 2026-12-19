import { create } from 'zustand'
import type { ConnMeta } from '../../shared/vault'
import type { SessionStatus } from '../../shared/ssh'

export interface Tab {
  key: string
  connId: string
  title: string
  sessionId?: string
  status: SessionStatus
  message?: string
  // V26: última queda foi de rede (StatusEvent.retry)
  retry?: boolean
  view: 'terminal' | 'files'
  // FilesView só monta depois do 1º uso e fica montado (mantém pastas abertas)
  filesOpened?: boolean
  // pedido de reconexão vindo de fora do terminal (visão Arquivos); TerminalView reage à mudança
  reconnectReq?: number
}

interface State {
  tabs: Tab[]
  active: string // 'home', 'settings' ou tab.key
  settingsOpen: boolean
  openSettings: () => void
  closeSettings: () => void
  // background: abre a aba sem ir para ela (ex.: painel esquerdo da visão Arquivos). Devolve a chave da aba.
  open: (c: ConnMeta, opts?: { background?: boolean }) => string
  close: (key: string) => void
  activate: (key: string) => void
  patch: (key: string, p: Partial<Tab>) => void
  bySession: (sessionId: string) => Tab | undefined
}

export const useSessions = create<State>((set, get) => ({
  tabs: [],
  active: 'home',
  settingsOpen: false,
  openSettings: () => set({ settingsOpen: true, active: 'settings' }),
  closeSettings: () =>
    set((s) => ({ settingsOpen: false, active: s.active === 'settings' ? (s.tabs.at(-1)?.key ?? 'home') : s.active })),
  open: (c, opts) => {
    const key = crypto.randomUUID()
    set((s) => ({
      tabs: [...s.tabs, { key, connId: c.id, title: c.name, status: 'connecting', view: 'terminal' }],
      active: opts?.background ? s.active : key
    }))
    return key
  },
  close: (key) => {
    const s = get()
    const tab = s.tabs.find((t) => t.key === key)
    if (tab?.sessionId) window.api.ssh.close(tab.sessionId)
    const idx = s.tabs.findIndex((t) => t.key === key)
    const tabs = s.tabs.filter((t) => t.key !== key)
    const active = s.active === key ? (tabs[Math.min(idx, tabs.length - 1)]?.key ?? 'home') : s.active
    set({ tabs, active })
  },
  activate: (active) => set({ active }),
  patch: (key, p) => set((s) => ({ tabs: s.tabs.map((t) => (t.key === key ? { ...t, ...p } : t)) })),
  bySession: (id) => get().tabs.find((t) => t.sessionId === id)
}))

// Dados do terminal não passam pelo store (re-render a cada chunk). Roteia direto p/ o xterm.
const writers = new Map<string, (d: Uint8Array) => void>()
const pending = new Map<string, Uint8Array[]>()

export function registerWriter(sessionId: string, w: (d: Uint8Array) => void): () => void {
  writers.set(sessionId, w)
  for (const d of pending.get(sessionId) ?? []) w(d)
  pending.delete(sessionId)
  return () => writers.delete(sessionId)
}

export function wireSessionEvents(): () => void {
  const offData = window.api.ssh.onData((id, data) => {
    const w = writers.get(id)
    if (w) return w(data)
    // chegou antes do xterm registrar; guarda só se a sessão é nossa
    if (useSessions.getState().bySession(id)) pending.set(id, [...(pending.get(id) ?? []), data])
  })
  const offStatus = window.api.ssh.onStatus((e) => {
    const s = useSessions.getState()
    const tab = s.bySession(e.sessionId)
    if (!tab) return
    s.patch(tab.key, { status: e.status, message: e.message, retry: e.retry })
    if (e.status === 'closed' || e.status === 'error') {
      writers.delete(e.sessionId)
      pending.delete(e.sessionId)
    }
  })
  return () => {
    offData()
    offStatus()
  }
}

// Snippets (I.autocomplete): cada terminal registra como receber texto digitado (sem Enter).
const inserters = new Map<string, (text: string) => void>()

export function registerInserter(tabKey: string, fn: (text: string) => void): () => void {
  inserters.set(tabKey, fn)
  return () => inserters.delete(tabKey)
}

// Manda o texto p/ o terminal da aba ativa. false = não há terminal conectado na frente.
export function insertIntoActive(text: string): boolean {
  const s = useSessions.getState()
  const tab = s.tabs.find((t) => t.key === s.active)
  const fn = tab?.status === 'ready' ? inserters.get(tab.key) : undefined
  if (!fn || !tab) return false
  if (tab.view !== 'terminal') s.patch(tab.key, { view: 'terminal' })
  fn(text)
  return true
}
