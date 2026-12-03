import { join } from 'node:path'
import { app, BrowserWindow } from 'electron'
import { windowOptions } from './window'

function createWindow(): void {
  const win = new BrowserWindow(
    windowOptions(process.platform, join(__dirname, '../preload/index.js'))
  )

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
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
