import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { BrowserWindow } from 'electron'
import { atomicWrite } from './vault.ts'
import { isAppTheme, type AppTheme, type WindowPrefs } from '../shared/prefs.ts'

// ui.json em userData: tema e comportamento da janela (não é segredo, lido antes do desbloqueio).
const file = (dir: string): string => join(dir, 'ui.json')

export type Ui = { theme: AppTheme } & WindowPrefs

export async function loadUi(dir: string): Promise<Ui> {
  let r: Record<string, unknown> = {}
  try {
    r = JSON.parse(await readFile(file(dir), 'utf8')) ?? {}
  } catch {
    // sem arquivo ou corrompido: padrões
  }
  return {
    theme: isAppTheme(r.theme) ? r.theme : 'system',
    closeToTray: r.closeToTray === true,
    startMinimized: r.startMinimized === true
  }
}

export async function saveUi(dir: string, ui: Ui): Promise<void> {
  await atomicWrite(file(dir), Buffer.from(JSON.stringify(ui)))
}

// Cores nativas que o CSS não alcança: botões da barra (win/linux) e fundo sólido (linux).
export function chromeColors(dark: boolean): { bg: string; symbol: string } {
  return dark ? { bg: '#09090b', symbol: '#fafafa' } : { bg: '#ffffff', symbol: '#18181b' }
}

export function applyChrome(win: BrowserWindow, dark: boolean, platform: NodeJS.Platform): void {
  if (platform === 'darwin') return
  const c = chromeColors(dark)
  if (platform === 'win32') return win.setTitleBarOverlay({ color: '#00000000', symbolColor: c.symbol })
  win.setTitleBarOverlay({ color: c.bg, symbolColor: c.symbol })
  win.setBackgroundColor(c.bg)
}
