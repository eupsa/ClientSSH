import { join } from 'node:path'
import { app, BrowserWindow, nativeTheme } from 'electron'
import { windowOptions } from './window.ts'
import { Vault } from './vault.ts'
import { registerVaultIpc } from './ipc.ts'

let mainWindow: BrowserWindow | null = null

function createWindow(): void {
  const win = (mainWindow = new BrowserWindow(
    windowOptions(process.platform, join(__dirname, '../preload/index.js'))
  ))
  win.on('closed', () => (mainWindow = null))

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

app.whenReady().then(() => {
  // UI é só escura: força vibrancy/mica escuros mesmo c/ o sistema no modo claro
  nativeTheme.themeSource = 'dark'
  registerVaultIpc(new Vault(app.getPath('userData')), () => mainWindow)
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
