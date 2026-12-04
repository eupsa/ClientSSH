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
      visualEffectState: 'active',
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

// Bandeja (V21). No Linux o ícone só aparece c/ suporte a AppIndicator (GNOME puro não tem): esconder a janela
// deixaria o app sem caminho de volta, então lá o X minimiza e "iniciar minimizado" usa a barra de tarefas.
const trayReliable = (platform: NodeJS.Platform): boolean => platform !== 'linux'

export function closeAction(platform: NodeJS.Platform, closeToTray: boolean, quitting: boolean): 'close' | 'hide' | 'minimize' {
  if (!closeToTray || quitting) return 'close'
  return trayReliable(platform) ? 'hide' : 'minimize'
}

export function startAction(platform: NodeJS.Platform, startMinimized: boolean, closeToTray: boolean): 'show' | 'tray' | 'minimize' {
  if (!startMinimized) return 'show'
  return closeToTray && trayReliable(platform) ? 'tray' : 'minimize'
}

// Tamanho do ícone da bandeja em pontos (1x; o @2x vai junto): 16 no Windows/Mac, 22 no padrão AppIndicator.
export const traySize = (platform: NodeJS.Platform): number => (platform === 'linux' ? 22 : 16)
