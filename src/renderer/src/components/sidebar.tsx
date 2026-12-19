import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  ChevronRight,
  Code,
  SquareTerminal,
  FileInput,
  Folder,
  FolderOpen,
  FolderPlus,
  HardDriveDownload,
  HardDriveUpload,
  Pencil,
  Plus,
  Search,
  SearchX,
  Server,
  Settings,
  Trash2,
  X,
  type LucideIcon
} from 'lucide-react'
import { cn } from 'cn'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { ConnMeta, Group } from '../../../shared/vault'
import { ok, useApp } from '@/store'
import { insertIntoActive, useSessions } from '@/sessions'
import { useSnippets } from '@/snippets'
import type { Snippet } from '../../../shared/autocomplete'
import { ConfirmDialog } from './confirm-dialog'
import { SnippetDialog } from './snippet-dialog'
import { GroupDialog } from './group-dialog'
import { SshImportDialog } from './ssh-import-dialog'
import { ExportDialog, ImportDialog } from './portable-dialogs'
import { Tip } from '@/components/ui/tooltip'
import { MOD } from '@/keys'

type Pending = { kind: 'conn'; item: ConnMeta } | { kind: 'group'; item: Group }
type Live = 'ready' | 'connecting'

export function Sidebar(): React.JSX.Element {
  const groups = useApp((s) => s.groups)
  const connections = useApp((s) => s.connections)
  const edit = useApp((s) => s.edit)
  const refresh = useApp((s) => s.refresh)
  const connect = useSessions((s) => s.open)
  const activate = useSessions((s) => s.activate)
  const tabs = useSessions((s) => s.tabs)
  const active = useSessions((s) => s.active)
  const [query, setQuery] = useState('')
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())
  const [groupDialog, setGroupDialog] = useState<Group | null | undefined>(undefined)
  const [pending, setPending] = useState<Pending | null>(null)
  const dialog = useApp((s) => s.dialog)
  const openDialog = useApp((s) => s.openDialog)
  const closeDialog = (): void => openDialog(null)
  const openSettings = useSessions((s) => s.openSettings)

  // Estado ao vivo por conexão: conectada se alguma aba dela está pronta, conectando se alguma está a caminho.
  const live = useMemo(() => {
    const m = new Map<string, Live>()
    for (const t of tabs) {
      if (t.status === 'ready') m.set(t.connId, 'ready')
      else if ((t.status === 'connecting' || t.status === 'verifying') && !m.has(t.connId)) m.set(t.connId, 'connecting')
    }
    return m
  }, [tabs])
  const activeConn = tabs.find((t) => t.key === active)?.connId

  const q = query.trim().toLowerCase()
  const visible = useMemo(
    () =>
      q
        ? connections.filter((c) =>
            [c.name, c.host, c.username].some((f) => f.toLowerCase().includes(q))
          )
        : connections,
    [connections, q]
  )
  const byGroup = (id?: string): ConnMeta[] => visible.filter((c) => c.groupId === id)

  function toggle(id: string): void {
    const next = new Set(collapsed)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setCollapsed(next)
  }

  async function confirmDelete(): Promise<void> {
    if (!pending) return
    const done =
      pending.kind === 'conn'
        ? await ok(window.api.conn.delete(pending.item.id))
        : await ok(window.api.conn.deleteGroup(pending.item.id))
    setPending(null)
    if (!done) return
    toast.success(pending.kind === 'conn' ? 'Conexão excluída' : 'Grupo excluído')
    await refresh()
  }

  const root = byGroup(undefined)
  const row = (c: ConnMeta): React.JSX.Element => (
    <ConnRow
      key={c.id}
      conn={c}
      live={live.get(c.id)}
      current={c.id === activeConn}
      onOpen={(fresh) => {
        // já aberta: vai para a aba mais recente dela; Ctrl/⌘+clique abre outra
        const open = fresh ? undefined : tabs.findLast((t) => t.connId === c.id)
        if (open) activate(open.key)
        else connect(c)
      }}
      onEdit={() => edit(c)}
      onDelete={() => setPending({ kind: 'conn', item: c })}
    />
  )

  return (
    <aside className="flex w-68 shrink-0 flex-col border-r border-border/60">
      <div className="flex items-center gap-1 p-2">
        <div className="relative flex-1" data-tour="search">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" strokeWidth={1.75} />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && setQuery('')}
            placeholder="Buscar"
            className="h-8 pr-7 pl-8"
            spellCheck={false}
          />
          {query && (
            <Tip label="Limpar busca" kbd="Esc">
              <button
                type="button"
                aria-label="Limpar busca"
                onClick={() => setQuery('')}
                className="absolute top-1/2 right-1.5 flex size-5 -translate-y-1/2 items-center justify-center text-muted-foreground transition-colors hover:text-foreground"
              >
                <X className="size-3.5" strokeWidth={1.75} />
              </button>
            </Tip>
          )}
        </div>
        <IconButton label="Nova conexão" onClick={() => edit(null)}>
          <Plus />
        </IconButton>
        <IconButton label="Novo grupo" onClick={() => openDialog('new-group')}>
          <FolderPlus />
        </IconButton>
        <IconButton label="Importar ~/.ssh/config" onClick={() => openDialog('ssh-import')}>
          <FileInput />
        </IconButton>
      </div>

      <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto px-2 pb-2" data-tour="connections">
        {root.map(row)}

        {groups.map((g) => {
          const items = byGroup(g.id)
          if (q && items.length === 0) return null
          const open = q !== '' || !collapsed.has(g.id)
          const GroupIcon = open ? FolderOpen : Folder
          return (
            <div key={g.id} className="mt-1.5">
              <div className="group flex h-8 items-center rounded-md pr-1 transition-colors hover:bg-accent/50">
                <button
                  onClick={() => toggle(g.id)}
                  aria-expanded={open}
                  className="flex min-w-0 flex-1 items-center gap-1.5 px-1.5 text-left text-[13px] font-medium"
                >
                  <ChevronRight className={cn('size-3.5 shrink-0 text-muted-foreground transition-transform duration-200', open && 'rotate-90')} strokeWidth={2} />
                  <GroupIcon className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
                  <span className="truncate">{g.name}</span>
                  <span className="text-xs font-normal text-muted-foreground tabular-nums">{items.length}</span>
                </button>
                <RowActions
                  onEdit={() => setGroupDialog(g)}
                  onDelete={() => setPending({ kind: 'group', item: g })}
                  what="grupo"
                />
              </div>
              <AnimatePresence initial={false}>
                {open && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.18, ease: 'easeOut' }}
                    className="overflow-hidden"
                  >
                    {/* linha-guia: mostra o que pertence ao grupo */}
                    <div className="ml-[13px] flex flex-col gap-0.5 border-l border-border/60 pt-0.5 pl-1.5">
                      {items.map(row)}
                      {items.length === 0 && <p className="px-2 py-1.5 text-xs text-muted-foreground">Grupo vazio.</p>}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )
        })}

        {connections.length > 0 && visible.length === 0 && (
          <div className="flex flex-col items-center gap-2 px-2 py-8 text-center text-sm text-muted-foreground">
            <SearchX className="size-6" strokeWidth={1.5} />
            Nada encontrado.
          </div>
        )}
        {connections.length === 0 && groups.length === 0 && (
          <div className="flex flex-col items-center gap-3 px-2 py-8 text-center">
            <Server className="size-7 text-muted-foreground" strokeWidth={1.5} />
            <p className="text-sm text-muted-foreground">Nenhuma conexão salva.</p>
            <div className="flex flex-col gap-1.5">
              <Button size="sm" onClick={() => edit(null)}>
                <Plus strokeWidth={1.75} />
                Nova conexão
              </Button>
              <Button size="sm" variant="ghost" className="text-muted-foreground" onClick={() => openDialog('ssh-import')}>
                <FileInput strokeWidth={1.75} />
                Importar ~/.ssh/config
              </Button>
            </div>
          </div>
        )}

        <SnippetsSection query={q} />
      </nav>

      <footer className="flex items-center gap-1 border-t border-border/60 p-2" data-tour="portable">
        <FooterButton
          icon={HardDriveUpload}
          label="Exportar"
          tip="Salvar tudo num arquivo .clientssh cifrado, para outro computador"
          onClick={() => openDialog('export')}
        />
        <FooterButton
          icon={HardDriveDownload}
          label="Importar"
          tip="Trazer conexões de um arquivo .clientssh"
          onClick={() => openDialog('import')}
        />
        <Tip label="Configurações" kbd={MOD + ','} side="top">
          <Button variant="ghost" size="icon" className="size-7 text-muted-foreground" aria-label="Configurações" onClick={openSettings}>
            <Settings strokeWidth={1.75} />
          </Button>
        </Tip>
      </footer>

      <ExportDialog open={dialog === 'export'} onClose={closeDialog} />
      <ImportDialog open={dialog === 'import'} onClose={closeDialog} />
      <GroupDialog
        group={dialog === 'new-group' ? null : groupDialog}
        onClose={() => {
          setGroupDialog(undefined)
          if (dialog === 'new-group') closeDialog()
        }}
      />
      <SshImportDialog open={dialog === 'ssh-import'} onClose={closeDialog} />
      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(o) => !o && setPending(null)}
        title={pending?.kind === 'group' ? 'Excluir grupo?' : 'Excluir conexão?'}
        description={
          pending?.kind === 'group'
            ? `O grupo "${pending.item.name}" será removido. As conexões dele vão para a raiz.`
            : `A conexão "${pending?.item.name ?? ''}" e os segredos salvos dela serão apagados do cofre.`
        }
        action="Excluir"
        onConfirm={confirmDelete}
      />
    </aside>
  )
}

