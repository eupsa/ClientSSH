export type EntryType = 'file' | 'dir' | 'link'

export interface Entry {
  name: string
  type: EntryType
  // p/ links: true se o alvo é diretório (dá p/ entrar)
  isDir: boolean
  size: number
  mtime: number // ms
  mode: number
}

export interface Listing {
  path: string
  entries: Entry[]
}

export type TransferStatus = 'queued' | 'running' | 'done' | 'error'
export type Direction = 'download' | 'upload'
export type Protocol = 'sftp' | 'scp'

export interface Transfer {
  id: string
  sessionId: string
  direction: Direction
  protocol: Protocol
  name: string
  from: string
  to: string // pasta de destino
  transferred: number
  total: number
  status: TransferStatus
  error?: string
}
