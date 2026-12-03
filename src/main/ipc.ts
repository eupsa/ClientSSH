import { app, dialog, ipcMain, powerMonitor, shell, type BrowserWindow } from 'electron'
import { readFile, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { Vault, VaultError } from './vault.ts'
import * as conn from './connections.ts'
import { SshManager } from './ssh.ts'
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

  // --- SSH (T7/T8) ---
  const send = (ch: string, ...args: unknown[]): void => getWindow()?.webContents.send(ch, ...args)
  const hostKeyAnswers = new Map<string, (ok: boolean) => void>()
  const ssh = new SshManager({
    getConnection: (id) => vault.data.connections.find((c) => c.id === id),
    knownHosts: () => (vault.unlocked ? vault.data.knownHosts : {}),
    saveHostKey: (id, fp) => vault.update((d) => void (d.knownHosts[id] = fp)),
    askHostKey: (p) =>
      new Promise((resolve) => {
        hostKeyAnswers.set(p.sessionId, resolve)
        send('ssh:hostkey', p)
      }),
    onData: (id, data) => send('ssh:data', id, data),
    onStatus: (id, status, message) => {
      // sessão morreu esperando resposta: libera o verify pendente
      if (status === 'closed' || status === 'error') {
        hostKeyAnswers.get(id)?.(false)
        hostKeyAnswers.delete(id)
      }
      send('ssh:status', { sessionId: id, status, message })
    }
  })
  const isId = (v: unknown): v is string => typeof v === 'string' && v.length <= 64

  ipcMain.handle('ssh:open', (_e, connId: unknown, cols: unknown, rows: unknown) =>
    run(() => {
      if (!isId(connId) || typeof cols !== 'number' || typeof rows !== 'number') {
        throw new VaultError('invalid-input')
      }
      if (!vault.data.connections.some((c) => c.id === connId)) throw new VaultError('not-found')
      return ssh.open(connId, cols, rows)
    })
  )
  ipcMain.on('ssh:write', (_e, id: unknown, data: unknown) => {
    if (isId(id) && typeof data === 'string' && data.length <= 1024 * 1024) ssh.write(id, data)
  })
  ipcMain.on('ssh:resize', (_e, id: unknown, cols: unknown, rows: unknown) => {
    if (isId(id) && typeof cols === 'number' && typeof rows === 'number') ssh.resize(id, cols, rows)
  })
  ipcMain.on('ssh:close', (_e, id: unknown) => {
    if (isId(id)) ssh.close(id)
  })
  ipcMain.on('ssh:hostkeyAnswer', (_e, id: unknown, ok: unknown) => {
    if (!isId(id)) return
    hostKeyAnswers.get(id)?.(ok === true)
    hostKeyAnswers.delete(id)
  })
  app.on('before-quit', () => ssh.closeAll())

  // Links clicados no terminal abrem no navegador do sistema; só http(s).
  ipcMain.on('shell:openExternal', (_e, url: unknown) => {
    if (typeof url !== 'string') return
    try {
      const u = new URL(url)
      if (u.protocol === 'http:' || u.protocol === 'https:') void shell.openExternal(u.href)
    } catch {
      // URL inválida: ignora
    }
  })

  // Tela bloqueada ou suspensão também trancam o cofre.
  powerMonitor.on('lock-screen', () => vault.lock())
  powerMonitor.on('suspend', () => vault.lock())
}
