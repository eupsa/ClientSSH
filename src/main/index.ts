import { join } from 'node:path'
import { app, BrowserWindow, ipcMain, nativeTheme } from 'electron'
import { applyChrome, loadTheme, saveTheme } from './theme.ts'
import { isAppTheme } from '../shared/prefs.ts'
import { windowOptions } from './window.ts'
import { Vault } from './vault.ts'
import { registerVaultIpc } from './ipc.ts'
import { registerUpdater } from './updater.ts'

let mainWindow: BrowserWindow | null = null

// Uma instância só: duas gravando o mesmo vault.bin corrompem o cofre, e o instalador da atualização
// precisa fechar o app inteiro. A segunda chamada só traz a janela existente para a frente.
const primary = app.requestSingleInstanceLock()
if (!primary) app.quit()
app.on('second-instance', () => {
  if (!mainWindow) return
  if (mainWindow.isMinimized()) mainWindow.restore()
  mainWindow.focus()
})

function createWindow(): void {
  const win = (mainWindow = new BrowserWindow(
    windowOptions(process.platform, join(__dirname, '../preload/index.js'))
  ))
  win.on('closed', () => (mainWindow = null))
  applyChrome(win, nativeTheme.shouldUseDarkColors, process.platform)

  win.once('ready-to-show', () => win.show())
  // V11: nunca abrir nem navegar para URL remota de dentro do app
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (e) => e.preventDefault())

  if (!app.isPackaged && process.env['ELECTRON_RENDERER_URL']) {
    win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    win.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(async () => {
  if (!primary) return
  // themeSource decide o prefers-color-scheme do renderer e a cor do vibrancy/mica
  const dir = app.getPath('userData')
  nativeTheme.themeSource = await loadTheme(dir)
  nativeTheme.on('updated', () => mainWindow && applyChrome(mainWindow, nativeTheme.shouldUseDarkColors, process.platform))
  ipcMain.handle('theme:get', () => nativeTheme.themeSource)
  ipcMain.handle('theme:set', async (_e, t: unknown) => {
    if (!isAppTheme(t)) return false
    nativeTheme.themeSource = t
    await saveTheme(dir, t)
    return true
  })
  registerVaultIpc(new Vault(app.getPath('userData')), () => mainWindow)
  await registerUpdater(() => mainWindow)
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
