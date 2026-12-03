import { Terminal } from 'lucide-react'
import { cn } from 'cn'

const isMac = window.api.platform === 'darwin'

// Barra arrastável. macOS: espaço p/ semáforos à esquerda. Win/Linux: espaço p/ titleBarOverlay à direita.
export function Titlebar(): React.JSX.Element {
  return (
    <header
      className={cn(
        'app-drag flex h-10 shrink-0 items-center gap-2 border-b border-border/60 text-sm',
        isMac ? 'pl-20 pr-3' : 'pl-3 pr-36'
      )}
    >
      <Terminal className="size-4 text-muted-foreground" strokeWidth={1.75} />
      <span className="font-medium tracking-tight">ClientSSH</span>
    </header>
  )
}
