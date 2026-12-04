import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowDownToLine,
  ArrowDownUp,
  ArrowRightLeft,
  ArrowUpFromLine,
  CircleAlert,
  CircleCheck,
  Download,
  FolderDown,
  FolderUp,
  Info,
  Laptop,
  ListX,
  Loader2,
  Server
} from 'lucide-react'
import { Group, Panel, Separator } from 'react-resizable-panels'
import { cn } from 'cn'
import { toast } from 'sonner'
import type { Direction, Entry, Protocol } from '../../../shared/files'
import { call, useApp } from '@/store'
import { useSessions } from '@/sessions'
import { formatBytes, useTransfers } from '@/transfers'
import { ConfirmDialog } from './confirm-dialog'
import { DRAG_MIME, FilePane, type DragPayload, type PaneApi, type Side } from './file-pane'
import { Input } from './ui/input'
import { Button } from './ui/button'
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectSeparator, SelectTrigger, SelectValue } from './ui/select'
import { Tip } from './ui/tooltip'

const localSep = window.api.platform === 'win32' ? '\\' : '/'

const localApi: PaneApi = {
  kind: 'local',
  id: 'local',
  sep: localSep,
  home: () => window.api.local.home(),
  list: (p) => window.api.local.list(p),
  mkdir: (d, n) => window.api.local.mkdir(d, n),
  rename: (d, f, t) => window.api.local.rename(d, f, t),
  remove: (d, n) => window.api.local.trash(d, n)
}

function remoteApi(sessionId: string): PaneApi {
  return {
    kind: 'remote',
    id: sessionId,
    sep: '/',
    home: () => window.api.sftp.home(sessionId),
    list: (p) => window.api.sftp.list(sessionId, p),
    mkdir: (d, n) => window.api.sftp.mkdir(sessionId, d, n),
    rename: (d, f, t) => window.api.sftp.rename(sessionId, d, f, t),
    remove: (d, n) => window.api.sftp.rm(sessionId, d, n),
    chmod: (d, n, m) => window.api.sftp.chmod(sessionId, d, n, m)
  }
}

interface PaneState {
  path: string
  entries: Entry[]
}

// O que um painel mostra: este computador ou um servidor aberto (sessão SSH).
type Endpoint = { kind: 'local' } | { kind: 'remote'; sessionId: string; title: string }

interface Job {
  direction: Direction
  sessionId: string // origem em download/copy, destino em upload
  toSessionId?: string // destino em copy
  protocol: Protocol
  fromDir: string
  toDir: string
  names: string[]
}

// De onde p/ onde: computador ↔ servidor ou servidor → servidor.
function jobKind(a: Endpoint, b: Endpoint): Pick<Job, 'direction' | 'sessionId' | 'toSessionId'> | null {
  if (a.kind === 'local' && b.kind === 'remote') return { direction: 'upload', sessionId: b.sessionId }
  if (a.kind === 'remote' && b.kind === 'local') return { direction: 'download', sessionId: a.sessionId }
  if (a.kind === 'remote' && b.kind === 'remote') return { direction: 'copy', sessionId: a.sessionId, toSessionId: b.sessionId }
  return null
}

const other = (s: Side): Side => (s === 'left' ? 'right' : 'left')
const endpointName = (e: Endpoint): string => (e.kind === 'local' ? 'Este computador' : e.title)

