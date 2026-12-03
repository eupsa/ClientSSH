import { dialog, ipcMain, powerMonitor, type BrowserWindow } from 'electron'
import { readFile, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { Vault, VaultError } from './vault.ts'
import * as conn from './connections.ts'
import { MIN_PASSWORD, type Result, type VaultStatus } from '../shared/vault'

// Fronteira de confiança: tudo que vem do renderer é validado aqui (SPEC §V10).
function password(v: unknown): string {
  if (typeof v !== 'string' || v.length === 0 || v.length > 1024) {
    throw new VaultError('invalid-input')
  }
  return v
}

async function run<T>(fn: () => Promise<T> | T): Promise<Result<T>> {
  try {
    return { ok: true, value: await fn() }
  } catch (e) {
    if (e instanceof VaultError) return { ok: false, error: e.code }
    // Nunca logar a mensagem/objeto: pode carregar dado sensível (V4).
    console.error('ipc: erro inesperado', e instanceof Error ? e.name : typeof e)
    return { ok: false, error: 'corrupt' }
  }
}

// Lê a chave escolhida pelo usuário. Conteúdo vai direto p/ o cofre, ⊥ volta ao renderer (V1).
async function readKeyFile(path: unknown): Promise<string | undefined> {
  if (path === undefined) return undefined
  if (typeof path !== 'string' || !path) throw new VaultError('invalid-input')
  const st = await stat(path).catch(() => null)
  if (!st?.isFile() || st.size > 64 * 1024) throw new VaultError('invalid-key')
  return readFile(path, 'utf8')
}

export function registerVaultIpc(vault: Vault, getWindow: () => BrowserWindow | null): void {
  vault.onLock = () => getWindow()?.webContents.send('vault:locked')

  ipcMain.handle(
    'vault:status',
    async (): Promise<VaultStatus> => ({ exists: await vault.exists(), unlocked: vault.unlocked })
  )
  ipcMain.handle('vault:create', (_e, pw: unknown) =>
    run(() => {
      const p = password(pw)
      if (p.length < MIN_PASSWORD) throw new VaultError('weak-password')
      return vault.create(p)
    })
  )
  ipcMain.handle('vault:unlock', (_e, pw: unknown) => run(() => vault.unlock(password(pw))))
  ipcMain.handle('vault:lock', () => run(() => vault.lock()))
  ipcMain.on('vault:activity', () => vault.touch())

  ipcMain.handle('conn:list', () => run(() => conn.list(vault.data)))
  ipcMain.handle('conn:save', (_e, input: unknown) =>
    run(async () => {
      const keyPath = (input as { keyPath?: unknown } | null)?.keyPath
      const keyFile = await readKeyFile(keyPath)
      return vault.update((d) => conn.saveConnection(d, input, keyFile))
    })
  )
  ipcMain.handle('conn:delete', (_e, id: unknown) =>
    run(() => vault.update((d) => conn.deleteConnection(d, id)))
  )
  ipcMain.handle('conn:saveGroup', (_e, g: unknown) =>
    run(() => vault.update((d) => conn.saveGroup(d, g)))
  )
  ipcMain.handle('conn:deleteGroup', (_e, id: unknown) =>
    run(() => vault.update((d) => conn.deleteGroup(d, id)))
  )
  // Só devolve o caminho escolhido; o conteúdo é lido no conn:save.
  ipcMain.handle('conn:pickKey', async () => {
    const win = getWindow()
    const opts = {
      title: 'Escolher chave privada',
      defaultPath: join(homedir(), '.ssh'),
      properties: ['openFile', 'showHiddenFiles'] as Array<'openFile' | 'showHiddenFiles'>
    }
    const r = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts)
    return r.canceled ? null : r.filePaths[0]
  })

  // Tela bloqueada ou suspensão também trancam o cofre.
  powerMonitor.on('lock-screen', () => vault.lock())
  powerMonitor.on('suspend', () => vault.lock())
}
