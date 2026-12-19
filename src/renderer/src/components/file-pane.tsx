import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import {
  ArrowUp,
  ChevronRight,
  File,
  Folder,
  FolderPlus,
  KeyRound,
  Link2,
  Pencil,
  RotateCw,
  Laptop,
  Server,
  Send,
  TextCursorInput,
  Trash2
} from 'lucide-react'
import { cn } from 'cn'
import type { Entry, Listing } from '../../../shared/files'
import type { Result } from '../../../shared/vault'
import { call, ok } from '@/store'
import { formatBytes, useTransfers } from '@/transfers'
import { ConfirmDialog } from './confirm-dialog'
import { PromptDialog, validName, type PromptSpec } from './prompt-dialog'
import { Tip } from '@/components/ui/tooltip'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/brand'
import { IS_MAC } from '@/keys'
import { resolvePathInput } from '@/path-input'

// posição do painel na visão Arquivos
export type Side = 'left' | 'right'

export interface PaneApi {
  kind: 'local' | 'remote' // este computador ou um servidor (SFTP)
  id: string // 'local' ou o id da sessão SSH: identifica o painel no arrastar e o destino das transferências
  sep: string
  home: () => Promise<Result<string>>
  list: (path: string) => Promise<Result<Listing>>
  mkdir: (dir: string, name: string) => Promise<Result>
  rename: (dir: string, from: string, to: string) => Promise<Result>
  remove: (dir: string, names: string[]) => Promise<Result>
  chmod?: (dir: string, name: string, mode: number) => Promise<Result>
}

export interface DragPayload {
  from: string // PaneApi.id de onde saiu
  dir: string
  names: string[]
}

export const DRAG_MIME = 'application/x-clientssh'

interface Props {
  api: PaneApi
  title: string
  header?: React.ReactNode // no lugar do título (ex.: seletor do painel esquerdo)
  sendLabel: string
  sendRight: boolean // o outro painel fica à direita
  active: boolean
  onFocus: () => void
  onState: (s: { path: string; entries: Entry[] }) => void
  // manda seleção p/ o outro painel (botão, duplo clique em arquivo)
  onSend: (names: string[], fromDir: string) => void
  // algo foi solto aqui: vindo do outro painel ou do sistema
  onDrop: (p: DragPayload | { external: string[] }, toDir: string) => void
}

type SortKey = 'name' | 'size' | 'mtime'

export function joinPath(sep: string, dir: string, name: string): string {
  return dir.endsWith(sep) ? dir + name : dir + sep + name
}

function parentPath(sep: string, dir: string): string | null {
  const trimmed = dir.length > 1 && dir.endsWith(sep) ? dir.slice(0, -1) : dir
  const i = trimmed.lastIndexOf(sep)
  if (i < 0 || trimmed === sep) return null
  if (i === 0) return sep
  const parent = trimmed.slice(0, i)
  // "C:" → "C:\" no Windows
  return /^[A-Za-z]:$/.test(parent) ? parent + sep : parent
}

const dateFmt = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

function modeString(mode: number, isDir: boolean): string {
  const r = 'rwxrwxrwx'
  return (isDir ? 'd' : '-') + [...r].map((c, i) => (mode & (1 << (8 - i)) ? c : '-')).join('')
}

