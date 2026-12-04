import { join } from 'node:path'
import { app, BrowserWindow, ipcMain, Menu, nativeImage, nativeTheme, Tray } from 'electron'
import { applyChrome, loadUi, saveUi, type Ui } from './theme.ts'
import { isAppTheme, type WindowPrefs } from '../shared/prefs.ts'
import { closeAction, startAction, traySize, windowOptions } from './window.ts'
import { Vault } from './vault.ts'
import { registerVaultIpc } from './ipc.ts'
import { registerUpdater } from './updater.ts'
import type { UpdateState } from '../shared/update.ts'

let mainWindow: BrowserWindow | null = null
let ui: Ui = { theme: 'system', closeToTray: false, startMinimized: false }
let tray: Tray | null = null
let update: UpdateState | null = null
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
  if (!tray) {
    tray = new Tray(trayIcon())
    tray.on('click', showWindow)
  }
  // Com o app escondido, o aviso de versão nova aparece aqui; instalar continua pedindo confirmação na janela (V19).
  const news = update?.phase === 'ready' ? 'Atualização pronta para instalar' : update?.phase === 'available' ? 'Versão nova disponível' : null
  tray.setToolTip(news ? `ClientSSH: ${news.toLowerCase()}` : 'ClientSSH')
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Abrir ClientSSH', click: showWindow },
      ...(news ? [{ label: `${news}…`, click: showWindow }] : []),
      { type: 'separator' },
      { label: 'Sair', click: () => app.quit() }
    ])
  )
}

// 1x e 2x do mesmo ícone: nítido em tela comum e de alta resolução.
function trayIcon(): Electron.NativeImage {
  const file = app.isPackaged ? join(process.resourcesPath, 'icon.png') : join(app.getAppPath(), 'build/icon.png')
  const src = nativeImage.createFromPath(file)
  const size = traySize(process.platform)
  const img = nativeImage.createEmpty()
  for (const scaleFactor of [1, 2]) img.addRepresentation({ scaleFactor, buffer: src.resize({ width: size * scaleFactor, quality: 'best' }).toPNG() })
  return img
}

function createWindow(minimized = false): void {
  const win = (mainWindow = new BrowserWindow(
    windowOptions(process.platform, join(__dirname, '../preload/index.js'))
  ))
  win.on('closed', () => (mainWindow = null))
  // X com a bandeja ligada: esconde (ou minimiza, no Linux); sessões SSH continuam abertas
  win.on('close', (e) => {
    const a = closeAction(process.platform, ui.closeToTray, quitting)
    if (a === 'close') return
    e.preventDefault()
    if (a === 'hide') win.hide()
    else win.minimize()
  })
  win.on('session-end', () => (quitting = true)) // logoff/desligar no Windows
  applyChrome(win, nativeTheme.shouldUseDarkColors, process.platform)

  // Iniciar minimizado: com bandeja fica só nela; sem, minimizado na barra de tarefas.
  // showInactive antes: minimizar janela nunca mostrada não funciona em todo gerenciador de janelas.
  win.once('ready-to-show', () => {
    const a = startAction(process.platform, minimized, ui.closeToTray)
    if (a === 'show') win.show()
    else if (a === 'minimize') {
      win.showInactive()
      win.minimize()
    }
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
  await registerUpdater(
    () => mainWindow,
    (s) => {
      const changed = s.phase !== update?.phase
      update = s
      if (changed && tray) syncTray()
    }
  )
  syncTray()
  createWindow(ui.startMinimized)
  app.on('activate', showWindow)
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
