import { Lock, Terminal } from 'lucide-react'
import { cn } from 'cn'
import { useApp } from '@/store'
import { Tip } from '@/components/ui/tooltip'

const isMac = window.api.platform === 'darwin'

// Barra arrastável. macOS: espaço p/ semáforos à esquerda. Win/Linux: espaço p/ titleBarOverlay à direita.
export function Titlebar(): React.JSX.Element {
  const phase = useApp((s) => s.phase)
  return (
    <header
      className={cn(
        'app-drag flex h-10 shrink-0 items-center gap-2 border-b border-border/60 text-sm',
        isMac ? 'pl-20 pr-3' : 'pl-3 pr-36'
      )}
    >
      <Terminal className="size-4 text-muted-foreground" strokeWidth={1.75} />
      <span className="font-medium tracking-tight">ClientSSH</span>
      {phase === 'unlocked' && (
        <Tip label="Trancar cofre">
          <button
            aria-label="Trancar cofre"
            onClick={() => window.api.vault.lock()}
            className="app-no-drag ml-auto text-muted-foreground transition-colors hover:text-foreground"
          >
            <Lock className="size-4" strokeWidth={1.75} />
          </button>
        </Tip>
      )}
    </header>
  )
}
