import { join } from 'node:path'
import { app, BrowserWindow, ipcMain, Menu, nativeImage, nativeTheme, Tray } from 'electron'
import { applyChrome, loadUi, saveUi, type Ui } from './theme.ts'
import { isAppTheme, type WindowPrefs } from '../shared/prefs.ts'
import { windowOptions } from './window.ts'
import { Vault } from './vault.ts'
import { registerVaultIpc } from './ipc.ts'
import { registerUpdater } from './updater.ts'

let mainWindow: BrowserWindow | null = null
let ui: Ui = { theme: 'system', closeToTray: false, startMinimized: false }
let tray: Tray | null = null
// Sair de verdade (menu da bandeja, ⌘Q, instalar atualização, logoff): o X deixa de só esconder.
let quitting = false

// Uma instância só: duas gravando o mesmo vault.bin corrompem o cofre, e o instalador da atualização
// precisa fechar o app inteiro. A segunda chamada só traz a janela existente para a frente.
const primary = app.requestSingleInstanceLock()
if (!primary) app.quit()
app.on('second-instance', () => showWindow())
app.on('before-quit', () => (quitting = true))

function showWindow(): void {
  if (!mainWindow) return createWindow()
  if (mainWindow.isMinimized()) mainWindow.restore()
  mainWindow.show()
  mainWindow.focus()
}

// Ícone na bandeja só enquanto "fechar para a bandeja" está ligado: é por ele que se reabre e sai.
function syncTray(): void {
  if (!ui.closeToTray) {
    tray?.destroy()
    tray = null
    return
  }
  if (tray) return
  const file = app.isPackaged ? join(process.resourcesPath, 'icon.png') : join(app.getAppPath(), 'build/icon.png')
  tray = new Tray(nativeImage.createFromPath(file).resize({ width: process.platform === 'darwin' ? 18 : 32 }))
  tray.setToolTip('ClientSSH')
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Abrir ClientSSH', click: showWindow },
      { type: 'separator' },
      { label: 'Sair', click: () => app.quit() }
    ])
  )
  tray.on('click', showWindow)
}

function createWindow(minimized = false): void {
  const win = (mainWindow = new BrowserWindow(
    windowOptions(process.platform, join(__dirname, '../preload/index.js'))
  ))
  win.on('closed', () => (mainWindow = null))
  // X com a bandeja ligada: esconde; sessões SSH continuam abertas
  win.on('close', (e) => {
    if (!ui.closeToTray || quitting) return
    e.preventDefault()
    win.hide()
  })
  win.on('session-end', () => (quitting = true)) // logoff/desligar no Windows
  applyChrome(win, nativeTheme.shouldUseDarkColors, process.platform)

  // Iniciar minimizado: com bandeja fica só nela; sem, minimizado na barra de tarefas
  win.once('ready-to-show', () => {
    if (!minimized) win.show()
    else if (!ui.closeToTray) win.minimize()
  })
  // V11: nunca abrir nem navegar para URL remota de dentro do app
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (e) => e.preventDefault())

  if (!app.isPackaged && process.env['ELECTRON_RENDERER_URL']) {
    win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    win.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

const windowPrefs = (): WindowPrefs => ({ closeToTray: ui.closeToTray, startMinimized: ui.startMinimized })

app.whenReady().then(async () => {
  if (!primary) return
  // themeSource decide o prefers-color-scheme do renderer e a cor do vibrancy/mica
  const dir = app.getPath('userData')
  ui = await loadUi(dir)
  nativeTheme.themeSource = ui.theme
  nativeTheme.on('updated', () => mainWindow && applyChrome(mainWindow, nativeTheme.shouldUseDarkColors, process.platform))
  ipcMain.handle('theme:get', () => nativeTheme.themeSource)
  ipcMain.handle('theme:set', async (_e, t: unknown) => {
    if (!isAppTheme(t)) return false
    nativeTheme.themeSource = t
    ui = { ...ui, theme: t }
    await saveUi(dir, ui)
    return true
  })
  ipcMain.handle('window:get', windowPrefs)
  ipcMain.handle('window:set', async (_e, p: unknown) => {
    const r = (p && typeof p === 'object' ? p : {}) as Record<string, unknown>
    if (typeof r.closeToTray === 'boolean') ui = { ...ui, closeToTray: r.closeToTray }
    if (typeof r.startMinimized === 'boolean') ui = { ...ui, startMinimized: r.startMinimized }
    await saveUi(dir, ui)
    syncTray()
    return windowPrefs()
  })
  registerVaultIpc(new Vault(app.getPath('userData')), () => mainWindow)
  await registerUpdater(() => mainWindow)
  syncTray()
  createWindow(ui.startMinimized)
  app.on('activate', showWindow)
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
