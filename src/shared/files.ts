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
// copy = servidor → servidor (SFTP de uma sessão p/ o SFTP de outra, em fluxo pelo app)
export type Direction = 'download' | 'upload' | 'copy'
export type Protocol = 'sftp' | 'scp'

export interface Transfer {
  id: string
  sessionId: string // origem em download/copy, destino em upload
  toSessionId?: string // destino em copy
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
