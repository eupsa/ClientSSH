import { contextBridge, ipcRenderer } from 'electron'
import type { ConnInput, ConnList, Group, Result, VaultStatus } from '../shared/vault'

// API IPC tipada (SPEC §I.ipc). Só funções específicas, nunca ipcRenderer cru.
const api = {
  platform: process.platform,
  vault: {
    status: (): Promise<VaultStatus> => ipcRenderer.invoke('vault:status'),
    create: (password: string): Promise<Result> => ipcRenderer.invoke('vault:create', password),
    unlock: (password: string): Promise<Result> => ipcRenderer.invoke('vault:unlock', password),
    lock: (): Promise<Result> => ipcRenderer.invoke('vault:lock'),
    activity: (): void => ipcRenderer.send('vault:activity'),
    onLocked: (cb: () => void): (() => void) => {
      const h = (): void => cb()
      ipcRenderer.on('vault:locked', h)
      return () => ipcRenderer.removeListener('vault:locked', h)
    }
  },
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
