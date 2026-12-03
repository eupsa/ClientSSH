import type { ITheme } from '@xterm/xterm'
import type { TerminalFontId, TerminalThemeId } from '../../shared/prefs'

// Temas do terminal. "clientssh" segue os tokens zinc da UI (index.css).
export const TERMINAL_BG = '#0c0c0f'

export interface ThemeDef {
  label: string
  dark: boolean
  theme: ITheme
}

export const TERMINAL_THEMES: Record<TerminalThemeId, ThemeDef> = {
  clientssh: {
    label: 'ClientSSH',
    dark: true,
    theme: {
      background: TERMINAL_BG,
      foreground: '#e4e4e7',
      cursor: '#fafafa',
      cursorAccent: TERMINAL_BG,
      selectionBackground: '#3f3f4680',
      black: '#18181b',
      red: '#f87171',
      green: '#4ade80',
      yellow: '#facc15',
      blue: '#60a5fa',
      magenta: '#c084fc',
      cyan: '#22d3ee',
      white: '#d4d4d8',
      brightBlack: '#52525b',
      brightRed: '#fca5a5',
      brightGreen: '#86efac',
      brightYellow: '#fde047',
      brightBlue: '#93c5fd',
      brightMagenta: '#d8b4fe',
      brightCyan: '#67e8f9',
      brightWhite: '#fafafa'
    }
  },
  'meia-noite': {
    label: 'Meia-noite',
    dark: true,
    theme: {
      background: '#0b1020',
      foreground: '#cdd6f4',
      cursor: '#89b4fa',
      cursorAccent: '#0b1020',
      selectionBackground: '#33416680',
      black: '#1e2436',
      red: '#f38ba8',
      green: '#a6e3a1',
      yellow: '#f9e2af',
      blue: '#89b4fa',
      magenta: '#cba6f7',
      cyan: '#94e2d5',
      white: '#bac2de',
      brightBlack: '#585b70',
      brightRed: '#f5a3b8',
      brightGreen: '#b9ecb4',
      brightYellow: '#fbeac3',
      brightBlue: '#a6c6fc',
      brightMagenta: '#d9bdfa',
      brightCyan: '#aeeadf',
      brightWhite: '#e6ebfa'
    }
  },
  floresta: {
    label: 'Floresta',
    dark: true,
    theme: {
      background: '#0f1512',
      foreground: '#d8e0d4',
      cursor: '#a7c080',
      cursorAccent: '#0f1512',
      selectionBackground: '#3a4a3f80',
      black: '#1c2420',
      red: '#e67e80',
      green: '#a7c080',
      yellow: '#dbbc7f',
      blue: '#7fbbb3',
      magenta: '#d699b6',
      cyan: '#83c092',
      white: '#c9d1c4',
      brightBlack: '#56635b',
      brightRed: '#f09a9c',
      brightGreen: '#bdd19b',
      brightYellow: '#e6cd9b',
      brightBlue: '#9ccbc5',
      brightMagenta: '#e2b1c8',
      brightCyan: '#a0d2ab',
      brightWhite: '#eef2ea'
    }
  },
  papel: {
    label: 'Papel',
    dark: false,
    theme: {
      background: '#fafaf9',
      foreground: '#27272a',
      cursor: '#18181b',
      cursorAccent: '#fafaf9',
      selectionBackground: '#d4d4d880',
      black: '#27272a',
      red: '#dc2626',
      green: '#16a34a',
      yellow: '#ca8a04',
      blue: '#2563eb',
      magenta: '#9333ea',
      cyan: '#0891b2',
      white: '#a1a1aa',
      brightBlack: '#71717a',
      brightRed: '#ef4444',
      brightGreen: '#22c55e',
      brightYellow: '#eab308',
      brightBlue: '#3b82f6',
      brightMagenta: '#a855f7',
      brightCyan: '#06b6d4',
      brightWhite: '#18181b'
    }
  }
}

// Fontes empacotadas (V11: sem CDN) + a monoespaçada do sistema.
export const TERMINAL_FONTS: Record<TerminalFontId, { label: string; stack: string }> = {
  geist: { label: 'Geist Mono', stack: '"Geist Mono Variable", ui-monospace, monospace' },
  jetbrains: { label: 'JetBrains Mono', stack: '"JetBrains Mono Variable", ui-monospace, monospace' },
  system: { label: 'Monoespaçada do sistema', stack: 'ui-monospace, "SF Mono", Menlo, Consolas, "DejaVu Sans Mono", monospace' }
}
