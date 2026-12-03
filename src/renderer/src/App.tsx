import { useEffect } from 'react'
import { Server } from 'lucide-react'
import { Toaster } from 'sonner'
import { Button } from '@/components/ui/button'
import { Titlebar } from '@/components/titlebar'
import { UnlockScreen } from '@/components/unlock-screen'
import { Sidebar } from '@/components/sidebar'
import { ConnectionDialog } from '@/components/connection-dialog'
import { useApp } from '@/store'

export default function App(): React.JSX.Element {
  const phase = useApp((s) => s.phase)
  const init = useApp((s) => s.init)
  const locked = useApp((s) => s.locked)

  useEffect(() => {
    void init()
    return window.api.vault.onLocked(locked)
  }, [init, locked])

  return (
    <div className="flex h-screen flex-col">
      <Titlebar />
      {phase === 'setup' || phase === 'locked' ? (
        <UnlockScreen key={phase} mode={phase} />
      ) : phase === 'unlocked' ? (
        <div className="flex min-h-0 flex-1">
          <Sidebar />
          <Home />
          <ConnectionDialog />
        </div>
      ) : null}
      <Toaster theme="dark" position="bottom-right" richColors />
    </div>
  )
}

function Home(): React.JSX.Element {
  const count = useApp((s) => s.connections.length)
  const edit = useApp((s) => s.edit)
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
      <Server className="size-10 text-muted-foreground" strokeWidth={1.25} />
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold tracking-tight">
          {count ? `${count} ${count === 1 ? 'conexão salva' : 'conexões salvas'}` : 'Nenhuma conexão ainda'}
        </h1>
        <p className="text-sm text-muted-foreground">
          {count ? 'Escolha uma conexão na barra lateral para editar.' : 'Crie a primeira para começar.'}
        </p>
      </div>
      <Button onClick={() => edit(null)}>Nova conexão</Button>
    </main>
  )
}
