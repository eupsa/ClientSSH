import { randomUUID } from 'node:crypto'
import { CryptoError, EXPORT_MAGIC, decryptWithPassword, encryptWithPassword, type KdfParams } from './crypto.ts'
import { SCHEMA_VERSION, VaultError, type Connection, type VaultData } from './vault.ts'
import type { Group, ImportMode, ImportSummary } from '../shared/vault'

// Arquivo .clientssh (SPEC I.export): mesmo formato do cofre c/ magic próprio e senha própria.
// Leva conexões (c/ segredos), grupos e host keys. Prefs ficam: são da máquina.

export interface Portable {
  connections: Connection[]
  groups: Group[]
  knownHosts: Record<string, string>
}

export async function exportFile(d: VaultData, password: string, kdf?: KdfParams): Promise<Buffer> {
  const body = {
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    data: { connections: d.connections, groups: d.groups, knownHosts: d.knownHosts }
  }
  const plain = Buffer.from(JSON.stringify(body), 'utf8')
  const { sealed, key } = await encryptWithPassword(EXPORT_MAGIC, password, plain, kdf)
  key.fill(0)
  plain.fill(0)
  return sealed
}

const str = (v: unknown, max: number): v is string => typeof v === 'string' && v.length > 0 && v.length <= max
const opt = (v: unknown, max: number): boolean => v === undefined || (typeof v === 'string' && v.length <= max)

// Arquivo vem de fora: valida cada campo antes de deixar entrar no cofre.
function validConnection(c: unknown): c is Connection {
  const x = c as Connection
  return (
    typeof x === 'object' &&
    x !== null &&
    str(x.id, 64) &&
    str(x.name, 100) &&
    str(x.host, 255) &&
    str(x.username, 100) &&
    Number.isInteger(x.port) &&
    x.port >= 1 &&
    x.port <= 65535 &&
    (x.authType === 'password' || x.authType === 'key') &&
    opt(x.groupId, 64) &&
    opt(x.password, 65536) &&
    opt(x.privateKey, 65536) &&
    opt(x.passphrase, 65536)
  )
}

export async function readExport(buf: Buffer, password: string): Promise<{ data: Portable; exportedAt: string }> {
  let plain: Buffer
  try {
    const opened = await decryptWithPassword(buf, EXPORT_MAGIC, password)
    opened.key.fill(0)
    plain = opened.plaintext
  } catch (e) {
    if (e instanceof CryptoError && e.code === 'auth-failed') throw new VaultError('auth-failed')
    throw new VaultError('bad-file')
  }
  let body: { schemaVersion?: unknown; exportedAt?: unknown; data?: Partial<Portable> }
  try {
    body = JSON.parse(plain.toString('utf8'))
  } catch {
    throw new VaultError('bad-file')
  } finally {
    plain.fill(0)
  }
  if (typeof body?.schemaVersion !== 'number') throw new VaultError('bad-file')
  // V9
  if (body.schemaVersion > SCHEMA_VERSION) throw new VaultError('newer-file')
  const d = body.data ?? {}
  const connections = Array.isArray(d.connections) ? d.connections : []
  const groups = Array.isArray(d.groups) ? d.groups : []
  const knownHosts = d.knownHosts && typeof d.knownHosts === 'object' ? d.knownHosts : {}
  if (!connections.every(validConnection)) throw new VaultError('bad-file')
  if (!groups.every((g) => str(g?.id, 64) && str(g?.name, 100))) throw new VaultError('bad-file')
  if (!Object.entries(knownHosts).every(([k, v]) => str(k, 300) && str(v, 200))) throw new VaultError('bad-file')
  const ids = new Set(groups.map((g) => g.id))
  return {
    exportedAt: typeof body.exportedAt === 'string' ? body.exportedAt : '',
    data: {
      // grupo que não veio no arquivo: conexão vai p/ a raiz
      connections: connections.map((c) => (c.groupId && !ids.has(c.groupId) ? { ...c, groupId: undefined } : c)),
      groups: groups.map((g) => ({ id: g.id, name: g.name })),
      knownHosts
    }
  }
}

export function summarize(d: VaultData, p: Portable, exportedAt: string): ImportSummary {
  const connIds = new Set(d.connections.map((c) => c.id))
  const groupIds = new Set(d.groups.map((g) => g.id))
  return {
    exportedAt,
    connections: p.connections.length,
    groups: p.groups.length,
    knownHosts: Object.keys(p.knownHosts).length,
    conflicts: p.connections.filter((c) => connIds.has(c.id)).length + p.groups.filter((g) => groupIds.has(g.id)).length
  }
}

// V8: id repetido → merge mantém os dois (o importado ganha id novo); replace sobrescreve o existente.
// Host keys: merge mantém a chave já confiada neste PC; replace usa a do arquivo.
export function applyImport(d: VaultData, p: Portable, mode: ImportMode): void {
  const groupMap = new Map<string, string>()
  for (const g of p.groups) {
    const i = d.groups.findIndex((x) => x.id === g.id)
    if (i < 0) d.groups.push({ ...g })
    else if (mode === 'replace') d.groups[i] = { ...g }
    else {
      const id = randomUUID()
      groupMap.set(g.id, id)
      d.groups.push({ id, name: g.name })
    }
  }
  for (const c of p.connections) {
    const groupId = c.groupId ? (groupMap.get(c.groupId) ?? c.groupId) : undefined
    const next: Connection = { ...c, groupId }
    if (!groupId) delete next.groupId
    const i = d.connections.findIndex((x) => x.id === c.id)
    if (i < 0) d.connections.push(next)
    else if (mode === 'replace') d.connections[i] = next
    else d.connections.push({ ...next, id: randomUUID() })
  }
  for (const [k, v] of Object.entries(p.knownHosts)) {
    if (mode === 'replace' || !(k in d.knownHosts)) d.knownHosts[k] = v
  }
}