export function FilesView({ sessionId, title }: { sessionId: string; title: string }): React.JSX.Element {
  const remote = useMemo(() => remoteApi(sessionId), [sessionId])
  const panes = useRef<Record<Side, PaneState | null>>({ left: null, right: null })
  const [focused, setFocused] = useState<Side>('left')
  const [pending, setPending] = useState<(Job & { conflicts: string[] }) | null>(null)
  // Servidor sem SFTP → modo SCP: sem navegação remota, só envio/recebimento por caminho.
  const [protocol, setProtocol] = useState<Protocol | null>(null)
  const [scpDir, setScpDir] = useState('')
  // Painel esquerdo: este computador (padrão) ou outro servidor aberto, p/ copiar de um servidor p/ outro.
  const [left, setLeft] = useState<Endpoint>({ kind: 'local' })
  const leftApi = useMemo(() => (left.kind === 'local' ? localApi : remoteApi(left.sessionId)), [left])
  const right: Endpoint = useMemo(() => ({ kind: 'remote', sessionId, title }), [sessionId, title])

  useEffect(() => {
    let live = true
    void (async () => {
      const r = await window.api.sftp.home(sessionId)
      if (!live) return
      if (r.ok || r.error === 'session-closed') return setProtocol('sftp')
      const h = await window.api.scp.home(sessionId)
      if (!live) return
      setScpDir(h.ok ? h.value : '/')
      setProtocol('scp')
    })()
    return () => void (live = false)
  }, [sessionId])

  // Servidor do painel esquerdo caiu ou a aba fechou: volta p/ este computador.
  const leftAlive = useSessions((s) => left.kind === 'local' || s.tabs.some((t) => t.sessionId === left.sessionId && t.status === 'ready'))
  useEffect(() => {
    if (leftAlive) return
    setLeft({ kind: 'local' })
    toast.info('A conexão do painel esquerdo foi encerrada. Voltando para o computador.')
  }, [leftAlive])

  const onLeftState = useCallback((s: PaneState) => void (panes.current.left = s), [])
  const onRightState = useCallback((s: PaneState) => void (panes.current.right = s), [])
  const endpoint = (s: Side): Endpoint => (s === 'left' ? left : right)

  async function enqueue(j: Job): Promise<void> {
    await call(window.api.transfer.enqueue(j.sessionId, j.direction, j.fromDir, j.toDir, j.names, j.protocol, j.toSessionId))
  }

  // Manda `names` do painel `from` p/ o outro. Confere conflitos contra a listagem do destino quando o destino é a
  // pasta aberta nele. shortcut: soltar sobre uma subpasta não checa conflito (sobrescreve); listar o destino antes se incomodar.
  function request(from: Side, fromDir: string, names: string[], toDir?: string): void {
    const to = other(from)
    const kind = jobKind(endpoint(from), endpoint(to))
    if (!kind) return
    // o SCP só vale p/ a sessão desta aba (painel direito sem SFTP)
    const scp = protocol === 'scp' && kind.direction !== 'copy' && (kind.sessionId === sessionId)
    if (protocol === 'scp' && kind.direction === 'copy') {
      toast.info('Copiar entre servidores precisa de SFTP nos dois. Este servidor só oferece SCP.')
      return
    }
    if (scp && kind.direction === 'upload') {
      // SCP não lista o destino: sem checagem de conflito, sobrescreve (avisado na UI)
      if (scpDir.startsWith('/')) void enqueue({ ...kind, protocol: 'scp', fromDir, toDir: scpDir, names })
      return
    }
    const dest = panes.current[to]
    const target = toDir ?? dest?.path
    if (!target) return
    const existing = target === dest?.path ? new Set(dest.entries.map((e) => e.name)) : new Set<string>()
    const conflicts = names.filter((n) => existing.has(n))
    const job: Job = { ...kind, protocol: scp ? 'scp' : 'sftp', fromDir, toDir: target, names }
    if (conflicts.length) setPending({ ...job, conflicts })
    else void enqueue(job)
  }

  function onDrop(side: Side, p: DragPayload | { external: string[] }, toDir: string): void {
    if ('external' in p) {
      // arquivos do Finder/Explorer: só p/ painel de servidor; agrupa por pasta de origem
      const dst = endpoint(side)
      if (dst.kind !== 'remote') return
      const groups = new Map<string, string[]>()
      for (const full of p.external) {
        const i = full.lastIndexOf(localSep)
        const dir = i <= 0 ? localSep : full.slice(0, i) || localSep
        groups.set(dir, [...(groups.get(dir) ?? []), full.slice(i + 1)])
      }
      const scp = protocol === 'scp' && dst.sessionId === sessionId
      for (const [dir, names] of groups) void enqueue({ direction: 'upload', sessionId: dst.sessionId, protocol: scp ? 'scp' : 'sftp', fromDir: dir, toDir, names })
      return
    }
    request(other(side), p.dir, p.names, toDir)
  }

  const sendTo = (s: Side): string => {
    const dst = endpoint(other(s))
    return dst.kind === 'local' ? 'Baixar para o computador' : `Enviar para ${dst.title}`
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <Group orientation="horizontal" className="min-h-0 flex-1">
        <Panel defaultSize="50" minSize={240}>
          <FilePane
            key={leftApi.id}
            api={leftApi}
            title={left.kind === 'local' ? 'Computador' : left.title}
            header={<LeftPicker value={left} exclude={sessionId} onChange={setLeft} />}
            sendLabel={sendTo('left')}
            sendRight
            active={focused === 'left'}
            onFocus={() => setFocused('left')}
            onState={onLeftState}
            onSend={(names, dir) => request('left', dir, names)}
            onDrop={(p, to) => onDrop('left', p, to)}
          />
        </Panel>
        <Separator className="w-px bg-border/60 transition-colors hover:bg-ring data-[separator=active]:bg-ring" />
        <Panel defaultSize="50" minSize={240}>
          {protocol === 'sftp' ? (
            <FilePane
              key={sessionId}
              api={remote}
              title={title}
              sendLabel={sendTo('right')}
              sendRight={false}
              active={focused === 'right'}
              onFocus={() => setFocused('right')}
              onState={onRightState}
              onSend={(names, dir) => request('right', dir, names)}
              onDrop={(p, to) => onDrop('right', p, to)}
            />
          ) : protocol === 'scp' ? (
            <ScpPane
              dir={scpDir}
              self={sessionId}
              target={endpointName(left)}
              onDir={setScpDir}
              onDownload={(path) => {
                const i = path.lastIndexOf('/')
                request('right', path.slice(0, i) || '/', [path.slice(i + 1)])
              }}
              onDrop={(p) => onDrop('right', p, scpDir)}
            />
          ) : (
            <div className="flex h-full items-center justify-center text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
            </div>
          )}
        </Panel>
      </Group>

      <TransferPanel sessions={left.kind === 'remote' ? [sessionId, left.sessionId] : [sessionId]} />

      <ConfirmDialog
        open={!!pending}
        onOpenChange={(o) => !o && setPending(null)}
        title="Substituir arquivos?"
        description={`${pending?.conflicts.slice(0, 3).join(', ')}${(pending?.conflicts.length ?? 0) > 3 ? '…' : ''} já existe${(pending?.conflicts.length ?? 0) > 1 ? 'm' : ''} no destino e será substituído.`}
        action="Substituir"
        onConfirm={() => {
          if (pending) void enqueue(pending)
          setPending(null)
        }}
      />
    </div>
  )
}

