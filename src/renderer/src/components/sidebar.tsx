import { useMemo, useState } from 'react'
import {
  ChevronRight,
  FileInput,
  FolderPlus,
  HardDriveDownload,
  HardDriveUpload,
  Pencil,
  Plus,
  Search,
  Server,
  Settings,
  Trash2,
  type LucideIcon
} from 'lucide-react'
import { cn } from 'cn'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { ConnMeta, Group } from '../../../shared/vault'
import { ok, useApp } from '@/store'
import { useSessions } from '@/sessions'
import { ConfirmDialog } from './confirm-dialog'
import { GroupDialog } from './group-dialog'
import { SshImportDialog } from './ssh-import-dialog'
import { ExportDialog, ImportDialog } from './portable-dialogs'
import { Tip } from '@/components/ui/tooltip'
import { MOD } from '@/keys'

type Pending = { kind: 'conn'; item: ConnMeta } | { kind: 'group'; item: Group }

export function Sidebar(): React.JSX.Element {
  const groups = useApp((s) => s.groups)
  const connections = useApp((s) => s.connections)
  const edit = useApp((s) => s.edit)
  const refresh = useApp((s) => s.refresh)
  const connect = useSessions((s) => s.open)
  const [query, setQuery] = useState('')
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())
  const [groupDialog, setGroupDialog] = useState<Group | null | undefined>(undefined)
  const [pending, setPending] = useState<Pending | null>(null)
  const dialog = useApp((s) => s.dialog)
  const openDialog = useApp((s) => s.openDialog)
  const closeDialog = (): void => openDialog(null)
  const openSettings = useSessions((s) => s.openSettings)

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

  return (
    <aside className="flex w-64 shrink-0 flex-col border-r border-border/60">
      <div className="flex items-center gap-1 p-2">
        <div className="relative flex-1" data-tour="search">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" strokeWidth={1.75} />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar"
            className="h-8 pl-8"
            spellCheck={false}
          />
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

      <nav className="flex-1 overflow-y-auto px-2 pb-2" data-tour="connections">
        {root.map((c) => (
          <ConnRow key={c.id} conn={c} onOpen={() => connect(c)} onEdit={() => edit(c)} onDelete={() => setPending({ kind: 'conn', item: c })} />
        ))}

        {groups.map((g) => {
          const items = byGroup(g.id)
          if (q && items.length === 0) return null
          const open = q !== '' || !collapsed.has(g.id)
          return (
            <div key={g.id} className="mt-1">
              <div className="group flex h-8 items-center rounded-md pr-1 hover:bg-accent/50">
                <button onClick={() => toggle(g.id)} className="flex flex-1 items-center gap-1.5 truncate px-1.5 text-left text-xs font-medium tracking-wide text-muted-foreground uppercase">
                  <ChevronRight className={cn('size-3.5 transition-transform', open && 'rotate-90')} strokeWidth={2} />
                  <span className="truncate">{g.name}</span>
                  <span className="font-normal opacity-60">{items.length}</span>
                </button>
                <RowActions
                  onEdit={() => setGroupDialog(g)}
                  onDelete={() => setPending({ kind: 'group', item: g })}
                  what="grupo"
                />
              </div>
              {open &&
                items.map((c) => (
                  <ConnRow key={c.id} conn={c} indent onOpen={() => connect(c)} onEdit={() => edit(c)} onDelete={() => setPending({ kind: 'conn', item: c })} />
                ))}
            </div>
          )
        })}

        {connections.length > 0 && visible.length === 0 && (
          <p className="px-2 py-6 text-center text-sm text-muted-foreground">Nada encontrado.</p>
        )}
        {connections.length === 0 && groups.length === 0 && (
          <p className="px-2 py-6 text-center text-sm text-muted-foreground">Nenhuma conexão salva.</p>
        )}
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

function ConnRow({
  conn,
  indent,
  onOpen,
  onEdit,
  onDelete
}: {
  conn: ConnMeta
  indent?: boolean
  onOpen: () => void
  onEdit: () => void
  onDelete: () => void
}): React.JSX.Element {
  return (
    <div className={cn('group flex items-center rounded-md pr-1 hover:bg-accent/50', indent && 'pl-4')}>
      <button onClick={onOpen} aria-label={`Abrir terminal: ${conn.name}`} className="flex min-w-0 flex-1 items-center gap-2.5 px-2 py-1.5 text-left">
        <Server className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-sm">{conn.name}</span>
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
