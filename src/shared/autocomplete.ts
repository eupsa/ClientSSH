// Autocomplete do terminal (SPEC I.autocomplete). Regras puras, sem DOM nem Electron: usadas no main e no renderer.

export const HISTORY_MAX = 1000
export const LINE_MAX = 2000
export const COMMANDS_MAX = 5000

export interface Snippet {
  id: string
  name: string
  command: string
  connIds?: string[] // ausente = todos os servidores
}

// Linhas com cara de segredo não entram no histórico (V22).
const SECRET = [
  /^\s/, // começa com espaço: convenção do bash p/ "não guardar" (HISTCONTROL=ignorespace)
  /\b(mysql|mysqldump|mysqladmin|mariadb)\b.*\s-p\S/, // mysql -pSENHA
  /\bsshpass\b/,
  /--?(password|passwd|pass|pwd|token|secret|api-?key|auth)(=|\s)/i,
  /\b(password|passwd|pwd|token|secret|api_?key|access_?key|private_?key)\s*[=:]/i,
  /\bauthorization\s*:/i,
  /\b(ghp|gho|ghu|ghs|github_pat|glpat|xox[abpr]|sk|pk|rk)[-_][A-Za-z0-9_-]{8,}/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /:\/\/[^\s/:@]+:[^\s/@]+@/ // URL com usuário:senha
]

export function looksSecret(line: string): boolean {
  return SECRET.some((r) => r.test(line))
}

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f]/

// Linha válida p/ histórico/snippet: não vazia, sem caractere de controle, tamanho limitado.
export function cleanLine(v: unknown): string | null {
  if (typeof v !== 'string' || v.length > LINE_MAX || CONTROL.test(v)) return null
  return v.trim() ? v : null
}

// Mais recente na frente, sem repetidas, no máximo HISTORY_MAX.
export function addHistory(list: readonly string[], line: string): string[] {
  const l = line.trim()
  return [l, ...list.filter((x) => x !== l)].slice(0, HISTORY_MAX)
}

// Acompanha a linha que o usuário está digitando, a partir do que o terminal manda ao servidor.
// Quando o shell mexe na linha sozinho (setas, Tab, Ctrl+R...), a cópia daqui deixa de valer: fica pausada até o Enter.
export class LineTracker {
  line = ''
  paused = false

  reset(): void {
    this.line = ''
    this.paused = false
  }

  // Devolve as linhas confirmadas com Enter (as pausadas não contam: o app não sabe o que foi executado).
  feed(data: string): string[] {
    const done: string[] = []
    const s = data.replace(/\x1b\[20[01]~/g, '') // marcas de colagem protegida: o conteúdo conta como digitado
    for (let i = 0; i < s.length; i++) {
      const ch = s[i]
      if (ch === '\r' || ch === '\n') {
        if (!this.paused && this.line) done.push(this.line)
        this.reset()
        if (ch === '\r' && s[i + 1] === '\n') i++
      } else if (ch === '\x7f' || ch === '\b') {
        this.line = this.line.slice(0, -1)
      } else if (ch === '\x03' || ch === '\x15') {
        this.reset() // Ctrl+C / Ctrl+U: linha nova
      } else if (ch === '\x17') {
        this.line = this.line.replace(/\S+\s*$/, '') // Ctrl+W apaga a palavra
      } else if (ch === '\x1b') {
        this.paused = true
        // pula a sequência de escape inteira (CSI "ESC [ ... final", SS3 "ESC O x", Alt+tecla "ESC x")
        if (s[i + 1] === '[') {
          i += 2
          while (i < s.length && !/[@-~]/.test(s[i])) i++
        } else i++
      } else if (ch === '\x0c') {
        // Ctrl+L limpa a tela, a linha continua
      } else if (ch < ' ') {
        this.paused = true // Tab, Ctrl+R, Ctrl+A...: o shell decide o que vira a linha
      } else if (!this.paused) {
        this.line += ch
      }
    }
    return done
  }
}

export interface Sources {
  snippets: readonly string[]
  history: readonly string[]
  commands: readonly string[] // nomes de programas do servidor, curtos primeiro
}

// Resto da melhor sugestão p/ o que já foi digitado ('' = nada). Ordem: snippets → histórico → comandos.
export function suggest(prefix: string, s: Sources): string {
  if (!prefix.trim()) return ''
  for (const list of [s.snippets, s.history]) {
    const hit = list.find((x) => x.length > prefix.length && x.startsWith(prefix))
    if (hit) return hit.slice(prefix.length)
  }
  // nome do programa: só na 1ª palavra e com 2+ letras (1 letra casa com tudo)
  if (prefix.length >= 2 && !/\s/.test(prefix)) {
    const hit = s.commands.find((x) => x.length > prefix.length && x.startsWith(prefix))
    if (hit) return hit.slice(prefix.length)
  }
  return ''
}

// Ctrl+→: só até o fim da próxima palavra (ou próxima barra, em caminho).
export function nextWord(suffix: string): string {
  return suffix.match(/^\s*[^\s/]*\/?/)?.[0] || suffix
}

// Último pedaço da linha, se for caminho absoluto ou de ~ (relativos ⊥: o app não sabe o cwd do shell).
export function pathQuery(prefix: string): { dir: string; partial: string } | null {
  const token = prefix.match(/(?:^|\s)(\S*)$/)?.[1] ?? ''
  if (!/^(\/|~\/)/.test(token) || /["'\\$`*?]/.test(token)) return null
  const cut = token.lastIndexOf('/') + 1
  return { dir: token.slice(0, cut), partial: token.slice(cut) }
}

// Comandos do próprio shell (não estão no $PATH).
const BUILTINS = ['cd', 'export', 'source', 'alias', 'unalias', 'history', 'exit', 'echo', 'printf', 'pwd', 'unset', 'type', 'jobs', 'fg', 'bg', 'ulimit', 'umask']

// Saída de "ls" de cada pasta do $PATH → nomes de programa válidos, sem repetidos, curtos primeiro.
export function parseCommands(out: string): string[] {
  const names = new Set<string>(BUILTINS)
  for (const l of out.split(/\r?\n/)) {
    const n = l.trim()
    if (/^[A-Za-z0-9_][A-Za-z0-9._+-]*$/.test(n) && n.length <= 64) names.add(n)
  }
  return [...names].sort((a, b) => a.length - b.length || a.localeCompare(b)).slice(0, COMMANDS_MAX)
}

// Comando fixo (V10): lista o que há em cada pasta do $PATH. POSIX, sem depender de bash.
export const COMMANDS_CMD = `sh -c 'IFS=:; for d in $PATH; do ls -1 "$d" 2>/dev/null; done'`

// Snippet vindo do renderer: valida e normaliza (V10). Lança 'invalid-input'.
export function cleanSnippet(raw: unknown, connIds: readonly string[]): Omit<Snippet, 'id'> & { id?: string } {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Snippet>
  const name = typeof r.name === 'string' ? r.name.trim() : ''
  const command = cleanLine(r.command)
  if (!name || name.length > 100 || CONTROL.test(name) || !command) throw new Error('invalid-input')
  if (r.id !== undefined && (typeof r.id !== 'string' || r.id.length > 64)) throw new Error('invalid-input')
  let ids: string[] | undefined
  if (r.connIds !== undefined) {
    if (!Array.isArray(r.connIds)) throw new Error('invalid-input')
    ids = r.connIds.filter((x): x is string => typeof x === 'string' && connIds.includes(x))
    if (!ids.length) throw new Error('invalid-input')
  }
  return { id: r.id, name, command, ...(ids ? { connIds: ids } : {}) }
}
