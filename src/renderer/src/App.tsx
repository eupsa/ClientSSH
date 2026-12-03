import { useEffect } from 'react'
import { Server } from 'lucide-react'
import { Toaster } from 'sonner'
import { Button } from '@/components/ui/button'
import { Titlebar } from '@/components/titlebar'
import { UnlockScreen } from '@/components/unlock-screen'
import { Sidebar } from '@/components/sidebar'
import { ConnectionDialog } from '@/components/connection-dialog'
import { HostKeyDialog } from '@/components/host-key-dialog'
import { TabBar } from '@/components/tab-bar'
import { TerminalView } from '@/components/terminal-view'
import { FilesView } from '@/components/files-view'
import { wireTransfers } from '@/transfers'
import { useApp } from '@/store'
import { useSessions, wireSessionEvents, type Tab } from '@/sessions'

export default function App(): React.JSX.Element {
  const phase = useApp((s) => s.phase)
  const init = useApp((s) => s.init)
  const locked = useApp((s) => s.locked)
  const hasTabs = useSessions((s) => s.tabs.length > 0)

  useEffect(() => {
    void init()
    const offLock = window.api.vault.onLocked(locked)
    const offSessions = wireSessionEvents()
    const offTransfers = wireTransfers()
    return () => {
      offLock()
      offSessions()
      offTransfers()
    }
  }, [init, locked])

  const isLocked = phase === 'setup' || phase === 'locked'
  // V5: sessões abertas continuam vivas com o cofre trancado; o workspace fica montado por baixo.
  const showWorkspace = phase === 'unlocked' || hasTabs

  return (
    <div className="flex h-screen flex-col">
      <Titlebar />
      <div className="relative flex min-h-0 flex-1">
        {showWorkspace && <Workspace />}
        {isLocked && (
          <div className="absolute inset-0 z-20 flex bg-background">
            <UnlockScreen key={phase} mode={phase} />
          </div>
        )}
      </div>
      <HostKeyDialog />
      <Toaster theme="dark" position="bottom-right" richColors />
    </div>
  )
}

function Workspace(): React.JSX.Element {
  const tabs = useSessions((s) => s.tabs)
  const active = useSessions((s) => s.active)
  return (
    <>
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <TabBar />
        <div className="flex min-h-0 flex-1">
          {active === 'home' && <Home />}
          {tabs.map((t) => (
            <TabContent key={t.key} tab={t} visible={active === t.key} />
          ))}
        </div>
      </div>
      <ConnectionDialog />
    </>
  )
}

function TabContent({ tab, visible }: { tab: Tab; visible: boolean }): React.JSX.Element {
  const showFiles = visible && tab.view === 'files'
  return (
    <>
      <TerminalView tab={tab} visible={visible && tab.view === 'terminal'} />
      {tab.filesOpened && (
        <div className="flex min-w-0 flex-1" hidden={!showFiles}>
          {tab.status === 'ready' && tab.sessionId ? (
            <FilesView sessionId={tab.sessionId} />
          ) : (
            <p className="m-auto text-sm text-muted-foreground">
              {tab.status === 'connecting' || tab.status === 'verifying' ? 'Conectando…' : 'Reconecte para ver os arquivos.'}
            </p>
          )}
        </div>
      )}
    </>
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
          {count ? 'Clique numa conexão na barra lateral para abrir o terminal.' : 'Crie a primeira para começar.'}
        </p>
      </div>
      <Button onClick={() => edit(null)}>Nova conexão</Button>
    </main>
  )
}
