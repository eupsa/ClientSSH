import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { app, BrowserWindow, ipcMain, Menu, nativeImage, nativeTheme, Tray, type IpcMainEvent, type IpcMainInvokeEvent } from 'electron'
import { applyChrome, loadUi, saveUi, type Ui } from './theme.ts'
import { isAppTheme, type WindowPrefs } from '../shared/prefs.ts'
import { closeAction, startAction, traySize, windowOptions } from './window.ts'
import { Vault } from './vault.ts'
import { registerVaultIpc } from './ipc.ts'
import { registerUpdater } from './updater.ts'
import { SPLASH_FADE_MS, SPLASH_MAX_MS, splashHold } from './splash-timing.ts'
import type { UpdateState } from '../shared/update.ts'
import { trustedSender } from './sender.ts'

const RENDERER_URL =
  !app.isPackaged && process.env['ELECTRON_RENDERER_URL']
    ? process.env['ELECTRON_RENDERER_URL']
    : pathToFileURL(join(__dirname, '../renderer/index.html')).href

// V23: todo handler de IPC confere quem mandou. Envolve o ipcMain uma vez, antes de qualquer registro,
// então handler novo (ipc.ts, updater.ts…) já nasce protegido. Mensagem de outra página é descartada.
function guardIpc(): void {
  const ok = (e: IpcMainEvent | IpcMainInvokeEvent): boolean => trustedSender(e.senderFrame?.url, RENDERER_URL)
  const handle = ipcMain.handle.bind(ipcMain)
  const on = ipcMain.on.bind(ipcMain)
  ipcMain.handle = (ch, fn) =>
    handle(ch, (e, ...a) => {
      if (!ok(e)) throw new Error('forbidden')
      return fn(e, ...a)
    })
  ipcMain.on = ((ch: string, fn: (e: IpcMainEvent, ...a: unknown[]) => void) =>
    on(ch, (e, ...a) => {
      if (ok(e)) fn(e, ...a)
    })) as typeof ipcMain.on
}
guardIpc()

let mainWindow: BrowserWindow | null = null
let ui: Ui = { theme: 'system', closeToTray: false, startMinimized: false }
let tray: Tray | null = null
let update: UpdateState | null = null
// Sair de verdade (menu da bandeja, ⌘Q, instalar atualização, logoff): o X deixa de só esconder.
let quitting = false
let splash: BrowserWindow | null = null
let splashStatus = 'iniciando'
let splashAt = 0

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

// Arquivos de build/ que vão em extraResources (bandeja, splash).
const resource = (...p: string[]): string =>
  app.isPackaged ? join(process.resourcesPath, ...p) : join(app.getAppPath(), 'build', ...p)

// Mac: template (o sistema pinta). Windows: traço claro na barra escura e vice-versa. Linux: 1x e 2x redimensionados.
function trayIcon(): Electron.NativeImage {
  if (process.platform === 'darwin') {
    const img = nativeImage.createFromPath(resource('tray', 'trayTemplate.png'))
    img.setTemplateImage(true)
    return img
  }
  if (process.platform === 'win32') {
    const dark = nativeTheme.shouldUseDarkColorsForSystemIntegratedUI
    return nativeImage.createFromPath(resource('tray', dark ? 'tray-win-light.png' : 'tray-win-dark.png'))
  }
  const src = nativeImage.createFromPath(resource('tray', 'tray-win-light@2x.png'))
  const size = traySize(process.platform)
  const img = nativeImage.createEmpty()
  for (const scaleFactor of [1, 2]) img.addRepresentation({ scaleFactor, buffer: src.resize({ width: size * scaleFactor, quality: 'best' }).toPNG() })
  return img
}

// Splash: só quando a janela vai aparecer (nunca ao iniciar minimizado). Sem rede, CSP própria, sem navegação.
function createSplash(): void {
  const s = (splash = new BrowserWindow({
    width: 520,
    height: 320,
    frame: false,
    resizable: false,
    show: false,
    center: true,
    roundedCorners: true,
    skipTaskbar: true,
    backgroundColor: '#0A0A0A',
    webPreferences: { preload: resource('splash', 'splash-preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  }))
  splashAt = Date.now()
  s.on('closed', () => (splash = null))
  s.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  s.webContents.on('will-navigate', (e) => e.preventDefault())
  // mensagens antes do carregamento se perdem: reenvia o último status ao terminar
  s.webContents.on('did-finish-load', () => {
    s.webContents.send('splash:status', splashStatus)
    s.webContents.send('splash:version', app.getVersion())
  })
  s.once('ready-to-show', () => s.show())
  s.loadFile(resource('splash', 'splash.html'))
  // Teto: fecha a splash, mas só com a janela principal criada (senão window-all-closed encerraria o app).
  setTimeout(() => mainWindow && splash?.destroy(), SPLASH_MAX_MS)
}

function setSplashStatus(t: string): void {
  splashStatus = t
  splash?.webContents.send('splash:status', t)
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
    if (a === 'show') {
      if (!splash) return win.show()
      // mínimo de 400ms p/ a splash não piscar, depois fade de 150ms e troca
      setTimeout(() => {
        splash?.webContents.send('splash:close')
        setTimeout(() => {
          win.show()
          splash?.destroy()
        }, SPLASH_FADE_MS)
      }, splashHold(Date.now() - splashAt))
    } else if (a === 'minimize') {
      win.showInactive()
      win.minimize()
    }
  })
  // V11: nunca abrir nem navegar para URL remota de dentro do app
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (e) => e.preventDefault())

  win.loadURL(RENDERER_URL)
}

const windowPrefs = (): WindowPrefs => ({ closeToTray: ui.closeToTray, startMinimized: ui.startMinimized })

app.whenReady().then(async () => {
  if (!primary) return
  // themeSource decide o prefers-color-scheme do renderer e a cor do vibrancy/mica
  const dir = app.getPath('userData')
  ui = await loadUi(dir)
  nativeTheme.themeSource = ui.theme
  if (startAction(process.platform, ui.startMinimized, ui.closeToTray) === 'show') createSplash()
  nativeTheme.on('updated', () => {
    if (mainWindow) applyChrome(mainWindow, nativeTheme.shouldUseDarkColors, process.platform)
    if (process.platform === 'win32') tray?.setImage(trayIcon()) // barra de tarefas trocou de claro/escuro
  })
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
  setSplashStatus('carregando chaves')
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
  setSplashStatus('pronto')
  createWindow(ui.startMinimized)
  app.on('activate', showWindow)
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