// Seletor do painel esquerdo: este computador, servidores já abertos em outras abas ou conexões salvas
// (essas abrem numa aba em segundo plano e entram aqui quando conectam).
function LeftPicker({ value, exclude, onChange }: { value: Endpoint; exclude: string; onChange: (e: Endpoint) => void }): React.JSX.Element {
  const tabs = useSessions((s) => s.tabs)
  const open = useSessions((s) => s.open)
  const connections = useApp((s) => s.connections)
  const [waiting, setWaiting] = useState<{ key: string; name: string } | null>(null)

  const live = tabs.filter((t) => t.status === 'ready' && t.sessionId && t.sessionId !== exclude)
  const liveConn = new Set(live.map((t) => t.connId))
  // o servidor desta aba já está no painel da direita
  const self = tabs.find((t) => t.sessionId === exclude)?.connId
  const saved = connections.filter((c) => !liveConn.has(c.id) && c.id !== self)

  // Conexão salva aberta daqui: espera a aba conectar (ou falhar).
  const waitingTab = useSessions((s) => (waiting ? s.tabs.find((t) => t.key === waiting.key) : undefined))
  useEffect(() => {
    if (!waiting) return
    if (!waitingTab) return setWaiting(null) // aba fechada antes de conectar
    if (waitingTab.status === 'ready' && waitingTab.sessionId) {
      onChange({ kind: 'remote', sessionId: waitingTab.sessionId, title: waitingTab.title })
      setWaiting(null)
    } else if (waitingTab.status === 'error' || waitingTab.status === 'closed') {
      toast.error(`Não foi possível conectar em ${waiting.name}.`)
      setWaiting(null)
    }
  }, [waiting, waitingTab, onChange])

  function pick(v: string): void {
    if (v === 'local') return onChange({ kind: 'local' })
    if (v.startsWith('s:')) {
      const t = live.find((x) => x.sessionId === v.slice(2))
      if (t?.sessionId) onChange({ kind: 'remote', sessionId: t.sessionId, title: t.title })
      return
    }
    const c = connections.find((x) => x.id === v.slice(2))
    if (!c) return
    setWaiting({ key: open(c, { background: true }), name: c.name })
  }

  const current = value.kind === 'local' ? 'local' : `s:${value.sessionId}`
  return (
    <Select value={current} onValueChange={pick}>
      <Tip label="Trocar o que aparece neste painel">
        <SelectTrigger size="sm" aria-label="Painel da esquerda" className="mr-1 h-7 max-w-48 gap-1.5 border-none bg-transparent px-1.5 text-[11px] font-medium tracking-wide uppercase shadow-none dark:bg-transparent">
          {waiting ? (
            <span className="flex items-center gap-1.5 truncate">
              <Loader2 className="size-3.5 animate-spin" />
              Conectando {waiting.name}…
            </span>
          ) : (
            <SelectValue />
          )}
        </SelectTrigger>
      </Tip>
      <SelectContent>
        <SelectItem value="local">
          <Laptop className="size-3.5" strokeWidth={1.75} />
          Este computador
        </SelectItem>
        {/* o servidor atual do painel esquerdo continua na lista mesmo se a aba dele estiver em outra situação */}
        {value.kind === 'remote' && !live.some((t) => t.sessionId === value.sessionId) && (
          <SelectItem value={current}>
            <Server className="size-3.5" strokeWidth={1.75} />
            {value.title}
          </SelectItem>
        )}
        {live.length > 0 && (
          <>
            <SelectSeparator />
            <SelectGroup>
              <SelectLabel>Servidores abertos</SelectLabel>
              {live.map((t) => (
                <SelectItem key={t.key} value={`s:${t.sessionId}`}>
                  <Server className="size-3.5 text-emerald-500" strokeWidth={1.75} />
                  {t.title}
                </SelectItem>
              ))}
            </SelectGroup>
          </>
        )}
        {saved.length > 0 && (
          <>
            <SelectSeparator />
            <SelectGroup>
              <SelectLabel>Conectar e abrir aqui</SelectLabel>
              {saved.map((c) => (
                <SelectItem key={c.id} value={`c:${c.id}`}>
                  <Server className="size-3.5" strokeWidth={1.75} />
                  {c.name}
                </SelectItem>
              ))}
            </SelectGroup>
          </>
        )}
      </SelectContent>
    </Select>
  )
}

