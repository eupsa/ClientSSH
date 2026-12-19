import { app, dialog, ipcMain, powerMonitor, shell, type BrowserWindow } from 'electron'
import { readFile, stat } from 'node:fs/promises'
import { homedir, userInfo } from 'node:os'
import ssh2 from 'ssh2'
import { loadCandidates } from './sshconfig.ts'
import { Vault, VaultError, atomicWrite } from './vault.ts'
import { Biometric } from './biometric.ts'
import { applyImport, exportFile, readExport, summarize, type Portable } from './portable.ts'
import * as conn from './connections.ts'
import { SshManager } from './ssh.ts'
import { local, remote } from './files.ts'
import { TransferQueue } from './transfers.ts'
import { scpHome } from './scp.ts'
import * as paths from './paths.ts'
import { basename, join, posix } from 'node:path'
import { MIN_PASSWORD, type ErrorCode, type Result, type VaultStatus } from '../shared/vault'
import { DEFAULT_PREFS, mergePrefs } from '../shared/prefs.ts'
import { COMMANDS_CMD, addHistory, cleanLine, cleanSnippet, looksSecret, parseCommands } from '../shared/autocomplete.ts'
import { randomUUID } from 'node:crypto'

// Fronteira de confiança: tudo que vem do renderer é validado aqui (SPEC §V10).
function password(v: unknown): string {
  if (typeof v !== 'string' || v.length === 0 || v.length > 1024) {
    throw new VaultError('invalid-input')
  }
  return v
}

function newPassword(v: unknown): string {
  const p = password(v)
  if (p.length < MIN_PASSWORD) throw new VaultError('weak-password')
  return p
}

// Erros de fs local (string) e SFTP (número do protocolo) → código do app.
function fsError(e: unknown): ErrorCode | undefined {
  const code = (e as { code?: string | number })?.code
  if (code === 'EACCES' || code === 'EPERM' || code === 3) return 'denied'
  if (code === 'ENOENT' || code === 2) return 'not-found'
  if (code === 'EEXIST') return 'exists'
  if (code === 'session-closed') return 'session-closed'
  return undefined
}

