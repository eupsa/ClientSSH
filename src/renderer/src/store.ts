import { create } from 'zustand'
import { toast } from 'sonner'
import type { ConnMeta, ErrorCode, Group, Result, VaultStatus } from '../../shared/vault'
import { errorMessage } from './errors'
import { applyTheme } from './theme'
import { DEFAULT_PREFS, type AppTheme, type Prefs, type PrefsPatch } from '../../shared/prefs'

// Diálogos abríveis de qualquer lugar (sidebar, paleta ⌘K, configurações, boas-vindas)
export type AppDialog = 'export' | 'import' | 'ssh-import' | 'new-group' | 'palette' | null

type Phase = 'loading' | 'setup' | 'locked' | 'unlocked'
type VaultInfo = Pick<VaultStatus, 'recovery' | 'bio' | 'bioAvailable'>

interface State {
  phase: Phase
  groups: Group[]
  connections: ConnMeta[]
  // Diálogo de conexão: undefined = fechado, null = nova, ConnMeta = editar
  editing: ConnMeta | null | undefined
  // boas-vindas da 1ª abertura (I.welcome): fica até o user sair dos primeiros passos
  welcome: boolean
  finishWelcome: () => void
  // fica com o último valor mesmo trancado: terminais abertos seguem com o mesmo visual
  prefs: Prefs
  setPrefs: (p: PrefsPatch) => Promise<void>
  dialog: AppDialog
  appTheme: AppTheme
  setAppTheme: (t: AppTheme) => Promise<void>
  openDialog: (d: AppDialog) => void
  // recuperação / Touch ID (I.recovery, I.bio): atualizado ao trancar e ao mudar em Configurações
  vaultInfo: VaultInfo
  loadInfo: () => Promise<VaultStatus>
  // chave de recuperação recém-gerada, só p/ mostrar nas boas-vindas (V16)
  recoveryCode: string | null
  setRecoveryCode: (c: string | null) => void
  // depois de "começar do zero" (I.reset): volta p/ boas-vindas
  wasReset: () => void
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
  prefs: DEFAULT_PREFS,
  setPrefs: async (p) => {
    const prev = get().prefs
    // otimista: a UI muda na hora; o main valida e devolve o valor final
    set({ prefs: { ...prev, ...p, terminal: { ...prev.terminal, ...p.terminal }, ssh: { ...prev.ssh, ...p.ssh }, autocomplete: { ...prev.autocomplete, ...p.autocomplete } } })
    const r = await window.api.prefs.set(p)
    if (r.ok) set({ prefs: r.value })
    else {
      set({ prefs: prev })
      toast.error(errorMessage(r.error))
    }
  },
  dialog: null,
  appTheme: 'system',
  setAppTheme: async (appTheme) => {
    set({ appTheme })
    await window.api.theme.set(appTheme)
    applyTheme()
  },
  openDialog: (dialog) => set({ dialog }),
  vaultInfo: { recovery: false, bio: false, bioAvailable: false },
  loadInfo: async () => {
    const s = await window.api.vault.status()
    set({ vaultInfo: { recovery: s.recovery, bio: s.bio, bioAvailable: s.bioAvailable } })
    return s
  },
  recoveryCode: null,
  setRecoveryCode: (recoveryCode) => set({ recoveryCode }),
  wasReset: () => {
    get().locked()
    set({ phase: 'setup', welcome: true, recoveryCode: null })
  },
  init: async () => {
    void window.api.theme.get().then((t) => set({ appTheme: t }))
    const s = await get().loadInfo()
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
    // prefs antes da fase: a oferta do tour (prefs.tourSeen) não pisca
    const p = await window.api.prefs.get()
    set(p.ok ? { phase: 'unlocked', prefs: p.value } : { phase: 'unlocked' })
    await get().refresh()
  },
  locked: () => {
    set({ phase: 'locked', groups: [], connections: [], editing: undefined, dialog: null })
    void get().loadInfo()
  },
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
