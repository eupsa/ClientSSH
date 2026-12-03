import { useCallback, useMemo, useRef, useState } from 'react'
import { ArrowDownToLine, ArrowUpFromLine, CircleAlert, CircleCheck } from 'lucide-react'
import { Group, Panel, Separator } from 'react-resizable-panels'
import { cn } from 'cn'
import type { Direction, Entry } from '../../../shared/files'
import { call } from '@/store'
import { formatBytes, useTransfers } from '@/transfers'
import { ConfirmDialog } from './confirm-dialog'
import { FilePane, type DragPayload, type PaneApi, type Side } from './file-pane'

const localSep = window.api.platform === 'win32' ? '\\' : '/'

const localApi: PaneApi = {
  side: 'local',
  sep: localSep,
  home: () => window.api.local.home(),
  list: (p) => window.api.local.list(p),
  mkdir: (d, n) => window.api.local.mkdir(d, n),
  rename: (d, f, t) => window.api.local.rename(d, f, t),
  remove: (d, n) => window.api.local.trash(d, n)
}

function remoteApi(sessionId: string): PaneApi {
  return {
    side: 'remote',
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

interface Pending {
  direction: Direction
  fromDir: string
  toDir: string
  names: string[]
  conflicts: string[]
}

export function FilesView({ sessionId }: { sessionId: string }): React.JSX.Element {
  const remote = useMemo(() => remoteApi(sessionId), [sessionId])
  const panes = useRef<Record<Side, PaneState | null>>({ local: null, remote: null })
  const [focused, setFocused] = useState<Side>('local')
  const [pending, setPending] = useState<Pending | null>(null)

  const onLocalState = useCallback((s: PaneState) => void (panes.current.local = s), [])
  const onRemoteState = useCallback((s: PaneState) => void (panes.current.remote = s), [])

  async function enqueue(p: Omit<Pending, 'conflicts'>): Promise<void> {
    await call(window.api.transfer.enqueue(sessionId, p.direction, p.fromDir, p.toDir, p.names))
  }

  // Confere conflitos contra a listagem do painel de destino quando o destino é a pasta aberta nele.
  // shortcut: soltar sobre uma subpasta não checa conflito (sobrescreve); listar o destino antes se incomodar.
  function request(direction: Direction, fromDir: string, names: string[], toDir?: string): void {
    const dest = panes.current[direction === 'download' ? 'local' : 'remote']
    const to = toDir ?? dest?.path
    if (!to) return
    const existing = to === dest?.path ? new Set(dest.entries.map((e) => e.name)) : new Set<string>()
    const conflicts = names.filter((n) => existing.has(n))
    const p = { direction, fromDir, toDir: to, names }
    if (conflicts.length) setPending({ ...p, conflicts })
    else void enqueue(p)
  }

  function onDrop(side: Side, p: DragPayload | { external: string[] }, toDir: string): void {
    if ('external' in p) {
      // arquivos do Finder/Explorer: agrupa por pasta de origem
      const groups = new Map<string, string[]>()
      for (const full of p.external) {
        const i = full.lastIndexOf(localSep)
        const dir = i <= 0 ? localSep : full.slice(0, i) || localSep
        groups.set(dir, [...(groups.get(dir) ?? []), full.slice(i + 1)])
      }
      for (const [dir, names] of groups) request('upload', dir, names, toDir)
      return
    }
    request(side === 'local' ? 'download' : 'upload', p.dir, p.names, toDir)
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <Group orientation="horizontal" className="min-h-0 flex-1">
        <Panel defaultSize="50" minSize={240}>
          <FilePane
            api={localApi}
            title="Computador"
            active={focused === 'local'}
            onFocus={() => setFocused('local')}
            onState={onLocalState}
            onSend={(names, dir) => request('upload', dir, names)}
            onDrop={(p, to) => onDrop('local', p, to)}
          />
        </Panel>
        <Separator className="w-px bg-border/60 transition-colors hover:bg-ring data-[separator=active]:bg-ring" />
        <Panel defaultSize="50" minSize={240}>
          <FilePane
            key={sessionId}
            api={remote}
            title="Servidor"
            active={focused === 'remote'}
            onFocus={() => setFocused('remote')}
            onState={onRemoteState}
            onSend={(names, dir) => request('download', dir, names)}
            onDrop={(p, to) => onDrop('remote', p, to)}
          />
        </Panel>
      </Group>

      <TransferPanel sessionId={sessionId} />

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

function TransferPanel({ sessionId }: { sessionId: string }): React.JSX.Element | null {
  const all = useTransfers((s) => s.items)
  const clear = useTransfers((s) => s.clear)
  const items = Object.values(all)
    .filter((t) => t.sessionId === sessionId)
    .reverse()
  if (!items.length) return null
  const active = items.filter((t) => t.status === 'running' || t.status === 'queued').length

  return (
    <section aria-label="Transferências" className="flex max-h-44 shrink-0 flex-col border-t border-border/60">
      <header className="flex h-8 shrink-0 items-center justify-between px-3 text-xs text-muted-foreground">
        <span>{active ? `${active} em andamento` : 'Transferências'}</span>
        <button className="hover:text-foreground" onClick={() => void clear()}>
          Limpar concluídas
        </button>
      </header>
      <ul className="min-h-0 overflow-y-auto pb-1">
        {items.map((t) => {
          const pct = t.total ? Math.min(100, (t.transferred / t.total) * 100) : t.status === 'done' ? 100 : 0
          const Icon =
            t.status === 'done' ? CircleCheck : t.status === 'error' ? CircleAlert : t.direction === 'download' ? ArrowDownToLine : ArrowUpFromLine
          return (
            <li key={t.id} className="flex items-center gap-3 px-3 py-1 text-xs">
              <Icon
                className={cn(
                  'size-3.5 shrink-0',
                  t.status === 'done' ? 'text-emerald-400' : t.status === 'error' ? 'text-destructive' : 'text-muted-foreground'
                )}
                strokeWidth={1.75}
              />
              <span className="w-48 shrink-0 truncate" title={t.from}>
                {t.name}
              </span>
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