// Snippets salvos (I.autocomplete): clique manda o comando p/ o terminal da aba ativa, sem Enter.
function SnippetsSection({ query }: { query: string }): React.JSX.Element {
  const list = useSnippets((s) => s.list)
  const load = useSnippets((s) => s.load)
  const remove = useSnippets((s) => s.remove)
  const [open, setOpen] = useState(true)
  const [editing, setEditing] = useState<Snippet | null | undefined>(undefined)
  const [pending, setPending] = useState<Snippet | null>(null)
  useEffect(() => void load(), [load])

  const shown = query ? list.filter((s) => `${s.name} ${s.command}`.toLowerCase().includes(query)) : list
  if (query && shown.length === 0) return <></>

  function insert(s: Snippet): void {
    if (!insertIntoActive(s.command)) toast.info('Abra um terminal conectado para usar o snippet.')
  }

  return (
    <div className="mt-3 border-t border-border/60 pt-2">
      <div className="group flex h-8 items-center rounded-md pr-1 transition-colors hover:bg-accent/50">
        <button onClick={() => setOpen(!open)} aria-expanded={open} className="flex min-w-0 flex-1 items-center gap-1.5 px-1.5 text-left text-[13px] font-medium">
          <ChevronRight className={cn('size-3.5 shrink-0 text-muted-foreground transition-transform duration-200', open && 'rotate-90')} strokeWidth={2} />
          <Code className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
          <span className="truncate">Snippets</span>
          <span className="text-xs font-normal text-muted-foreground tabular-nums">{list.length}</span>
        </button>
        <IconButton label="Novo snippet" onClick={() => setEditing(null)} small>
          <Plus />
        </IconButton>
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
            className="overflow-hidden"
          >
            <div className="ml-[13px] flex flex-col gap-0.5 border-l border-border/60 pt-0.5 pl-1.5">
              {shown.map((s) => (
                <div key={s.id} className="group flex items-center rounded-md pr-1 transition-colors hover:bg-accent/50">
                  <Tip label="Mandar para o terminal (sem Enter)" side="right">
                    <button onClick={() => insert(s)} aria-label={`Inserir snippet: ${s.name}`} className="flex min-w-0 flex-1 items-center gap-2.5 px-2 py-1.5 text-left">
                      <SquareTerminal className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
                      <span className="flex min-w-0 flex-col">
                        <span className="truncate text-sm">{s.name}</span>
                        <span className="truncate font-mono text-[11px] text-muted-foreground">{s.command}</span>
                      </span>
                    </button>
                  </Tip>
                  <RowActions onEdit={() => setEditing(s)} onDelete={() => setPending(s)} what="snippet" />
                </div>
              ))}
              {list.length === 0 && (
                <button onClick={() => setEditing(null)} className="flex items-center gap-2 px-2 py-1.5 text-left text-xs text-muted-foreground transition-colors hover:text-foreground">
                  <Plus className="size-3.5" strokeWidth={1.75} />
                  Salve comandos que você usa sempre.
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <SnippetDialog snippet={editing} onClose={() => setEditing(undefined)} />
      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(o) => !o && setPending(null)}
        title="Excluir snippet?"
        description={`O snippet "${pending?.name ?? ''}" será apagado.`}
        action="Excluir"
        onConfirm={async () => {
          if (pending && (await remove(pending.id))) toast.success('Snippet excluído')
          setPending(null)
        }}
      />
    </div>
  )
}

const LIVE_LABEL: Record<Live, string> = { ready: 'conectado', connecting: 'conectando' }

function ConnRow({
  conn,
  live,
  current,
  onOpen,
  onEdit,
  onDelete
}: {
  conn: ConnMeta
  live?: Live
  current: boolean
  onOpen: (fresh: boolean) => void
  onEdit: () => void
  onDelete: () => void
}): React.JSX.Element {
  return (
    <div className={cn('group flex items-center rounded-md pr-1 transition-colors hover:bg-accent/50', current && 'bg-accent/70 hover:bg-accent/70')}>
      <button
        onClick={(e) => onOpen(e.ctrlKey || e.metaKey)}
        aria-label={`Abrir terminal: ${conn.name}${live ? ` (${LIVE_LABEL[live]})` : ''}`}
        className="flex min-w-0 flex-1 items-center gap-2.5 px-2 py-1.5 text-left"
      >
        {/* estado só na cor do traço (AGENTS.md: sem fundo atrás do ícone) */}
        <Server
          className={cn(
            'size-4 shrink-0',
            live === 'ready' ? 'text-state-connected' : live === 'connecting' ? 'animate-pulse text-state-reconnecting' : 'text-muted-foreground'
          )}
          strokeWidth={1.75}
        />
        <span className="flex min-w-0 flex-col">
          <span className={cn('truncate text-sm', current && 'font-medium')}>{conn.name}</span>
          <span className="truncate font-mono text-[11px] text-muted-foreground">
            {conn.username}@{conn.host}
            {conn.port !== 22 && `:${conn.port}`}
          </span>
        </span>
      </button>
      <RowActions onEdit={onEdit} onDelete={onDelete} what="conexão" />
    </div>
  )
}

function RowActions({ onEdit, onDelete, what }: { onEdit: () => void; onDelete: () => void; what: string }): React.JSX.Element {
  return (
    <div className="flex opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
      <IconButton label={`Editar ${what}`} onClick={onEdit} small>
        <Pencil />
      </IconButton>
      <IconButton label={`Excluir ${what}`} onClick={onDelete} small className="hover:text-destructive">
        <Trash2 />
      </IconButton>
    </div>
  )
}

// Ícone sem background (AGENTS.md): só a cor muda no hover.
function IconButton({
  label,
  onClick,
  small,
  className,
  children
}: {
  label: string
  onClick: () => void
  small?: boolean
  className?: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <Tip label={label}>
    <Button
      variant="ghost"
      size="icon"
      aria-label={label}
      onClick={onClick}
      className={cn(
        'text-muted-foreground hover:bg-transparent hover:text-foreground dark:hover:bg-transparent [&_svg]:stroke-[1.75]',
        small ? 'size-6 [&_svg]:size-3.5' : 'size-8',
        className
      )}
    >
      {children}
    </Button>
    </Tip>
  )
}

function FooterButton({
  icon: Icon,
  label,
  tip,
  onClick
}: {
  icon: LucideIcon
  label: string
  tip: string
  onClick: () => void
}): React.JSX.Element {
  return (
    <Tip label={tip} side="top">
      <button
        type="button"
        onClick={onClick}
        className="flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 text-xs text-muted-foreground transition-colors hover:bg-accent/50 hover:text-foreground"
      >
        <Icon className="size-3.5" strokeWidth={1.75} />
        {label}
      </button>
    </Tip>
  )
}
