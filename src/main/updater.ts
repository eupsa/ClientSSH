import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { app, ipcMain, shell, type BrowserWindow } from 'electron'
import { AppImageUpdater, autoUpdater as defaultUpdater, type AppUpdater } from 'electron-updater'
import { atomicWrite } from './vault.ts'
import { classifyUpdateError, manualDownloadUrl, updateMode } from './update-core.ts'
import type { UpdateState } from '../shared/update.ts'

// Atualização automática pelos releases do GitHub (SPEC I.update, V19).
// Única rede fora do SSH: github.com por HTTPS. O electron-updater confere o sha512 de cada arquivo.

const FIRST_CHECK_MS = 20_000
const EVERY_MS = 6 * 60 * 60 * 1000

const prefFile = (dir: string): string => join(dir, 'update.json')

async function loadAutoCheck(dir: string): Promise<boolean> {
  try {
    const v = JSON.parse(await readFile(prefFile(dir), 'utf8'))?.autoCheck
    return typeof v === 'boolean' ? v : true
  } catch {
    return true
  }
}

// onState: o main reflete o estado fora da janela (menu da bandeja, com o app escondido).
export async function registerUpdater(getWin: () => BrowserWindow | null, onState?: (s: UpdateState) => void): Promise<void> {
  const dir = app.getPath('userData')
  const mode = updateMode(process.platform, process.env, app.isPackaged, existsSync(join(process.resourcesPath, 'package-type')))
  // AppImage: escolhe o atualizador pelo APPIMAGE, não pelo arquivo package-type (um build sujo pode deixar
  // package-type=deb dentro do AppImage e o app tentaria instalar um .deb)
  const autoUpdater: AppUpdater = process.platform === 'linux' && process.env.APPIMAGE ? new AppImageUpdater() : defaultUpdater
  let state: UpdateState = { mode, phase: 'idle', current: app.getVersion(), autoCheck: await loadAutoCheck(dir) }
  const set = (p: Partial<UpdateState>): void => {
    state = { ...state, ...p }
    getWin()?.webContents.send('update:state', state)
    onState?.(state)
  }

  let inflight: Promise<void> | null = null
  function check(manual: boolean): Promise<void> {
    if (mode === 'off') return Promise.resolve()
    // já baixando ou pronto: não recomeça
    if (inflight || state.phase === 'downloading' || state.phase === 'ready') return inflight ?? Promise.resolve()
    set({ phase: 'checking', error: undefined })
    inflight = autoUpdater
      .checkForUpdates()
      .then((r) => {
        // erro de download chega pelo evento 'error'; sem este catch vira unhandled rejection
        void r?.downloadPromise?.catch(() => undefined)
        if (!r?.isUpdateAvailable && state.phase === 'checking') set({ phase: 'none' })
      })
      .catch((e) => {
        const k = classifyUpdateError(e)
        if (k === 'none') set({ phase: 'none' })
        // checagem sozinha em segundo plano: sem internet não incomoda ninguém
        else set({ phase: manual ? 'error' : 'idle', error: manual ? k : undefined })
      })
      .finally(() => (inflight = null))
    return inflight
  }

  ipcMain.handle('update:get', () => state)
  ipcMain.handle('update:check', async () => {
    await check(true)
    return state
  })
  ipcMain.handle('update:setAuto', async (_e, v: unknown) => {
    if (typeof v !== 'boolean') return state
    await atomicWrite(prefFile(dir), Buffer.from(JSON.stringify({ autoCheck: v })))
    set({ autoCheck: v })
    return state
  })
  // modo manual: abre o arquivo da versão nova no navegador
  ipcMain.handle('update:download', () => {
    if (mode !== 'manual' || state.phase !== 'available' || !state.version) return false
    void shell.openExternal(manualDownloadUrl(process.platform, process.env, state.version))
    return true
  })
  ipcMain.handle('update:install', () => {
    if (mode !== 'auto' || state.phase !== 'ready') return false
    // fecha as janelas e roda o instalador em silêncio; reabre o app no fim
    setImmediate(() => autoUpdater.quitAndInstall(true, true))
    return true
  })

  if (mode === 'off') return

  autoUpdater.logger = null
  autoUpdater.autoDownload = mode === 'auto'
  autoUpdater.autoInstallOnAppQuit = mode === 'auto'
  autoUpdater.allowPrerelease = false
  autoUpdater.allowDowngrade = false
  autoUpdater.on('update-available', (i) => set({ phase: mode === 'auto' ? 'downloading' : 'available', version: i.version, percent: 0 }))
  autoUpdater.on('update-not-available', () => set({ phase: 'none' }))
  autoUpdater.on('download-progress', (p) => set({ phase: 'downloading', percent: Math.round(p.percent) }))
  autoUpdater.on('update-downloaded', (i) => set({ phase: 'ready', version: i.version, percent: 100 }))
  // EventEmitter sem ouvinte de 'error' derruba o processo
  autoUpdater.on('error', (e) => {
    if (state.phase === 'downloading') set({ phase: 'error', error: classifyUpdateError(e) === 'offline' ? 'offline' : 'failed' })
  })

  const tick = (): void => void (state.autoCheck && check(false))
  setTimeout(tick, FIRST_CHECK_MS)
  setInterval(tick, EVERY_MS)
}
