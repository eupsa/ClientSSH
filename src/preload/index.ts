import { contextBridge } from 'electron'

// API IPC tipada (SPEC §I.ipc) cresce aqui nas próximas tarefas
const api = {
  platform: process.platform
}

contextBridge.exposeInMainWorld('api', api)

export type Api = typeof api