async function run<T>(fn: () => Promise<T> | T): Promise<Result<T>> {
  try {
    return { ok: true, value: await fn() }
  } catch (e) {
    if (e instanceof VaultError) return { ok: false, error: e.code }
    const fs = fsError(e)
    if (fs) return { ok: false, error: fs }
    // Nunca logar a mensagem/objeto: pode carregar dado sensível (V4).
    console.error('ipc: erro inesperado', e instanceof Error ? e.name : typeof e)
    return { ok: false, error: 'failed' }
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
  const bio = new Biometric(app.getPath('userData'))
  // Importação em andamento: arquivo escolhido no diálogo do main e, depois da senha, dados já abertos.
  let pending: { path: string; data?: Portable } | null = null
  vault.onLock = () => {
    pending = null
    getWindow()?.webContents.send('vault:locked')
  }

  ipcMain.handle(
    'vault:status',
    async (): Promise<VaultStatus> => ({
      exists: await vault.exists(),
      unlocked: vault.unlocked,
      recovery: await vault.hasRecovery(),
      bio: await bio.enabled(),
      bioAvailable: bio.available()
    })
  )
  // Devolve a chave de recuperação, só p/ exibir agora (V16).
  ipcMain.handle('vault:create', (_e, pw: unknown) => run(() => vault.create(newPassword(pw))))
  ipcMain.handle('vault:unlock', (_e, pw: unknown) => run(() => vault.unlock(password(pw))))
  ipcMain.handle('vault:unlockBio', () =>
    run(async () => {
      let dk: Buffer
      try {
        dk = await bio.read()
      } catch (e) {
        if (e instanceof VaultError && e.code === 'denied') throw e
        await bio.disable() // Keychain não abre mais o bio.bin (V17)
        throw new VaultError('auth-failed')
      }
      try {
        await vault.unlockWithKey(dk)
      } catch (e) {
        if (e instanceof VaultError && e.code === 'auth-failed') await bio.disable()
        throw e
      } finally {
        dk.fill(0)
      }
    })
  )
  ipcMain.handle('vault:setBio', (_e, on: unknown) =>
    run(() => (on === true ? bio.enable(vault.dataKey()) : bio.disable()))
  )
  // I.recovery / I.reset
  ipcMain.handle('vault:recover', (_e, code: unknown, pw: unknown) =>
    run(() => {
      if (typeof code !== 'string' || code.length > 100) throw new VaultError('invalid-input')
      return vault.recover(code, newPassword(pw))
    })
  )
  ipcMain.handle('vault:newRecovery', (_e, pw: unknown) => run(() => vault.newRecovery(password(pw))))
  ipcMain.handle('vault:reset', (_e, confirm: unknown) =>
    run(async () => {
      if (confirm !== 'APAGAR') throw new VaultError('invalid-input')
      await bio.disable()
      await vault.reset()
    })
  )
  ipcMain.handle('vault:lock', () => run(() => vault.lock()))
  ipcMain.on('vault:activity', () => vault.touch())
  ipcMain.handle('vault:changePassword', (_e, cur: unknown, next: unknown) =>
    run(() => {
      const n = newPassword(next)
      return vault.changePassword(password(cur), n)
    })
  )

  // --- Preferências (T13). Tudo passa por sanitizePrefs. ---
  ipcMain.handle('prefs:get', () => run(() => vault.data.prefs))
  ipcMain.handle('prefs:set', (_e, partial: unknown) =>
    run(() =>
      vault.update((d) => {
        d.prefs = mergePrefs(d.prefs, partial)
        return d.prefs
      })
    )
  )
  ipcMain.handle('app:info', () => ({
    version: app.getVersion(),
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node
  }))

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
  // --- Importar ~/.ssh/config (T11). Caminho fixo; nada de caminho vindo do renderer. ---
  const sshConfig = async () => {
    const home = homedir()
    const text = await readFile(join(home, '.ssh', 'config'), 'utf8').catch((e) => {
      if ((e as { code?: string }).code === 'ENOENT') throw new VaultError('not-found')
      throw e
    })
    return loadCandidates(text, {
      home,
      localUser: userInfo().username,
      readText: async (p, max) => {
        const st = await stat(p).catch(() => null)
        return st?.isFile() && st.size <= max ? readFile(p, 'utf8').then(conn.normalizeKey) : undefined
      },
      isPrivateKey: conn.isPrivateKey,
      needsPassphrase: (k) => {
        const r = ssh2.utils.parseKey(k)
        return r instanceof Error && /encrypt|passphrase/i.test(r.message)
      },
      existing: vault.data.connections
    })
  }
  ipcMain.handle('sshcfg:preview', () =>
    run(async () => {
      const { hosts, skipped } = await sshConfig()
      // V1: chave não sai do main
      return { skipped, hosts: hosts.map(({ privateKey: _k, ...h }) => h) }
    })
  )
  ipcMain.handle('sshcfg:import', (_e, aliases: unknown) =>
    run(async () => {
      if (!Array.isArray(aliases) || aliases.length > 10_000 || !aliases.every((a) => typeof a === 'string')) {
        throw new VaultError('invalid-input')
      }
      const want = new Set(aliases)
      const { hosts } = await sshConfig()
      return vault.update((d) => conn.importHosts(d, hosts.filter((h) => want.has(h.alias))))
    })
  )

  // Só devolve o caminho escolhido; o conteúdo é lido no conn:save.
  // --- Exportar/importar .clientssh (T12). Caminho só vem dos diálogos do main (V10). ---
  const exportFilter = [{ name: 'Backup do ClientSSH', extensions: ['clientssh'] }]
  ipcMain.handle('io:export', (_e, pw: unknown) =>
    run(async () => {
      const p = password(pw)
      if (p.length < MIN_PASSWORD) throw new VaultError('weak-password')
      const data = vault.data
      const win = getWindow()
      const opts = { title: 'Exportar conexões', defaultPath: join(app.getPath('documents'), 'ClientSSH.clientssh'), filters: exportFilter }
      const r = win ? await dialog.showSaveDialog(win, opts) : await dialog.showSaveDialog(opts)
      if (r.canceled || !r.filePath) return null
      const file = r.filePath.endsWith('.clientssh') ? r.filePath : `${r.filePath}.clientssh`
      await atomicWrite(file, await exportFile(data, p))
      return file
    })
  )
  ipcMain.handle('io:pickImport', () =>
    run(async () => {
      if (!vault.unlocked) throw new VaultError('locked')
      const win = getWindow()
      const opts = { title: 'Importar conexões', properties: ['openFile' as const], filters: exportFilter }
      const r = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts)
      if (r.canceled || !r.filePaths[0]) return null
      const st = await stat(r.filePaths[0])
      if (!st.isFile() || st.size > 50 * 1024 * 1024) throw new VaultError('bad-file')
      pending = { path: r.filePaths[0] }
      return basename(r.filePaths[0])
    })
  )
  ipcMain.handle('io:previewImport', (_e, pw: unknown) =>
    run(async () => {
      if (!pending) throw new VaultError('invalid-input')
      const { data, exportedAt } = await readExport(await readFile(pending.path), password(pw))
      pending.data = data
      return summarize(vault.data, data, exportedAt)
    })
  )
  ipcMain.handle('io:applyImport', (_e, mode: unknown) =>
    run(async () => {
      if ((mode !== 'merge' && mode !== 'replace') || !pending?.data) throw new VaultError('invalid-input')
      const data = pending.data
      await vault.update((d) => applyImport(d, data, mode))
      pending = null
      return data.connections.length
    })
  )
  ipcMain.handle('io:cancelImport', () => run(() => void (pending = null)))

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
  // I.autocomplete: programas do $PATH de cada sessão, lidos uma vez sob demanda
  const commandCache = new Map<string, Promise<string[]>>()
  const ssh = new SshManager({
    getConnection: (id) => vault.data.connections.find((c) => c.id === id),
    sshPrefs: () => (vault.unlocked ? vault.data.prefs.ssh : DEFAULT_PREFS.ssh),
    knownHosts: () => (vault.unlocked ? vault.data.knownHosts : {}),
    saveHostKey: (id, fp) => vault.update((d) => void (d.knownHosts[id] = fp)),
    askHostKey: (p) =>
      new Promise((resolve) => {
        hostKeyAnswers.set(p.sessionId, resolve)
        send('ssh:hostkey', p)
      }),
    onData: (id, data) => send('ssh:data', id, data),
    onStatus: (id, status, message, retry) => {
      // sessão morreu esperando resposta: libera o verify pendente
      if (status === 'closed' || status === 'error') {
        hostKeyAnswers.get(id)?.(false)
        hostKeyAnswers.delete(id)
        transfers.failSession(id)
        commandCache.delete(id)
      }
      send('ssh:status', { sessionId: id, status, message, retry })
    }
  })
  const isId = (v: unknown): v is string => typeof v === 'string' && v.length <= 64

  // --- Autocomplete (I.autocomplete). Histórico e snippets no cofre; o filtro de segredo vale aqui também (V22). ---
  const acOn = (connId: string): boolean => {
    const c = vault.data.connections.find((x) => x.id === connId)
    return !!c && c.autocomplete !== false && vault.data.prefs.autocomplete.enabled
  }
  const historyOn = (connId: string): boolean => acOn(connId) && vault.data.prefs.autocomplete.history
  ipcMain.handle('ac:history', (_e, connId: unknown) =>
    run(() => (isId(connId) && historyOn(connId) ? [...(vault.data.history[connId] ?? [])] : []))
  )
  ipcMain.handle('ac:add', (_e, connId: unknown, line: unknown) =>
    run(async () => {
      const l = cleanLine(line)
      if (!isId(connId) || !l || looksSecret(l) || !historyOn(connId)) return false
      await vault.update((d) => void (d.history[connId] = addHistory(d.history[connId] ?? [], l)))
      return true
    })
  )
  // connId null = histórico de todas as conexões
  ipcMain.handle('ac:clear', (_e, connId: unknown) =>
    run(() =>
      vault.update((d) => {
        if (connId === null) d.history = {}
        else if (isId(connId)) delete d.history[connId]
        else throw new VaultError('invalid-input')
      })
    )
  )
  ipcMain.handle('ac:commands', (_e, id: unknown) =>
    run(() => {
      if (!isId(id)) throw new VaultError('invalid-input')
      let p = commandCache.get(id)
      if (!p) {
        p = listCommands(id)
        commandCache.set(id, p)
        p.catch(() => commandCache.delete(id))
      }
      return p
    })
  )
  // Comando fixo (V10), saída limitada a 1 MB e 5 s.
  async function listCommands(id: string): Promise<string[]> {
    const ch = await ssh.exec(id, COMMANDS_CMD)
    return new Promise((resolve) => {
      let out = ''
      const done = (): void => resolve(parseCommands(out))
      const timer = setTimeout(() => {
        ch.close()
        done()
      }, 5000)
      ch.on('data', (d: Buffer) => {
        if (out.length < 1_000_000) out += d.toString('utf8')
      })
      ch.stderr.resume()
      ch.on('close', () => {
        clearTimeout(timer)
        done()
      })
    })
  }
  ipcMain.handle('snip:list', () => run(() => vault.data.snippets.map((s) => ({ ...s }))))
  ipcMain.handle('snip:save', (_e, raw: unknown) =>
    run(() =>
      vault.update((d) => {
        let s: ReturnType<typeof cleanSnippet>
        try {
          s = cleanSnippet(raw, d.connections.map((c) => c.id))
        } catch {
          throw new VaultError('invalid-input')
        }
        const { id, ...rest } = s
        if (id === undefined) {
          const nid = randomUUID()
          d.snippets.push({ id: nid, ...rest })
          return nid
        }
        const i = d.snippets.findIndex((x) => x.id === id)
        if (i < 0) throw new VaultError('not-found')
        d.snippets[i] = { id, ...rest }
        return id
      })
    )
  )
  ipcMain.handle('snip:delete', (_e, id: unknown) =>
    run(() =>
      vault.update((d) => {
        const i = d.snippets.findIndex((x) => x.id === id)
        if (i < 0) throw new VaultError('not-found')
        d.snippets.splice(i, 1)
      })
    )
  )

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
  ipcMain.on('ssh:ack', (_e, id: unknown, n: unknown) => {
    if (isId(id) && typeof n === 'number' && Number.isFinite(n) && n > 0) ssh.ack(id, n)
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

  // --- Arquivos (T9). Todo caminho validado em paths.ts (V10); nada de shell. ---
  const transfers = new TransferQueue({
    getSftp: (id) => ssh.sftp(id),
    getExec: (id) => (cmd) => ssh.exec(id, cmd),
    emit: (t) => send('transfer:update', t)
  })
  const sid = (v: unknown): string => {
    if (!isId(v)) throw new VaultError('invalid-input')
    return v
  }
  const sftpOf = (v: unknown) => ssh.sftp(sid(v))

  ipcMain.handle('local:home', () => run(() => local.home()))
  ipcMain.handle('local:list', (_e, p: unknown) => run(() => local.list(paths.localPath(p))))
  ipcMain.handle('local:mkdir', (_e, dir: unknown, name: unknown) =>
    run(() => local.mkdir(join(paths.localPath(dir), paths.itemName(name))))
  )
  ipcMain.handle('local:rename', (_e, dir: unknown, from: unknown, to: unknown) =>
    run(() => {
      const d = paths.localPath(dir)
      return local.rename(join(d, paths.itemName(from)), join(d, paths.itemName(to)))
    })
  )
  // Local vai p/ a lixeira (recuperável), nunca rm definitivo.
  ipcMain.handle('local:trash', (_e, dir: unknown, names: unknown) =>
    run(async () => {
      const d = paths.localPath(dir)
      for (const n of paths.names(names)) await shell.trashItem(join(d, n))
    })
  )

  ipcMain.handle('sftp:home', (_e, id: unknown) => run(async () => remote.home(await sftpOf(id))))
  ipcMain.handle('sftp:list', (_e, id: unknown, p: unknown) =>
    run(async () => remote.list(await sftpOf(id), paths.remotePath(p)))
  )
  ipcMain.handle('sftp:mkdir', (_e, id: unknown, dir: unknown, name: unknown) =>
    run(async () => remote.mkdir(await sftpOf(id), posix.join(paths.remotePath(dir), paths.itemName(name))))
  )
  ipcMain.handle('sftp:rename', (_e, id: unknown, dir: unknown, from: unknown, to: unknown) =>
    run(async () => {
      const d = paths.remotePath(dir)
      return remote.rename(await sftpOf(id), posix.join(d, paths.itemName(from)), posix.join(d, paths.itemName(to)))
    })
  )
  ipcMain.handle('sftp:rm', (_e, id: unknown, dir: unknown, names: unknown) =>
    run(async () => {
      const d = paths.remotePath(dir)
      const s = await sftpOf(id)
      for (const n of paths.names(names)) await remote.rm(s, posix.join(d, n))
    })
  )
  ipcMain.handle('sftp:chmod', (_e, id: unknown, dir: unknown, name: unknown, mode: unknown) =>
    run(async () => {
      if (typeof mode !== 'number' || !Number.isInteger(mode) || mode < 0 || mode > 0o7777) {
        throw new VaultError('invalid-input')
      }
      return remote.chmod(await sftpOf(id), posix.join(paths.remotePath(dir), paths.itemName(name)), mode)
    })
  )

  ipcMain.handle('scp:home', (_e, id: unknown) => run(() => scpHome((cmd) => ssh.exec(sid(id), cmd))))
  ipcMain.handle(
    'transfer:enqueue',
    (_e, id: unknown, dir: unknown, fromDir: unknown, toDir: unknown, names: unknown, proto: unknown, toId: unknown) =>
    run(() => {
      if (dir === 'copy') {
        // servidor → servidor: só SFTP, dois caminhos remotos, duas sessões
        if (proto !== undefined && proto !== 'sftp') throw new VaultError('invalid-input')
        return transfers.enqueue(sid(id), 'copy', paths.remotePath(fromDir), paths.remotePath(toDir), paths.names(names), 'sftp', sid(toId))
      }
      if (dir !== 'download' && dir !== 'upload') throw new VaultError('invalid-input')
      if (proto !== undefined && proto !== 'sftp' && proto !== 'scp') throw new VaultError('invalid-input')
      const [from, to] =
        dir === 'download'
          ? [paths.remotePath(fromDir), paths.localPath(toDir)]
          : [paths.localPath(fromDir), paths.remotePath(toDir)]
      return transfers.enqueue(sid(id), dir, from, to, paths.names(names), proto)
    })
  )
  ipcMain.handle('transfer:list', () => run(() => transfers.list()))
  ipcMain.handle('transfer:clear', () => run(() => transfers.clearFinished()))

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
  const lockOnSleep = (): void => {
    if (vault.unlocked && vault.data.prefs.lockOnSleep) vault.lock()
  }
  powerMonitor.on('lock-screen', lockOnSleep)
  powerMonitor.on('suspend', lockOnSleep)
}
