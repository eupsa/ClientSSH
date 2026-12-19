import { FolderTree, House, Settings, SquareTerminal, X } from 'lucide-react'
import { cn } from 'cn'
import { useSessions, type Tab } from '@/sessions'
import { Tip } from '@/components/ui/tooltip'

const DOT: Record<Tab['status'], string> = {
  connecting: 'bg-state-reconnecting animate-pulse',
  verifying: 'bg-state-reconnecting animate-pulse',
  ready: 'bg-state-connected',
  closed: 'bg-muted-foreground',
  error: 'bg-state-error'
}

export function TabBar(): React.JSX.Element {
  const tabs = useSessions((s) => s.tabs)
  const active = useSessions((s) => s.active)
  const activate = useSessions((s) => s.activate)
  const close = useSessions((s) => s.close)
  const patch = useSessions((s) => s.patch)
  const current = tabs.find((t) => t.key === active)
  const settingsOpen = useSessions((s) => s.settingsOpen)
  const closeSettings = useSessions((s) => s.closeSettings)

  return (
    <div role="tablist" data-tour="tabs" className="flex h-9 shrink-0 items-stretch overflow-x-auto border-b border-border/60 text-sm">
      <Tip label="Início">
        <button
          role="tab"
          aria-selected={active === 'home'}
          aria-label="Início"
          onClick={() => activate('home')}
          className={cn(
            'flex items-center border-r border-border/60 px-3 transition-colors',
            active === 'home' ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'
          )}
        >
          <House className="size-4" strokeWidth={1.75} />
        </button>
      </Tip>
      {tabs.map((t) => (
        <div
          key={t.key}
          role="tab"
          aria-selected={active === t.key}
          onClick={() => activate(t.key)}
          onAuxClick={(e) => e.button === 1 && close(t.key)}
          className={cn(
            'group relative flex max-w-52 min-w-32 cursor-pointer items-center gap-2 border-r border-border/60 pr-1.5 pl-3 transition-colors',
            active === t.key ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'
          )}
        >
          <span className={cn('size-1.5 shrink-0 rounded-full', DOT[t.status])} />
          <span className="flex-1 truncate">{t.title}</span>
          <Tip label="Fechar aba">
            <button
              aria-label={`Fechar ${t.title}`}
              onClick={(e) => {
                e.stopPropagation()
                close(t.key)
              }}
              className="flex size-5 items-center justify-center text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 hover:text-foreground"
            >
              <X className="size-3.5" strokeWidth={1.75} />
            </button>
          </Tip>
          {active === t.key && <span className="absolute inset-x-0 bottom-0 h-px bg-foreground" />}
        </div>
      ))}
      {settingsOpen && (
        <div
          role="tab"
          aria-selected={active === 'settings'}
          onClick={() => activate('settings')}
          onAuxClick={(e) => e.button === 1 && closeSettings()}
          className={cn(
            'group relative flex min-w-32 cursor-pointer items-center gap-2 border-r border-border/60 pr-1.5 pl-3 transition-colors',
            active === 'settings' ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'
          )}
        >
          <Settings className="size-3.5 shrink-0" strokeWidth={1.75} />
          <span className="flex-1 truncate">Configurações</span>
          <Tip label="Fechar aba">
            <button
              aria-label="Fechar Configurações"
              onClick={(e) => {
                e.stopPropagation()
                closeSettings()
              }}
              className="flex size-5 items-center justify-center text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 hover:text-foreground"
            >
              <X className="size-3.5" strokeWidth={1.75} />
            </button>
          </Tip>
          {active === 'settings' && <span className="absolute inset-x-0 bottom-0 h-px bg-foreground" />}
        </div>
      )}
      {current && (
        <div role="radiogroup" aria-label="Modo da aba" className="ml-auto flex items-center gap-3 px-3">
          {(
            [
              ['terminal', 'Terminal', SquareTerminal],
              ['files', 'Arquivos', FolderTree]
            ] as const
          ).map(([view, label, Icon]) => (
            <button
              key={view}
              role="radio"
              aria-checked={current.view === view}
              onClick={() => patch(current.key, { view, filesOpened: current.filesOpened || view === 'files' })}
              className={cn(
                'flex items-center gap-1.5 text-xs transition-colors',
                current.view === view ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <Icon className="size-4" strokeWidth={1.75} />
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
