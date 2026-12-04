// Preferências (SPEC I.ui, V5). Ficam no cofre; o main sempre passa o que chega por sanitizePrefs.

export type TerminalThemeId = 'clientssh' | 'meia-noite' | 'floresta' | 'papel'
export type TerminalFontId = 'geist' | 'jetbrains' | 'system'
export type CursorStyle = 'block' | 'bar' | 'underline'

export interface TerminalPrefs {
  theme: TerminalThemeId
  font: TerminalFontId
  fontSize: number // 10–24
  lineHeight: number // 1.0–1.6
  cursorStyle: CursorStyle
  cursorBlink: boolean
  ctrlVPaste: boolean // Win/Linux: Ctrl+V cola; desligado, manda ^V ao servidor (vim, nano). Ctrl+Shift+V sempre cola
}

// Autocomplete do terminal (I.autocomplete): geral, histórico e comandos do servidor.
export interface AutocompletePrefs {
  enabled: boolean
  history: boolean
  serverCommands: boolean
}

// Tempo de conexão SSH. keepalive 0 = desligado. Sem resposta a keepaliveMax pings seguidos → desconecta.
export interface SshPrefs {
  connectTimeoutSec: number
  keepaliveSec: number
  keepaliveMax: number
}

export interface Prefs {
  autoLockMinutes: number // 0 = nunca
  lockOnSleep: boolean // trancar ao bloquear a tela / suspender
  terminal: TerminalPrefs
  ssh: SshPrefs
  autocomplete: AutocompletePrefs // I.autocomplete
  tourSeen: boolean // tour guiado já oferecido (I.tour)
}

export const CONNECT_TIMEOUT_OPTIONS = [10, 20, 30, 60, 120]
export const KEEPALIVE_OPTIONS = [0, 10, 15, 30, 60]
export const KEEPALIVE_MAX_OPTIONS = [3, 5, 10, 20]

export const AUTO_LOCK_OPTIONS = [0, 1, 5, 15, 30, 60, 120, 240]
export const THEMES: TerminalThemeId[] = ['clientssh', 'meia-noite', 'floresta', 'papel']
export const FONTS: TerminalFontId[] = ['geist', 'jetbrains', 'system']
const CURSORS: CursorStyle[] = ['block', 'bar', 'underline']

export const DEFAULT_PREFS: Prefs = {
  autoLockMinutes: 15,
  lockOnSleep: true,
  terminal: { theme: 'clientssh', font: 'geist', fontSize: 13, lineHeight: 1.2, cursorStyle: 'block', cursorBlink: true, ctrlVPaste: true },
  ssh: { connectTimeoutSec: 30, keepaliveSec: 15, keepaliveMax: 10 },
  autocomplete: { enabled: true, history: true, serverCommands: true },
  tourSeen: false
}

const bool = (v: unknown, fallback: boolean): boolean => (typeof v === 'boolean' ? v : fallback)

const pick = <T>(v: unknown, list: readonly T[], fallback: T): T => (list.includes(v as T) ? (v as T) : fallback)
const num = (v: unknown, min: number, max: number, fallback: number, step = 1): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(Math.round(v / step) * step * 100) / 100)) : fallback

// Mescla `raw` sobre `base` campo a campo; valor inválido mantém o de `base`.
export function sanitizePrefs(raw: unknown, base: Prefs = DEFAULT_PREFS): Prefs {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Prefs> & { terminal?: Partial<TerminalPrefs>; ssh?: Partial<SshPrefs> }
  const t = (r.terminal && typeof r.terminal === 'object' ? r.terminal : {}) as Partial<TerminalPrefs>
  const bt = base.terminal
  const s = (r.ssh && typeof r.ssh === 'object' ? r.ssh : {}) as Partial<SshPrefs>
  const bs = base.ssh
  const a = (r.autocomplete && typeof r.autocomplete === 'object' ? r.autocomplete : {}) as Partial<AutocompletePrefs>
  const ba = base.autocomplete
  return {
    autocomplete: {
      enabled: bool(a.enabled, ba.enabled),
      history: bool(a.history, ba.history),
      serverCommands: bool(a.serverCommands, ba.serverCommands)
    },
    autoLockMinutes: pick(r.autoLockMinutes, AUTO_LOCK_OPTIONS, base.autoLockMinutes),
    lockOnSleep: typeof r.lockOnSleep === 'boolean' ? r.lockOnSleep : base.lockOnSleep,
    tourSeen: typeof r.tourSeen === 'boolean' ? r.tourSeen : base.tourSeen,
    terminal: {
      theme: pick(t.theme, THEMES, bt.theme),
      font: pick(t.font, FONTS, bt.font),
      fontSize: num(t.fontSize, 10, 24, bt.fontSize),
      lineHeight: num(t.lineHeight, 1, 1.6, bt.lineHeight, 0.05),
      cursorStyle: pick(t.cursorStyle, CURSORS, bt.cursorStyle),
      cursorBlink: typeof t.cursorBlink === 'boolean' ? t.cursorBlink : bt.cursorBlink,
      ctrlVPaste: typeof t.ctrlVPaste === 'boolean' ? t.ctrlVPaste : bt.ctrlVPaste
    },
    ssh: {
      connectTimeoutSec: pick(s.connectTimeoutSec, CONNECT_TIMEOUT_OPTIONS, bs.connectTimeoutSec),
      keepaliveSec: pick(s.keepaliveSec, KEEPALIVE_OPTIONS, bs.keepaliveSec),
      keepaliveMax: pick(s.keepaliveMax, KEEPALIVE_MAX_OPTIONS, bs.keepaliveMax)
    }
  }
}

// Tema da interface. Fica fora do cofre (precisa valer já na tela de desbloqueio) e não é segredo.
export type AppTheme = 'system' | 'light' | 'dark'
export const APP_THEMES: AppTheme[] = ['system', 'light', 'dark']
export const isAppTheme = (v: unknown): v is AppTheme => APP_THEMES.includes(v as AppTheme)

// Comportamento da janela (ui.json, fora do cofre: vale antes do desbloqueio).
export interface WindowPrefs {
  closeToTray: boolean // X esconde na bandeja; sessões seguem abertas
  startMinimized: boolean // abre minimizado (ou só na bandeja, se closeToTray)
}

export type PrefsPatch = Partial<Omit<Prefs, 'terminal' | 'ssh' | 'autocomplete'>> & {
  terminal?: Partial<TerminalPrefs>
  ssh?: Partial<SshPrefs>
  autocomplete?: Partial<AutocompletePrefs>
}

// Mescla um patch parcial (sub-objetos campo a campo) e sanitiza.
export function mergePrefs(cur: Prefs, patch: unknown): Prefs {
  const p = (patch && typeof patch === 'object' ? patch : {}) as PrefsPatch
  return sanitizePrefs(
    { ...cur, ...p, terminal: { ...cur.terminal, ...p.terminal }, ssh: { ...cur.ssh, ...p.ssh }, autocomplete: { ...cur.autocomplete, ...p.autocomplete } },
    cur
  )
}
