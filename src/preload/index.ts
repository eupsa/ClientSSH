import { contextBridge } from 'electron'

// API IPC tipada (SPEC §I.ipc) entra aqui nas próximas tarefas
const api = {}

contextBridge.exposeInMainWorld('api', api)

export type Api = typeof api
