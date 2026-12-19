import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type {
  ConnInput,
  ConnList,
  Group,
  ImportMode,
  ImportSummary,
  Result,
  SshImportPreview,
  VaultStatus
} from '../shared/vault'
import type { HostKeyPrompt, StatusEvent } from '../shared/ssh'
import type { AppTheme, Prefs, PrefsPatch, WindowPrefs } from '../shared/prefs'
import type { Direction, Listing, Protocol, Transfer } from '../shared/files'
import type { UpdateState } from '../shared/update'
import type { Snippet } from '../shared/autocomplete'

function on<T extends unknown[]>(ch: string, cb: (...args: T) => void): () => void {
  const h = (_e: unknown, ...args: unknown[]): void => cb(...(args as T))
  ipcRenderer.on(ch, h)
  return () => ipcRenderer.removeListener(ch, h)
}

// API IPC tipada (SPEC §I.ipc). Só funções específicas, nunca ipcRenderer cru.
const api = {
  platform: process.platform,
  vault: {
    status: (): Promise<VaultStatus> => ipcRenderer.invoke('vault:status'),
    // devolve a chave de recuperação, p/ mostrar uma vez
    create: (password: string): Promise<Result<string>> => ipcRenderer.invoke('vault:create', password),
    unlock: (password: string): Promise<Result> => ipcRenderer.invoke('vault:unlock', password),
    unlockBio: (): Promise<Result> => ipcRenderer.invoke('vault:unlockBio'),
    setBio: (on: boolean): Promise<Result> => ipcRenderer.invoke('vault:setBio', on),
    recover: (code: string, password: string): Promise<Result> => ipcRenderer.invoke('vault:recover', code, password),
    newRecovery: (password: string): Promise<Result<string>> => ipcRenderer.invoke('vault:newRecovery', password),
    reset: (confirm: 'APAGAR'): Promise<Result> => ipcRenderer.invoke('vault:reset', confirm),
    lock: (): Promise<Result> => ipcRenderer.invoke('vault:lock'),
    activity: (): void => ipcRenderer.send('vault:activity'),
    changePassword: (current: string, next: string): Promise<Result> =>
      ipcRenderer.invoke('vault:changePassword', current, next),
    onLocked: (cb: () => void): (() => void) => on('vault:locked', cb)
  },
  ssh: {
    open: (connId: string, cols: number, rows: number): Promise<Result<string>> =>
      ipcRenderer.invoke('ssh:open', connId, cols, rows),
    write: (id: string, data: string): void => ipcRenderer.send('ssh:write', id, data),
    ack: (id: string, bytes: number): void => ipcRenderer.send('ssh:ack', id, bytes),
    resize: (id: string, cols: number, rows: number): void =>
      ipcRenderer.send('ssh:resize', id, cols, rows),
    close: (id: string): void => ipcRenderer.send('ssh:close', id),
    answerHostKey: (id: string, ok: boolean): void => ipcRenderer.send('ssh:hostkeyAnswer', id, ok),
    onData: (cb: (id: string, data: Uint8Array) => void): (() => void) => on('ssh:data', cb),
    onStatus: (cb: (e: StatusEvent) => void): (() => void) => on('ssh:status', cb),
    onHostKey: (cb: (p: HostKeyPrompt) => void): (() => void) => on('ssh:hostkey', cb)
  },
  local: {
    home: (): Promise<Result<string>> => ipcRenderer.invoke('local:home'),
    list: (path: string): Promise<Result<Listing>> => ipcRenderer.invoke('local:list', path),
    mkdir: (dir: string, name: string): Promise<Result> => ipcRenderer.invoke('local:mkdir', dir, name),
    rename: (dir: string, from: string, to: string): Promise<Result> =>
      ipcRenderer.invoke('local:rename', dir, from, to),
    trash: (dir: string, names: string[]): Promise<Result> => ipcRenderer.invoke('local:trash', dir, names),
    // Caminho real de um arquivo arrastado do Finder/Explorer
    pathForFile: (f: File): string => webUtils.getPathForFile(f)
  },
  sftp: {
    home: (id: string): Promise<Result<string>> => ipcRenderer.invoke('sftp:home', id),
    list: (id: string, path: string): Promise<Result<Listing>> => ipcRenderer.invoke('sftp:list', id, path),
    mkdir: (id: string, dir: string, name: string): Promise<Result> =>
      ipcRenderer.invoke('sftp:mkdir', id, dir, name),
    rename: (id: string, dir: string, from: string, to: string): Promise<Result> =>
      ipcRenderer.invoke('sftp:rename', id, dir, from, to),
    rm: (id: string, dir: string, names: string[]): Promise<Result> => ipcRenderer.invoke('sftp:rm', id, dir, names),
    chmod: (id: string, dir: string, name: string, mode: number): Promise<Result> =>
      ipcRenderer.invoke('sftp:chmod', id, dir, name, mode)
  },
  scp: {
    home: (id: string): Promise<Result<string>> => ipcRenderer.invoke('scp:home', id)
  },
  transfer: {
    enqueue: (
      id: string,
      dir: Direction,
      fromDir: string,
      toDir: string,
      names: string[],
      protocol?: Protocol,
      toSessionId?: string // destino quando dir = 'copy'
    ): Promise<Result<string[]>> => ipcRenderer.invoke('transfer:enqueue', id, dir, fromDir, toDir, names, protocol, toSessionId),
    list: (): Promise<Result<Transfer[]>> => ipcRenderer.invoke('transfer:list'),
    clear: (): Promise<Result> => ipcRenderer.invoke('transfer:clear'),
    onUpdate: (cb: (t: Transfer) => void): (() => void) => on('transfer:update', cb)
  },
  openExternal: (url: string): void => ipcRenderer.send('shell:openExternal', url),
  conn: {
    list: (): Promise<Result<ConnList>> => ipcRenderer.invoke('conn:list'),
    save: (input: ConnInput): Promise<Result<string>> => ipcRenderer.invoke('conn:save', input),
    delete: (id: string): Promise<Result> => ipcRenderer.invoke('conn:delete', id),
    saveGroup: (g: Partial<Group> & { name: string }): Promise<Result<string>> =>
      ipcRenderer.invoke('conn:saveGroup', g),
    deleteGroup: (id: string): Promise<Result> => ipcRenderer.invoke('conn:deleteGroup', id),
    pickKey: (): Promise<string | null> => ipcRenderer.invoke('conn:pickKey')
  },
  io: {
    export: (password: string): Promise<Result<string | null>> => ipcRenderer.invoke('io:export', password),
    pickImport: (): Promise<Result<string | null>> => ipcRenderer.invoke('io:pickImport'),
    previewImport: (password: string): Promise<Result<ImportSummary>> => ipcRenderer.invoke('io:previewImport', password),
    applyImport: (mode: ImportMode): Promise<Result<number>> => ipcRenderer.invoke('io:applyImport', mode),
    cancelImport: (): Promise<Result> => ipcRenderer.invoke('io:cancelImport')
  },
  prefs: {
    get: (): Promise<Result<Prefs>> => ipcRenderer.invoke('prefs:get'),
    set: (p: PrefsPatch): Promise<Result<Prefs>> =>
      ipcRenderer.invoke('prefs:set', p)
  },
  theme: {
    get: (): Promise<AppTheme> => ipcRenderer.invoke('theme:get'),
    set: (t: AppTheme): Promise<boolean> => ipcRenderer.invoke('theme:set', t)
  },
  // I.autocomplete
  ac: {
    history: (connId: string): Promise<Result<string[]>> => ipcRenderer.invoke('ac:history', connId),
    add: (connId: string, line: string): Promise<Result<boolean>> => ipcRenderer.invoke('ac:add', connId, line),
    clear: (connId: string | null): Promise<Result> => ipcRenderer.invoke('ac:clear', connId),
    commands: (sessionId: string): Promise<Result<string[]>> => ipcRenderer.invoke('ac:commands', sessionId)
  },
  snippets: {
    list: (): Promise<Result<Snippet[]>> => ipcRenderer.invoke('snip:list'),
    save: (s: Omit<Snippet, 'id'> & { id?: string }): Promise<Result<string>> => ipcRenderer.invoke('snip:save', s),
    delete: (id: string): Promise<Result> => ipcRenderer.invoke('snip:delete', id)
  },
  windowPrefs: {
    get: (): Promise<WindowPrefs> => ipcRenderer.invoke('window:get'),
    set: (p: Partial<WindowPrefs>): Promise<WindowPrefs> => ipcRenderer.invoke('window:set', p)
  },
  update: {
    get: (): Promise<UpdateState> => ipcRenderer.invoke('update:get'),
    check: (): Promise<UpdateState> => ipcRenderer.invoke('update:check'),
    setAuto: (v: boolean): Promise<UpdateState> => ipcRenderer.invoke('update:setAuto', v),
    download: (): Promise<boolean> => ipcRenderer.invoke('update:download'),
    install: (): Promise<boolean> => ipcRenderer.invoke('update:install'),
    onState: (cb: (s: UpdateState) => void): (() => void) => on('update:state', cb)
  },
  appInfo: (): Promise<{ version: string; electron: string; chrome: string; node: string }> => ipcRenderer.invoke('app:info'),
  sshcfg: {
    preview: (): Promise<Result<SshImportPreview>> => ipcRenderer.invoke('sshcfg:preview'),
    import: (aliases: string[]): Promise<Result<number>> => ipcRenderer.invoke('sshcfg:import', aliases)
  }
}

contextBridge.exposeInMainWorld('api', api)

export type Api = typeof api
