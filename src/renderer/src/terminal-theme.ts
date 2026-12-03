import type { ITheme } from '@xterm/xterm'

// Paleta alinhada aos tokens zinc da UI (index.css).
export const TERMINAL_BG = '#0c0c0f'

export const terminalTheme: ITheme = {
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
