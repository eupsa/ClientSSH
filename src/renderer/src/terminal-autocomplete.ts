import type { IDecoration, IDisposable, Terminal } from '@xterm/xterm'
import { LineTracker, addHistory, looksSecret, nextWord, pathQuery, suggest } from '../../shared/autocomplete'
import { useApp } from '@/store'
import { snippetsFor, useSnippets } from '@/snippets'
import { IS_MAC } from '@/keys'

const DIR_TTL = 15_000

// Largura de uma letra na fonte monoespaçada do terminal (medida uma vez por fonte).
const widths = new Map<string, number>()
function charWidth(font: string): number {
  let w = widths.get(font)
  if (w === undefined) {
    const ctx = document.createElement('canvas').getContext('2d')
    if (ctx) ctx.font = font
    w = ctx ? ctx.measureText('M'.repeat(50)).width / 50 : 0
    widths.set(font, w)
  }
  return w
}

// Texto fantasma no terminal (SPEC I.autocomplete). Um por aba.
// O app só vê o que é digitado e o que volta na tela: a linha atual vem das teclas e é conferida na tela antes de
// sugerir ou gravar. Senha digitada sem eco (sudo, ssh) não aparece na tela, então nunca entra no histórico.
export class TerminalAutocomplete {
  private tracker = new LineTracker()
  private history: string[] = []
  private commands: string[] = []
  private home = ''
  private dirs = new Map<string, { at: number; names: string[] }>()
  private loading = new Set<string>()
  private ghost = ''
  private deco: IDecoration | undefined
  private decoX = -1
  private frame = 0
  private subs: IDisposable[] = []

  constructor(
    private t: Terminal,
    private connId: string,
    private session: () => string | undefined,
    private write: (data: string) => void
  ) {
    this.subs.push(t.onWriteParsed(() => this.schedule()))
  }

  dispose(): void {
    cancelAnimationFrame(this.frame)
    this.hide()
    for (const s of this.subs) s.dispose()
  }

  private get enabled(): boolean {
    const s = useApp.getState()
    return s.prefs.autocomplete.enabled && s.connections.find((c) => c.id === this.connId)?.autocomplete !== false
  }

  // Sessão pronta (ou reconectada): carrega histórico e comandos do servidor.
  async ready(sessionId: string): Promise<void> {
    this.tracker.reset()
    this.dirs.clear()
    this.home = ''
    this.commands = []
    if (!this.enabled) return
    const p = useApp.getState().prefs.autocomplete
    if (p.history) {
      const r = await window.api.ac.history(this.connId)
      if (r.ok) this.history = r.value
    }
    if (p.serverCommands) {
      const r = await window.api.ac.commands(sessionId)
      if (r.ok && this.session() === sessionId) this.commands = r.value
    }
  }

  // Tudo que o terminal manda ao servidor (teclas e colagens) passa aqui.
  input(data: string): void {
    if (this.t.buffer.active.type === 'alternate') {
      // vim, less, htop...: nada aqui é linha de comando
      this.tracker.reset()
      return this.hide()
    }
    const typed = this.tracker.line
    const confirmed = data === '\r' && !this.tracker.paused && this.onScreen(typed)
    this.tracker.feed(data)
    if (confirmed) this.remember(typed)
    // tecla de controle mexe na linha: some já; letra comum espera o eco p/ redesenhar
    if (data.length !== 1 || data < ' ' || data === '\x7f') this.hide()
  }

  // Teclas que aceitam a sugestão. true = consumida (não vai ao servidor).
  key(e: KeyboardEvent): boolean {
    if (!this.ghost || !this.deco || e.type !== 'keydown' || e.shiftKey || e.metaKey) return false
    const wordMod = IS_MAC ? e.altKey && !e.ctrlKey : e.ctrlKey && !e.altKey
    if (e.key === 'ArrowRight' && wordMod) return this.accept(nextWord(this.ghost))
    if ((e.key === 'ArrowRight' || e.key === 'End') && !e.ctrlKey && !e.altKey) return this.accept(this.ghost)
    return false
  }

  // Texto vindo de fora (snippet): entra como se fosse digitado.
  type(text: string): void {
    this.write(text)
    this.input(text)
  }

  private accept(text: string): boolean {
    this.write(text)
    this.tracker.feed(text)
    this.hide()
    return true
  }

