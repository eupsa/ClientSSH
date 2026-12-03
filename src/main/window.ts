import type { BrowserWindowConstructorOptions } from 'electron'

export const TITLEBAR_HEIGHT = 40
const SOLID_BG = '#09090b'

// Opções da janela por plataforma (SPEC §C10, §V2). Função pura p/ ser testável sem Electron.
export function windowOptions(
  platform: NodeJS.Platform,
  preload: string
): BrowserWindowConstructorOptions {
  const base: BrowserWindowConstructorOptions = {
    width: 1200,
    height: 780,
    minWidth: 800,
    minHeight: 520,
    show: false,
    webPreferences: {
      preload,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false
    }
  }

  if (platform === 'darwin') {
    return {
      ...base,
      titleBarStyle: 'hiddenInset',
      trafficLightPosition: { x: 14, y: 13 },
      vibrancy: 'under-window',
      visualEffectState: 'followWindow',
      backgroundColor: '#00000000'
    }
  }

  const overlay = { height: TITLEBAR_HEIGHT, symbolColor: '#fafafa' }
  if (platform === 'win32') {
    return {
      ...base,
      titleBarStyle: 'hidden',
      titleBarOverlay: { ...overlay, color: '#00000000' },
      backgroundMaterial: 'mica',
      backgroundColor: '#00000000'
    }
  }

  return {
    ...base,
    titleBarStyle: 'hidden',
    titleBarOverlay: { ...overlay, color: SOLID_BG },
    backgroundColor: SOLID_BG
  }
}