// Painel remoto quando o servidor não oferece SFTP.
function ScpPane({
  dir,
  self,
  target,
  onDir,
  onDownload,
  onDrop
}: {
  dir: string
  self: string
  target: string // nome do painel ao lado
  onDir: (d: string) => void
  onDownload: (path: string) => void
  onDrop: (p: DragPayload | { external: string[] }) => void
}): React.JSX.Element {
  const [path, setPath] = useState('')
  const [over, setOver] = useState(false)
  const validPath = path.startsWith('/') && !path.endsWith('/') && path.length > 1

  function drop(e: React.DragEvent): void {
    e.preventDefault()
    setOver(false)
    const raw = e.dataTransfer.getData(DRAG_MIME)
    if (raw) {
      const p = JSON.parse(raw) as DragPayload
      if (p.from !== self) onDrop(p)
      return
    }
    const external = [...e.dataTransfer.files].map((f) => window.api.local.pathForFile(f)).filter(Boolean)
    if (external.length) onDrop({ external })
  }

  return (
    <section
      aria-label="Servidor (SCP)"
      onDragOver={(e) => {
        e.preventDefault()
        e.dataTransfer.dropEffect = 'copy'
        setOver(true)
      }}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setOver(false)}
      onDrop={drop}
      className={cn('flex h-full min-w-0 flex-col', over && 'bg-accent/30 ring-1 ring-ring/60 ring-inset')}
    >
      <header className="flex h-9 shrink-0 items-center gap-2 border-b border-border/60 px-3">
        <Server className="size-3.5 text-muted-foreground" strokeWidth={1.75} />
        <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">Servidor</span>
        <span className="font-mono text-[11px] text-muted-foreground">SCP</span>
      </header>
      <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto p-4 text-sm">
        <p className="flex gap-2 text-muted-foreground">
          <Info className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} />
          Este servidor não oferece SFTP. As transferências usam SCP, sem navegação nas pastas remotas.
        </p>
        <label className="flex flex-col gap-2">
          <span className="flex items-center gap-2 text-xs font-medium">
            <FolderUp className="size-3.5 text-muted-foreground" strokeWidth={1.75} />
            Pasta de destino no servidor
          </span>
          <Input value={dir} onChange={(e) => onDir(e.target.value)} spellCheck={false} className="font-mono text-xs" />
          <span className="text-xs text-muted-foreground">
            Arraste arquivos para cá ou use “Enviar” no painel ao lado. Arquivos com o mesmo nome são
            substituídos.
          </span>
        </label>
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (validPath) onDownload(path)
          }}
        >
          <span className="flex items-center gap-2 text-xs font-medium">
            <FolderDown className="size-3.5 text-muted-foreground" strokeWidth={1.75} />
            Baixar do servidor
          </span>
          <div className="flex gap-2">
            <Input
              value={path}
              onChange={(e) => setPath(e.target.value)}
              placeholder={`${dir.replace(/\/$/, '')}/arquivo.txt`}
              spellCheck={false}
              aria-label="Caminho no servidor"
              className="font-mono text-xs"
            />
            <Button type="submit" variant="secondary" disabled={!validPath}>
              <Download strokeWidth={1.75} />
              Baixar
            </Button>
          </div>
          <span className="text-xs text-muted-foreground">
            Caminho completo de um arquivo ou pasta. Vai para a pasta aberta no painel ao lado ({target}).
          </span>
        </form>
      </div>
    </section>
  )
}

