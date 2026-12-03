import { contextBridge, ipcRenderer } from 'electron'
import type { Result, VaultStatus } from '../shared/vault'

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
  }
}

contextBridge.exposeInMainWorld('api', api)

export type Api = typeof api