  private remember(line: string): void {
    if (!line.trim() || looksSecret(line) || !this.enabled || !useApp.getState().prefs.autocomplete.history) return
    this.history = addHistory(this.history, line)
    void window.api.ac.add(this.connId, line)
  }

  // Texto da tela antes do cursor (juntando linhas quebradas) termina com `line`, e nada depois do cursor.
  private onScreen(line: string): boolean {
    if (!line) return false
    const b = this.t.buffer.active
    let y = b.baseY + b.cursorY
    const row = b.getLine(y)
    if (!row) return false
    const full = row.translateToString(false)
    if (full.slice(b.cursorX).trim()) return false
    let before = full.slice(0, b.cursorX)
    while (before.length < line.length && b.getLine(y)?.isWrapped) {
      y--
      before = (b.getLine(y)?.translateToString(false) ?? '') + before
    }
    return before.endsWith(line)
  }

  private schedule(): void {
    cancelAnimationFrame(this.frame)
    this.frame = requestAnimationFrame(() => this.update())
  }

  private update(): void {
    const line = this.tracker.line
    if (!this.enabled || this.tracker.paused || !line || this.t.buffer.active.type === 'alternate' || !this.onScreen(line)) {
      return this.hide()
    }
    const snippets = snippetsFor(useSnippets.getState().list, this.connId).map((s) => s.command)
    this.show(suggest(line, { snippets, history: this.history, commands: this.commands }) || this.pathSuggestion(line))
  }

  // Caminho absoluto ou de ~: lista a pasta por SFTP (cache curto) e completa o nome.
  private pathSuggestion(line: string): string {
    const q = pathQuery(line)
    const sid = this.session()
    if (!q || !sid) return ''
    let dir = q.dir
    if (dir.startsWith('~/')) {
      if (!this.home) {
        this.load(sid, 'home')
        return ''
      }
      dir = this.home.replace(/\/$/, '') + dir.slice(1)
    }
    const hit = this.dirs.get(dir)
    if (!hit || Date.now() - hit.at > DIR_TTL) this.load(sid, dir)
    const name = hit?.names.find((n) => n.length > q.partial.length && n.startsWith(q.partial) && (q.partial.startsWith('.') || !n.startsWith('.')))
    return name ? name.slice(q.partial.length) : ''
  }

  private load(sid: string, what: string): void {
    if (this.loading.has(what)) return
    this.loading.add(what)
    const job =
      what === 'home'
        ? window.api.sftp.home(sid).then((r) => void (this.home = r.ok ? r.value : '/'))
        : window.api.sftp.list(sid, what).then((r) => {
            // sem SFTP ou sem permissão: guarda vazio p/ não insistir a cada tecla
            const names = r.ok ? r.value.entries.map((e) => e.name + (e.isDir ? '/' : '')).sort() : []
            this.dirs.set(what, { at: Date.now(), names })
          })
    void job.finally(() => {
      this.loading.delete(what)
      this.schedule()
    })
  }

  private show(suffix: string): void {
    const b = this.t.buffer.active
    const text = suffix.slice(0, this.t.cols - b.cursorX)
    if (!text) return this.hide()
    if (this.deco && this.ghost === suffix && this.deco.marker.line === b.baseY + b.cursorY && this.decoX === b.cursorX) return
    this.hide()
    const marker = this.t.registerMarker(0)
    const deco = marker && this.t.registerDecoration({ marker, x: b.cursorX, width: text.length, layer: 'top' })
    if (!deco) return marker?.dispose()
    deco.onRender((el) => {
      const font = `${this.t.options.fontSize}px ${this.t.options.fontFamily}`
      // a célula do xterm tem largura própria: ajusta o espaço entre letras p/ cada letra cair na sua célula
      const cell = parseFloat(el.style.width) / text.length
      const cw = charWidth(font)
      const spacing = cell && cw ? cell - cw : 0
      el.textContent = text
      Object.assign(el.style, {
        color: this.t.options.theme?.foreground ?? 'currentColor',
        opacity: '0.4',
        font,
        letterSpacing: `${spacing}px`,
        lineHeight: el.style.height,
        whiteSpace: 'pre',
        overflow: 'visible',
        pointerEvents: 'none'
      })
    })
    deco.onDispose(() => marker.dispose())
    this.deco = deco
    this.decoX = b.cursorX
    this.ghost = suffix
  }

  private hide(): void {
    this.deco?.dispose()
    this.deco = undefined
    this.ghost = ''
  }
}