function TransferPanel({ sessions }: { sessions: string[] }): React.JSX.Element | null {
  const all = useTransfers((s) => s.items)
  const clear = useTransfers((s) => s.clear)
  const items = Object.values(all)
    .filter((t) => sessions.includes(t.sessionId) || (!!t.toSessionId && sessions.includes(t.toSessionId)))
    .reverse()
  if (!items.length) return null
  const active = items.filter((t) => t.status === 'running' || t.status === 'queued').length

  return (
    <section aria-label="Transferências" className="flex max-h-44 shrink-0 flex-col border-t border-border/60">
      <header className="flex h-8 shrink-0 items-center justify-between px-3 text-xs text-muted-foreground">
        <span className="flex items-center gap-2">
          {active ? <Loader2 className="size-3.5 animate-spin" /> : <ArrowDownUp className="size-3.5" strokeWidth={1.75} />}
          {active ? `${active} em andamento` : 'Transferências'}
        </span>
        <button className="flex items-center gap-1.5 hover:text-foreground" onClick={() => void clear()}>
          <ListX className="size-3.5" strokeWidth={1.75} />
          Limpar concluídas
        </button>
      </header>
      <ul className="min-h-0 overflow-y-auto pb-1">
        {items.map((t) => {
          const pct = t.total ? Math.min(100, (t.transferred / t.total) * 100) : t.status === 'done' ? 100 : 0
          const Icon =
            t.status === 'done'
              ? CircleCheck
              : t.status === 'error'
                ? CircleAlert
                : t.direction === 'download'
                  ? ArrowDownToLine
                  : t.direction === 'copy'
                    ? ArrowRightLeft
                    : ArrowUpFromLine
          return (
            <li key={t.id} className="flex items-center gap-3 px-3 py-1 text-xs">
              <Icon
                className={cn(
                  'size-3.5 shrink-0',
                  t.status === 'done' ? 'text-emerald-600 dark:text-emerald-400' : t.status === 'error' ? 'text-destructive' : 'text-muted-foreground'
                )}
                strokeWidth={1.75}
              />
              <Tip label={t.from} mono side="top">
                <span className="w-48 shrink-0 truncate">{t.name}</span>
              </Tip>
              <div className="h-1 flex-1 overflow-hidden rounded-full bg-muted">
                <div
                  className={cn('h-full rounded-full transition-[width]', t.status === 'error' ? 'bg-destructive' : 'bg-foreground/80')}
                  style={{ width: `${pct}%` }}
                />
              </div>
              <span className="w-40 shrink-0 truncate text-right font-mono text-[11px] text-muted-foreground">
                {t.status === 'error'
                  ? t.error
                  : t.status === 'queued'
                    ? 'na fila'
                    : `${formatBytes(t.transferred)} / ${formatBytes(t.total)}`}
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