export function FilePane({ api, title, header, sendLabel, sendRight, active, onFocus, onState, onSend, onDrop }: Props): React.JSX.Element {
  const [path, setPath] = useState<string | null>(null)
  const [entries, setEntries] = useState<Entry[]>([])
  const [loading, setLoading] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [anchor, setAnchor] = useState<string | null>(null)
  const [sort, setSort] = useState<{ key: SortKey; asc: boolean }>({ key: 'name', asc: true })
  const [prompt, setPrompt] = useState<PromptSpec | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [dragOver, setDragOver] = useState<string | null>(null) // '' = painel, nome = pasta
  const [editing, setEditing] = useState<string | null>(null) // caminho sendo digitado
  const home = useRef('')
  const scroller = useRef<HTMLDivElement>(null)
  const finished = useTransfers((s) => s.finished)

  const load = useCallback(
    async (p: string, keepSelection = false): Promise<boolean> => {
      setLoading(true)
      const r = await call(api.list(p))
      setLoading(false)
      if (!r) return false
      setPath(r.path)
      setEntries(r.entries)
      if (!keepSelection) setSelected(new Set())
      onState({ path: r.path, entries: r.entries })
      return true
    },
    [api, onState]
  )

  useEffect(() => {
    void call(api.home()).then((h) => {
      if (!h) return
      home.current = h
      void load(h)
    })
    // home só na montagem
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Transferência terminou com destino nesta pasta → recarrega
  useEffect(() => {
    if (!finished || !path) return
    if (finished.dest === api.id && finished.to === path) void load(path, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished])

  const sorted = useMemo(() => {
    const dir = sort.asc ? 1 : -1
    return [...entries].sort((a, b) => {
      if (a.isDir !== b.isDir) return a.isDir ? -1 : 1
      if (sort.key === 'name') return dir * a.name.localeCompare(b.name, 'pt-BR', { numeric: true })
      return dir * (a[sort.key] - b[sort.key])
    })
  }, [entries, sort])

  const parent = path ? parentPath(api.sep, path) : null
  const virt = useVirtualizer({
    count: sorted.length,
    getScrollElement: () => scroller.current,
    estimateSize: () => 30,
    overscan: 12
  })

  function open(e: Entry): void {
    if (!path) return
    if (e.isDir) void load(joinPath(api.sep, path, e.name))
    else onSend([e.name], path)
  }

  function click(e: React.MouseEvent, name: string): void {
    onFocus()
    const multi = e.metaKey || e.ctrlKey
    if (e.shiftKey && anchor) {
      const names = sorted.map((x) => x.name)
      const [a, b] = [names.indexOf(anchor), names.indexOf(name)].sort((x, y) => x - y)
      setSelected(new Set(names.slice(a, b + 1)))
      return
    }
    const next = new Set(multi ? selected : [])
    if (multi && next.has(name)) next.delete(name)
    else next.add(name)
    setSelected(next)
    setAnchor(name)
  }

  const sel = [...selected]
  const single = sel.length === 1 ? entries.find((e) => e.name === sel[0]) : undefined

  async function act(p: Promise<Result>, reload = true): Promise<void> {
    if ((await ok(p)) && reload && path) await load(path)
  }

  function newFolder(): void {
    if (!path) return
    setPrompt({
      title: 'Nova pasta',
      placeholder: 'nome-da-pasta',
      action: 'Criar',
      validate: validName,
      onSubmit: (n) => void act(api.mkdir(path, n))
    })
  }

  function rename(): void {
    if (!path || !single) return
    setPrompt({
      title: 'Renomear',
      initial: single.name,
      action: 'Renomear',
      validate: (v) => validName(v) ?? (v !== single.name && entries.some((e) => e.name === v) ? 'Já existe um item com esse nome.' : null),
      onSubmit: (n) => n !== single.name && void act(api.rename(path, single.name, n))
    })
  }

  function chmod(): void {
    if (!path || !single || !api.chmod) return
    const chmodFn = api.chmod
    setPrompt({
      title: 'Permissões',
      description: `${single.name} — atual ${modeString(single.mode, single.isDir)} (${(single.mode & 0o777).toString(8)})`,
      initial: (single.mode & 0o7777).toString(8).padStart(3, '0'),
      placeholder: '644',
      action: 'Aplicar',
      validate: (v) => (/^[0-7]{3,4}$/.test(v) ? null : 'Use octal, ex.: 644 ou 0755.'),
      onSubmit: (v) => void act(chmodFn(path, single.name, parseInt(v, 8)))
    })
  }

  // Ir para um caminho digitado ou colado (⌘L / Ctrl+L, clique na barra)
  async function goTo(raw: string): Promise<void> {
    if (!path) return
    const p = resolvePathInput(raw, path, home.current || path, api.sep)
    if (!p) return setEditing(null)
    if (await load(p)) setEditing(null)
  }

  function keyDown(e: React.KeyboardEvent): void {
    if (prompt || confirmDelete) return
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'l') {
      e.preventDefault()
      if (path) setEditing(path)
      return
    }
    if (e.key === 'Enter' && single) open(single)
    else if (e.key === 'Backspace' && !sel.length && parent) void load(parent)
    else if ((e.key === 'Delete' || (e.key === 'Backspace' && e.metaKey)) && sel.length) setConfirmDelete(true)
    else if (e.key === 'F2' && single) rename()
    else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'a') {
      e.preventDefault()
      setSelected(new Set(entries.map((x) => x.name)))
    } else return
    e.preventDefault()
  }

  function dragStart(e: React.DragEvent, name: string): void {
    if (!path) return
    const names = selected.has(name) ? sel : [name]
    if (!selected.has(name)) setSelected(new Set([name]))
    const payload: DragPayload = { from: api.id, dir: path, names }
    e.dataTransfer.setData(DRAG_MIME, JSON.stringify(payload))
    e.dataTransfer.effectAllowed = 'copy'
  }

  function accepts(e: React.DragEvent): boolean {
    const t = e.dataTransfer.types
    // do sistema só aceita no remoto (upload)
    return t.includes(DRAG_MIME) || (api.kind === 'remote' && t.includes('Files'))
  }

  function drop(e: React.DragEvent, folder?: string): void {
    e.preventDefault()
    e.stopPropagation()
    setDragOver(null)
    if (!path) return
    const toDir = folder ? joinPath(api.sep, path, folder) : path
    const raw = e.dataTransfer.getData(DRAG_MIME)
    if (raw) {
      const p = JSON.parse(raw) as DragPayload
      if (p.from !== api.id) onDrop(p, toDir)
      return
    }
    if (api.kind === 'remote' && e.dataTransfer.files.length) {
      const external = [...e.dataTransfer.files].map((f) => window.api.local.pathForFile(f)).filter(Boolean)
      if (external.length) onDrop({ external }, toDir)
    }
  }

  const crumbs = useMemo(() => {
    if (!path) return []
    const parts = path.split(api.sep).filter(Boolean)
    const rooted = path.startsWith(api.sep)
    return parts.map((name, i) => ({
      name,
      path: (rooted ? api.sep : '') + parts.slice(0, i + 1).join(api.sep) + (/^[A-Za-z]:$/.test(parts[0]) && i === 0 ? api.sep : '')
    }))
  }, [path, api.sep])

  const sortHeader = (key: SortKey, label: string, className?: string): React.JSX.Element => (
    <button
      onClick={() => setSort((s) => ({ key, asc: s.key === key ? !s.asc : true }))}
      className={cn('truncate text-left hover:text-foreground', sort.key === key && 'text-foreground', className)}
    >
      {label}
      {sort.key === key && (sort.asc ? ' ↑' : ' ↓')}
    </button>
  )

  return (
    <section
      tabIndex={0}
      onFocus={onFocus}
      onKeyDown={keyDown}
      onDragOver={(e) => {
        if (!accepts(e)) return
        e.preventDefault()
        e.dataTransfer.dropEffect = 'copy'
        if (dragOver === null) setDragOver('')
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragOver(null)
      }}
      onDrop={(e) => drop(e)}
      aria-label={title}
      className={cn(
        'flex h-full min-w-0 flex-col outline-none',
        dragOver === '' && 'bg-accent/30 ring-1 ring-ring/60 ring-inset'
      )}
    >
      <header className="flex h-9 shrink-0 items-center gap-1 border-b border-border/60 px-2">
        {header ?? (
          <span className={cn('mr-1 flex items-center gap-1.5 text-[11px] font-medium tracking-wide uppercase', active ? 'text-foreground' : 'text-muted-foreground')}>
            {api.kind === 'local' ? <Laptop className="size-3.5" strokeWidth={1.75} /> : <Server className="size-3.5" strokeWidth={1.75} />}
            {title}
          </span>
        )}
        <Bare label="Pasta acima" disabled={!parent} onClick={() => parent && void load(parent)}><ArrowUp /></Bare>
        {editing !== null ? (
          <Input
            autoFocus
            aria-label="Caminho"
            spellCheck={false}
            autoComplete="off"
            value={editing}
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => setEditing(e.target.value)}
            onBlur={() => setEditing(null)}
            onKeyDown={(e) => {
              e.stopPropagation() // Backspace/Enter não vão p/ a lista
              if (e.key === 'Enter') void goTo(editing)
              else if (e.key === 'Escape') setEditing(null)
            }}
            className="h-7 min-w-0 flex-1 px-2 font-mono text-xs md:text-xs"
          />
        ) : (
        <nav
          onClick={(e) => e.target === e.currentTarget && path && setEditing(path)}
          className="flex h-7 min-w-0 flex-1 cursor-text items-center overflow-hidden font-mono text-xs text-muted-foreground"
        >
          {path?.startsWith(api.sep) && (
            <button className="shrink-0 px-0.5 hover:text-foreground" onClick={() => void load(api.sep)}>
              {api.sep}
            </button>
          )}
          {crumbs.length > 3 && (
            <Tip label={crumbs[crumbs.length - 4].path} mono>
              <button
                className="shrink-0 px-0.5 hover:text-foreground"
                onClick={() => void load(crumbs[crumbs.length - 4].path)}
              >
                …
              </button>
            </Tip>
          )}
          {/* só as 3 últimas pastas: caminhos fundos não viram "p… c… s…" */}
          {crumbs.slice(-3).map((c, i, shown) => (
            <span key={c.path} className={cn('flex items-center', i === shown.length - 1 ? 'max-w-[60%] shrink-0' : 'min-w-0')}>
              {(i > 0 || crumbs.length > 3) && <ChevronRight className="size-3 shrink-0 opacity-50" />}
              <Tip label={c.path} mono>
                <button
                  className={cn('truncate px-0.5 hover:text-foreground', i === shown.length - 1 && 'text-foreground')}
                  onClick={() => void load(c.path)}
                >
                  {c.name}
                </button>
              </Tip>
            </span>
          ))}
        </nav>
        )}
        {loading && <Spinner delay className="size-3.5 text-muted-foreground" />}
        <Bare label="Digitar caminho" kbd={IS_MAC ? '⌘L' : 'Ctrl+L'} onClick={() => path && setEditing(path)}><TextCursorInput /></Bare>
        <Bare label="Atualizar" onClick={() => path && void load(path, true)}><RotateCw /></Bare>
        <Bare label="Nova pasta" onClick={newFolder}><FolderPlus /></Bare>
      </header>

      <div className="grid shrink-0 grid-cols-[1fr_5.5rem_8.5rem] gap-2 border-b border-border/60 px-3 py-1.5 text-[11px] text-muted-foreground">
        {sortHeader('name', 'Nome')}
        {sortHeader('size', 'Tamanho', 'text-right')}
        {sortHeader('mtime', 'Modificado')}
      </div>

      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto" onClick={(e) => e.target === e.currentTarget && setSelected(new Set())}>
        <div style={{ height: virt.getTotalSize() }} className="relative">
          {virt.getVirtualItems().map((v) => {
            const e = sorted[v.index]
            const isSel = selected.has(e.name)
            const Icon = e.type === 'link' ? Link2 : e.isDir ? Folder : File
            return (
              <div
                key={e.name}
                draggable
                onDragStart={(ev) => dragStart(ev, e.name)}
                onDragOver={(ev) => {
                  if (!e.isDir || !accepts(ev)) return
                  ev.preventDefault()
                  ev.stopPropagation()
                  setDragOver(e.name)
                }}
                onDragLeave={() => dragOver === e.name && setDragOver('')}
                onDrop={(ev) => e.isDir && drop(ev, e.name)}
                onClick={(ev) => click(ev, e.name)}
                onDoubleClick={() => open(e)}
                style={{ transform: `translateY(${v.start}px)`, height: v.size }}
                className={cn(
                  'absolute inset-x-0 top-0 grid grid-cols-[1fr_5.5rem_8.5rem] items-center gap-2 px-3 text-[13px]',
                  isSel ? 'bg-accent text-foreground' : 'hover:bg-accent/40',
                  dragOver === e.name && 'ring-1 ring-ring ring-inset'
                )}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <Icon
                    className={cn('size-4 shrink-0', e.isDir ? 'text-sky-400' : 'text-muted-foreground')}
                    strokeWidth={1.75}
                  />
                  <span className="truncate">{e.name}</span>
                </span>
                <span className="text-right font-mono text-[11px] text-muted-foreground">
                  {e.isDir ? '—' : formatBytes(e.size)}
                </span>
                <span className="truncate font-mono text-[11px] text-muted-foreground">{dateFmt.format(e.mtime)}</span>
              </div>
            )
          })}
        </div>
        {!loading && path && entries.length === 0 && (
          <p className="py-10 text-center text-sm text-muted-foreground">Pasta vazia</p>
        )}
      </div>

      <footer className="flex h-8 shrink-0 items-center gap-1 border-t border-border/60 px-2 text-xs text-muted-foreground">
        <span className="flex-1 truncate pl-1">
          {sel.length ? `${sel.length} selecionado${sel.length > 1 ? 's' : ''}` : `${entries.length} itens`}
        </span>
        <Bare label={sendLabel} disabled={!sel.length} onClick={() => path && onSend(sel, path)}>
          <Send className={sendRight ? '' : 'rotate-180'} />
        </Bare>
        <Bare label="Renomear" kbd="F2" disabled={!single} onClick={rename}><Pencil /></Bare>
        {api.chmod && <Bare label="Permissões" disabled={!single} onClick={chmod}><KeyRound /></Bare>}
        <Bare label="Excluir" disabled={!sel.length} onClick={() => setConfirmDelete(true)} className="hover:text-destructive"><Trash2 /></Bare>
      </footer>

      <PromptDialog spec={prompt} onClose={() => setPrompt(null)} />
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Excluir ${sel.length} ${sel.length === 1 ? 'item' : 'itens'}?`}
        description={
          api.kind === 'local'
            ? `${sel.slice(0, 3).join(', ')}${sel.length > 3 ? '…' : ''} vai para a lixeira do sistema.`
            : `${sel.slice(0, 3).join(', ')}${sel.length > 3 ? '…' : ''} será apagado do servidor, com todo o conteúdo das pastas. Não dá para desfazer.`
        }
        action={api.kind === 'local' ? 'Mover para a lixeira' : 'Excluir do servidor'}
        onConfirm={() => path && void act(api.remove(path, sel))}
      />
    </section>
  )
}

// Ícone sem background (AGENTS.md)
function Bare({
  label,
  kbd,
  onClick,
  disabled,
  className,
  children
}: {
  label: string
  kbd?: string
  onClick: () => void
  disabled?: boolean
  className?: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <Tip label={label} kbd={kbd}>
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'flex size-7 shrink-0 items-center justify-center text-muted-foreground transition-colors hover:text-foreground disabled:pointer-events-none disabled:opacity-35 [&_svg]:size-4 [&_svg]:stroke-[1.75]',
        className
      )}
    >
      {children}
    </button>
    </Tip>
  )
}
