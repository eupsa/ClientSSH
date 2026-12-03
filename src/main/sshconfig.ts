// Leitura de ~/.ssh/config (SPEC I.sshcfg). Parser puro + resolução no estilo do OpenSSH:
// para cada opção vale o primeiro valor achado entre os blocos `Host` que casam com o alias.

export interface SshHost {
  alias: string
  hostName: string
  user?: string
  port?: number
  identityFiles: string[]
}

export interface SshConfig {
  hosts: SshHost[]
  // Include e Match não são seguidos na v1: a UI avisa
  skipped: { include: boolean; match: boolean }
}

interface Block {
  patterns: string[] | null // null = bloco Match (ignorado)
  opts: Array<[string, string]>
}

const WANTED = new Set(['hostname', 'user', 'port', 'identityfile'])

function unquote(s: string): string {
  return s.length >= 2 && s.startsWith('"') && s.endsWith('"') ? s.slice(1, -1) : s
}

function words(s: string): string[] {
  return (s.match(/"[^"]*"|\S+/g) ?? []).map(unquote)
}

function glob(p: string): RegExp {
  const re = p.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')
  return new RegExp(`^${re}$`, 'i')
}

// Casa se algum padrão positivo casa e nenhum negado (!pat) casa.
export function matches(patterns: string[], alias: string): boolean {
  let hit = false
  for (const p of patterns) {
    if (p.startsWith('!')) {
      if (glob(p.slice(1)).test(alias)) return false
    } else if (glob(p).test(alias)) hit = true
  }
  return hit
}

const isConcrete = (p: string): boolean => !/[*?!]/.test(p)

export function parseSshConfig(text: string): SshConfig {
  const blocks: Block[] = [{ patterns: ['*'], opts: [] }] // linhas antes do 1º Host valem p/ todos
  const skipped = { include: false, match: false }
  const aliases: string[] = []

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    const m = /^(\S+?)(?:\s*=\s*|\s+)(.*)$/.exec(line)
    if (!m) continue
    const key = m[1].toLowerCase()
    const value = m[2].trim()
    if (key === 'host') {
      const patterns = words(value)
      blocks.push({ patterns, opts: [] })
      for (const p of patterns) if (isConcrete(p) && !aliases.includes(p)) aliases.push(p)
    } else if (key === 'match') {
      skipped.match = true
      blocks.push({ patterns: null, opts: [] })
    } else if (key === 'include') {
      skipped.include = true
    } else if (WANTED.has(key)) {
      blocks[blocks.length - 1].opts.push([key, unquote(value)])
    }
  }

  const hosts = aliases.map((alias): SshHost => {
    const got = new Map<string, string>()
    const identityFiles: string[] = []
    for (const b of blocks) {
      if (!b.patterns || !matches(b.patterns, alias)) continue
      for (const [k, v] of b.opts) {
        if (k === 'identityfile') identityFiles.push(v)
        else if (!got.has(k)) got.set(k, v)
      }
    }
    const port = Number(got.get('port'))
    const hostName = (got.get('hostname') ?? alias).replace(/%h/g, alias).replace(/%%/g, '%')
    return {
      alias,
      hostName,
      user: got.get('user'),
      port: Number.isInteger(port) && port >= 1 && port <= 65535 ? port : undefined,
      identityFiles
    }
  })
  return { hosts, skipped }
}

// Expande ~ e tokens comuns do IdentityFile. Token desconhecido → undefined (pula o arquivo).
export function expandPath(p: string, ctx: { home: string; localUser: string; user: string; host: string }): string | undefined {
  let s = p.startsWith('~/') || p === '~' ? ctx.home + p.slice(1) : p
  let unknown = false
  s = s.replace(/%(.)/g, (_m, t: string) => {
    if (t === '%') return '%'
    if (t === 'd') return ctx.home
    if (t === 'u') return ctx.localUser
    if (t === 'r') return ctx.user
    if (t === 'h') return ctx.host
    unknown = true
    return ''
  })
  return unknown ? undefined : s
}

// --- Do arquivo p/ o cofre. Conteúdo da chave fica no main (V1); a prévia só leva flags. ---

export type ImportAuth = 'key' | 'key-locked' | 'password'

export interface Candidate {
  alias: string
  host: string
  port: number
  username: string
  auth: ImportAuth
  exists: boolean
  privateKey?: string
}

const DEFAULT_KEYS = ['id_ed25519', 'id_ecdsa', 'id_rsa']
const MAX_KEY = 64 * 1024

export interface LoadDeps {
  home: string
  localUser: string
  readText: (path: string, max: number) => Promise<string | undefined> // undefined = não existe/grande demais
  isPrivateKey: (s: string) => boolean
  needsPassphrase: (key: string) => boolean
  existing: Array<{ host: string; port: number; username: string }>
}

export async function loadCandidates(text: string, d: LoadDeps): Promise<{ hosts: Candidate[]; skipped: SshConfig['skipped'] }> {
  const { hosts, skipped } = parseSshConfig(text)
  const out: Candidate[] = []
  for (const h of hosts) {
    const username = h.user ?? d.localUser
    const port = h.port ?? 22
    const ctx = { home: d.home, localUser: d.localUser, user: username, host: h.hostName }
    // Sem IdentityFile o OpenSSH tenta as chaves padrão; fazemos igual.
    const files = h.identityFiles.length ? h.identityFiles : DEFAULT_KEYS.map((k) => `~/.ssh/${k}`)
    let privateKey: string | undefined
    for (const f of files) {
      const p = expandPath(f, ctx)
      const s = p && (await d.readText(p, MAX_KEY))
      if (s && d.isPrivateKey(s)) {
        privateKey = s
        break
      }
    }
    out.push({
      alias: h.alias,
      host: h.hostName,
      port,
      username,
      auth: !privateKey ? 'password' : d.needsPassphrase(privateKey) ? 'key-locked' : 'key',
      exists: d.existing.some(
        (c) => c.host.toLowerCase() === h.hostName.toLowerCase() && c.port === port && c.username === username
      ),
      privateKey
    })
  }
  return { hosts: out, skipped }
}
