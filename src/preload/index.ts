import { contextBridge, ipcRenderer } from 'electron'
import type { ConnInput, ConnList, Group, Result, VaultStatus } from '../shared/vault'
import type { HostKeyPrompt, StatusEvent } from '../shared/ssh'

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
    create: (password: string): Promise<Result> => ipcRenderer.invoke('vault:create', password),
    unlock: (password: string): Promise<Result> => ipcRenderer.invoke('vault:unlock', password),
    lock: (): Promise<Result> => ipcRenderer.invoke('vault:lock'),
    activity: (): void => ipcRenderer.send('vault:activity'),
    onLocked: (cb: () => void): (() => void) => on('vault:locked', cb)
  },
  ssh: {
    open: (connId: string, cols: number, rows: number): Promise<Result<string>> =>
      ipcRenderer.invoke('ssh:open', connId, cols, rows),
    write: (id: string, data: string): void => ipcRenderer.send('ssh:write', id, data),
    resize: (id: string, cols: number, rows: number): void =>
      ipcRenderer.send('ssh:resize', id, cols, rows),
    close: (id: string): void => ipcRenderer.send('ssh:close', id),
    answerHostKey: (id: string, ok: boolean): void => ipcRenderer.send('ssh:hostkeyAnswer', id, ok),
    onData: (cb: (id: string, data: Uint8Array) => void): (() => void) => on('ssh:data', cb),
    onStatus: (cb: (e: StatusEvent) => void): (() => void) => on('ssh:status', cb),
    onHostKey: (cb: (p: HostKeyPrompt) => void): (() => void) => on('ssh:hostkey', cb)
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
  }
}

contextBridge.exposeInMainWorld('api', api)

export type Api = typeof api
