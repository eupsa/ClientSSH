import { useCallback, useEffect, useRef, useState } from 'react'
import { Terminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import { SearchAddon } from '@xterm/addon-search'
import { WebLinksAddon } from '@xterm/addon-web-links'
import { WebglAddon } from '@xterm/addon-webgl'
import '@xterm/xterm/css/xterm.css'
import { ArrowDown, ArrowUp, RotateCw, ShieldCheck, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Typing } from '@/components/ui/brand'
import { errorMessage } from '@/errors'
import { registerInserter, registerWriter, useSessions, type Tab } from '@/sessions'
import { TerminalAutocomplete } from '@/terminal-autocomplete'
import { TERMINAL_FONTS, TERMINAL_THEMES } from '@/terminal-theme'
import { useApp } from '@/store'
import { Tip } from '@/components/ui/tooltip'

const isMac = window.api.platform === 'darwin'

export function TerminalView({ tab, visible }: { tab: Tab; visible: boolean }): React.JSX.Element {
  const host = useRef<HTMLDivElement>(null)
  const term = useRef<Terminal | null>(null)
  const fit = useRef<FitAddon | null>(null)
  const search = useRef<SearchAddon | null>(null)
  const session = useRef<string | undefined>(undefined)
  const auto = useRef<TerminalAutocomplete | null>(null)
  const patch = useSessions((s) => s.patch)
  const [searching, setSearching] = useState(false)
  const [query, setQuery] = useState('')
  const prefs = useApp((s) => s.prefs.terminal)
  const theme = TERMINAL_THEMES[prefs.theme].theme

  const connect = useCallback(async () => {
    const t = term.current
    if (!t) return
    patch(tab.key, { status: 'connecting', message: undefined, sessionId: undefined })
    const r = await window.api.ssh.open(tab.connId, t.cols, t.rows)
    if (!r.ok) return patch(tab.key, { status: 'error', message: errorMessage(r.error) })
    session.current = r.value
    registerWriter(r.value, (d) => t.write(d))
    patch(tab.key, { sessionId: r.value })
  }, [tab.key, tab.connId, patch])

  // Sessão pronta: o autocomplete carrega histórico e comandos do servidor.
  useEffect(() => {
    if (tab.status === 'ready' && tab.sessionId) void auto.current?.ready(tab.sessionId)
  }, [tab.status, tab.sessionId])

  // Reconectar pedido pela visão Arquivos.
  useEffect(() => {
    if (tab.reconnectReq) void connect()
  }, [tab.reconnectReq, connect])

  // Cria o xterm uma vez por aba.
  useEffect(() => {
    let disposed = false
    const p = useApp.getState().prefs.terminal
    const font = TERMINAL_FONTS[p.font].stack
    const t = new Terminal({
      fontFamily: font,
      fontSize: p.fontSize,
      lineHeight: p.lineHeight,
      cursorStyle: p.cursorStyle,
      cursorBlink: p.cursorBlink,
      scrollback: 10_000,
      theme: TERMINAL_THEMES[p.theme].theme,
      macOptionIsMeta: true,
      allowProposedApi: true
    })
    const f = new FitAddon()
    const s = new SearchAddon()
    t.loadAddon(f)
    t.loadAddon(s)
    t.loadAddon(new WebLinksAddon((_e, uri) => window.api.openExternal(uri)))
    term.current = t
    fit.current = f
    search.current = s

    const write = (d: string): void => void (session.current && window.api.ssh.write(session.current, d))
    const ac = (auto.current = new TerminalAutocomplete(t, tab.connId, () => session.current, write))
    const offInsert = registerInserter(tab.key, (text) => {
      ac.type(text)
      t.focus()
    })
    t.onData((d) => {
      ac.input(d)
      write(d)
    })
    t.onResize(({ cols, rows }) => session.current && window.api.ssh.resize(session.current, cols, rows))

    // t.paste normaliza \r\n e só usa bracketed paste se o servidor ligou (sem lixo tipo ^[[200~).
    const paste = (): void => void navigator.clipboard.readText().then((txt) => txt && t.paste(txt))

    // Clique direito (estilo PuTTY/Windows Terminal): com seleção copia, sem seleção cola.
    host.current?.addEventListener('contextmenu', (e) => {
      e.preventDefault()
      if (t.hasSelection()) {
        void navigator.clipboard.writeText(t.getSelection())
        t.clearSelection()
      } else paste()
      t.focus()
    })

    // Copiar/colar no Win/Linux: Ctrl+Shift+C/V e Ctrl+V (Ctrl+C fica p/ o SIGINT). Busca: Cmd/Ctrl+F.
    t.attachCustomKeyEventHandler((e) => {
      if (e.type !== 'keydown') return true
      // → / End / Ctrl+→ aceitam o texto fantasma (I.autocomplete); sem sugestão, vão ao servidor normalmente
      if (ac.key(e)) {
        e.preventDefault()
        return false
      }
      const mod = isMac ? e.metaKey : e.ctrlKey
      if (mod && e.key.toLowerCase() === 'f') {
        setSearching(true)
        return false
      }
      if (!isMac && e.ctrlKey && e.shiftKey && e.code === 'KeyC') {
        void navigator.clipboard.writeText(t.getSelection())
        return false
      }
      // Ctrl+V cola se a opção estiver ligada (padrão); Ctrl+Shift+V cola sempre
      if (!isMac && e.ctrlKey && !e.altKey && e.code === 'KeyV' && (e.shiftKey || useApp.getState().prefs.terminal.ctrlVPaste)) {
        // preventDefault: sem ele o evento nativo de colar do textarea do xterm cola de novo
        e.preventDefault()
        paste()
        return false
      }
      return true
    })

    // Fonte precisa estar carregada antes de medir células, senão o grid sai torto.
    void document.fonts.load(`${p.fontSize}px ${font}`).then(() => {
      if (disposed || !host.current) return
      t.open(host.current)
      try {
        const gl = new WebglAddon()
        gl.onContextLoss(() => gl.dispose())
        t.loadAddon(gl)
      } catch {
        // sem WebGL: xterm usa o renderer DOM
      }
      f.fit()
      t.focus()
      void connect()
    })

    const ro = new ResizeObserver(() => {
      if (host.current?.offsetParent) f.fit()
    })
    if (host.current) ro.observe(host.current)

    return () => {
      disposed = true
      ro.disconnect()
      offInsert()
      ac.dispose()
      t.dispose()
    }
    // connect muda só se a aba mudar; o xterm é por aba
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Preferências mudaram (tela de configurações): aplica ao vivo.
  useEffect(() => {
    const t = term.current
    if (!t) return
    const font = TERMINAL_FONTS[prefs.font].stack
    t.options.theme = theme
    t.options.cursorStyle = prefs.cursorStyle
    t.options.cursorBlink = prefs.cursorBlink
    void document.fonts.load(`${prefs.fontSize}px ${font}`).then(() => {
      t.options.fontFamily = font
      t.options.fontSize = prefs.fontSize
      t.options.lineHeight = prefs.lineHeight
      if (host.current?.offsetParent) fit.current?.fit()
    })
  }, [prefs, theme])

  useEffect(() => {
    if (!visible) return
    requestAnimationFrame(() => {
      fit.current?.fit()
      if (!searching) term.current?.focus()
    })
  }, [visible, searching])

  function find(next: boolean): void {
    const opts = { caseSensitive: false, decorations: { matchOverviewRuler: '#facc15', activeMatchColorOverviewRuler: '#fafafa' } }
    if (next) search.current?.findNext(query, opts)
    else search.current?.findPrevious(query, opts)
  }

  const dead = tab.status === 'closed' || tab.status === 'error'

  return (
    <div className="relative flex-1" style={{ background: theme.background }} hidden={!visible}>
      <div ref={host} className="absolute inset-0 px-3 py-2" />

      {searching && (
        <div className="absolute top-2 right-3 z-10 flex items-center gap-1 rounded-md border border-border bg-popover p-1 shadow-lg">
          <Input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') find(!e.shiftKey)
              if (e.key === 'Escape') {
                setSearching(false)
                search.current?.clearDecorations()
              }
            }}
            placeholder="Buscar no terminal"
            className="h-7 w-52 text-xs"
          />
          <Bare label="Anterior" onClick={() => find(false)}><ArrowUp /></Bare>
          <Bare label="Próximo" onClick={() => find(true)}><ArrowDown /></Bare>
          <Bare label="Fechar busca" onClick={() => { setSearching(false); search.current?.clearDecorations() }}><X /></Bare>
        </div>
      )}

      {(tab.status === 'connecting' || tab.status === 'verifying') && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          {tab.status === 'verifying' ? (
            <span className="flex items-center gap-2 text-sm text-muted-foreground">
              <ShieldCheck className="size-4" strokeWidth={1.75} />
              Verificando chave do servidor…
            </span>
          ) : (
            <Typing text={`conectando a ${tab.title}…`} className="text-sm text-muted-foreground" />
          )}
        </div>
      )}

      {dead && (
        <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-3 border-t border-border/60 bg-background/90 px-4 py-2.5 backdrop-blur">
          <span className={tab.status === 'error' ? 'text-sm text-destructive' : 'text-sm text-muted-foreground'}>
            {tab.message ?? 'Conexão encerrada.'}
          </span>
          <Button size="sm" variant="outline" onClick={() => void connect()}>
            <RotateCw strokeWidth={1.75} />
            Reconectar
          </Button>
        </div>
      )}
    </div>
  )
}

function Bare({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }): React.JSX.Element {
  return (
    <Tip label={label}>
      <button
        type="button"
        aria-label={label}
        onClick={onClick}
        className="flex size-7 items-center justify-center text-muted-foreground transition-colors hover:text-foreground [&_svg]:size-3.5 [&_svg]:stroke-[1.75]"
      >
        {children}
      </button>
    </Tip>
  )
}
