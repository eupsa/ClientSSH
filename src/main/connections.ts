import { randomUUID } from 'node:crypto'
import ssh2 from 'ssh2'
import { VaultError, type Connection, type VaultData } from './vault.ts'
import type { ConnInput, ConnList, ConnMeta, ErrorCode, Group } from '../shared/vault'

const MAX_SECRET = 64 * 1024
const KEY_RE = /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/
const CONTROL = /[\u0000-\u001f\u007f]/

function bad(): never {
  throw new VaultError('invalid-input')
}

function text(v: unknown, max: number, opts: { spaces?: boolean } = {}): string {
  if (typeof v !== 'string') bad()
  const s = v.trim()
  if (!s || s.length > max || CONTROL.test(s)) bad()
  if (opts.spaces === false && /\s/.test(s)) bad()
  return s
}

function secret(v: unknown): string | undefined {
  if (v === undefined) return undefined
  if (typeof v !== 'string' || v.length > MAX_SECRET) bad()
  return v
}

export function isPrivateKey(s: string): boolean {
  return KEY_RE.test(s)
}

// Chave que perdeu as quebras de linha (CR solto do Mac antigo, CRLF, tudo numa linha só,
// colada de e-mail/console web). O conteúdo está certo: refaz o PEM no formato padrão.
export function normalizeKey(s: string): string {
  const t = s.replace(/\r\n?/g, '\n').trim()
  const m = t.match(/^-----BEGIN ([A-Z0-9 ]+)-----([\s\S]*?)-----END \1-----$/)
  if (!m) return t + '\n'
  const lines = m[2].trim().split('\n')
  // cabeçalhos "Proc-Type:/DEK-Info:" (PEM cifrado) ficam como estão
  const headers = lines.filter((l) => /^[A-Za-z-]+:/.test(l))
  const body = lines.filter((l) => !/^[A-Za-z-]+:/.test(l)).join('').replace(/\s+/g, '')
  const wrapped = body.match(/.{1,64}/g) ?? []
  const head = headers.length ? [...headers, ''] : []
  return [`-----BEGIN ${m[1]}-----`, ...head, ...wrapped, `-----END ${m[1]}-----`, ''].join('\n')
}

// Abre a chave como o ssh2 vai abrir na conexão: erro aparece ao salvar, não só ao conectar.
export function keyProblem(key: string, passphrase?: string): ErrorCode | undefined {
  const r = ssh2.utils.parseKey(key, passphrase)
  if (!(r instanceof Error)) return undefined
  if (/no passphrase given/i.test(r.message)) return 'key-needs-passphrase'
  if (/bad passphrase/i.test(r.message)) return 'bad-passphrase'
  return 'invalid-key'
}

// V1: só metadados e flags saem do main.
export function toMeta(c: Connection): ConnMeta {
  return {
    id: c.id,
    name: c.name,
    host: c.host,
    port: c.port,
    username: c.username,
    groupId: c.groupId,
    authType: c.authType,
    hasPassword: !!c.password,
    hasKey: !!c.privateKey,
    hasPassphrase: !!c.passphrase,
    autocomplete: c.autocomplete !== false
  }
}

export function list(d: VaultData): ConnList {
  return { groups: d.groups.map((g) => ({ ...g })), connections: d.connections.map(toMeta) }
}

