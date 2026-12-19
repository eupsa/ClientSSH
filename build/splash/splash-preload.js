// CommonJS puro: preload com sandbox: true não carrega ESM nem outros módulos além de electron.
const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld('splash', {
  onStatus: (cb) => ipcRenderer.on('splash:status', (_e, t) => cb(String(t))),
  onVersion: (cb) => ipcRenderer.on('splash:version', (_e, v) => cb(String(v))),
  onClose: (cb) => ipcRenderer.on('splash:close', () => cb())
})