// Valida tudo que veio do renderer (V10). `keyFile` = conteúdo já lido de `keyPath` pelo main.
export function saveConnection(d: VaultData, raw: unknown, keyFile?: string): string {
  if (typeof raw !== 'object' || raw === null) bad()
  const i = raw as Partial<ConnInput>
  const port = i.port
  if (typeof port !== 'number' || !Number.isInteger(port) || port < 1 || port > 65535) bad()
  if (i.authType !== 'password' && i.authType !== 'key') bad()
  if (i.groupId !== undefined && !d.groups.some((g) => g.id === i.groupId)) bad()

  const fields = {
    name: text(i.name, 100),
    host: text(i.host, 255, { spaces: false }),
    port,
    username: text(i.username, 100, { spaces: false }),
    groupId: i.groupId,
    authType: i.authType
  }
  const password = secret(i.password)
  const passphrase = secret(i.passphrase)
  const rawKey = keyFile ?? secret(i.privateKey)
  const privateKey = rawKey ? normalizeKey(rawKey) : rawKey
  if (privateKey && !isPrivateKey(privateKey)) throw new VaultError('invalid-key')

  // Monta numa cópia e só grava no cofre depois de validar: erro ⊥ deixa dado pela metade.
  const found = i.id === undefined ? undefined : d.connections.find((x) => x.id === i.id)
  if (i.id !== undefined && !found) throw new VaultError('not-found')
  const c: Connection = { ...found, id: found?.id ?? randomUUID(), ...fields }
  if (c.groupId === undefined) delete c.groupId
  if (password !== undefined) c.password = password || undefined
  if (privateKey !== undefined) c.privateKey = privateKey || undefined
  if (passphrase !== undefined) c.passphrase = passphrase || undefined
  if (i.autocomplete === false) c.autocomplete = false
  else if (i.autocomplete === true) delete c.autocomplete

  if (c.authType === 'password' && !c.password) throw new VaultError('invalid-input')
  if (c.authType === 'key' && !c.privateKey) throw new VaultError('invalid-key')
  if (c.authType === 'key') {
    const problem = keyProblem(c.privateKey!, c.passphrase)
    if (problem) throw new VaultError(problem)
  }

  if (found) d.connections[d.connections.indexOf(found)] = c
  else d.connections.push(c)
  return c.id
}

export function deleteConnection(d: VaultData, id: unknown): void {
  const idx = d.connections.findIndex((c) => c.id === id)
  if (idx < 0) throw new VaultError('not-found')
  d.connections.splice(idx, 1)
  // histórico e snippets só desta conexão vão junto
  delete d.history[id as string]
  d.snippets = d.snippets.flatMap((s) => {
    if (!s.connIds) return [s]
    const ids = s.connIds.filter((x) => x !== id)
    return ids.length ? [{ ...s, connIds: ids }] : []
  })
}

export function saveGroup(d: VaultData, raw: unknown): string {
  if (typeof raw !== 'object' || raw === null) bad()
  const g = raw as Partial<Group>
  const name = text(g.name, 100)
  if (g.id === undefined) {
    const id = randomUUID()
    d.groups.push({ id, name })
    return id
  }
  const found = d.groups.find((x) => x.id === g.id)
  if (!found) throw new VaultError('not-found')
  found.name = name
  return found.id
}

// Apagar grupo não apaga conexões: elas voltam p/ a raiz.
export function deleteGroup(d: VaultData, id: unknown): void {
  const idx = d.groups.findIndex((g) => g.id === id)
  if (idx < 0) throw new VaultError('not-found')
  d.groups.splice(idx, 1)
  for (const c of d.connections) if (c.groupId === id) delete c.groupId
}

// Importação do ~/.ssh/config. Sem chave = autenticação por senha ainda sem senha: user completa ao editar.
// Host inválido (espaço, controle, longo demais) é pulado.
export function importHosts(
  d: VaultData,
  hosts: Array<{ alias: string; host: string; port: number; username: string; privateKey?: string }>
): number {
  let n = 0
  for (const h of hosts) {
    let c: Connection
    try {
      c = {
        id: randomUUID(),
        name: text(h.alias, 100),
        host: text(h.host, 255, { spaces: false }),
        port: h.port,
        username: text(h.username, 100, { spaces: false }),
        authType: h.privateKey ? 'key' : 'password'
      }
    } catch {
      continue
    }
    if (h.privateKey) c.privateKey = normalizeKey(h.privateKey)
    d.connections.push(c)
    n++
  }
  return n
}
