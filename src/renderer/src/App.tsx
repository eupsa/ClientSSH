import { useEffect } from 'react'
import { Loader2, Plus, RotateCw, Server, Unplug } from 'lucide-react'
import { Toaster } from 'sonner'
import { Button } from '@/components/ui/button'
import { TooltipProvider } from '@/components/ui/tooltip'
import { Titlebar } from '@/components/titlebar'
import { UnlockScreen } from '@/components/unlock-screen'
import { Welcome } from '@/components/welcome'
import { Sidebar } from '@/components/sidebar'
import { ConnectionDialog } from '@/components/connection-dialog'
import { HostKeyDialog } from '@/components/host-key-dialog'
import { TabBar } from '@/components/tab-bar'
import { TerminalView } from '@/components/terminal-view'
import { FilesView } from '@/components/files-view'
import { SettingsView } from '@/components/settings'
import { Palette, useGlobalShortcuts } from '@/components/palette'
import { TourOffer } from '@/components/tour-offer'
import { wireTransfers } from '@/transfers'
import { wireUpdates } from '@/update'
import { UpdateConfirm } from '@/components/update'
import { useApp } from '@/store'
import { useDark } from '@/theme'
import { useSessions, wireSessionEvents, type Tab } from '@/sessions'

export default function App(): React.JSX.Element {
  const phase = useApp((s) => s.phase)
  const init = useApp((s) => s.init)
  const locked = useApp((s) => s.locked)
  const hasTabs = useSessions((s) => s.tabs.length > 0)
  const welcome = useApp((s) => s.welcome)
  useGlobalShortcuts()
  const dark = useDark()

  useEffect(() => {
    void init()
    const offLock = window.api.vault.onLocked(locked)
    const offSessions = wireSessionEvents()
    const offTransfers = wireTransfers()
    const offUpdates = wireUpdates()
    return () => {
      offLock()
      offSessions()
      offTransfers()
      offUpdates()
    }
  }, [init, locked])

  // V5: sessões abertas continuam vivas com o cofre trancado; o workspace fica montado por baixo.
  const showWorkspace = phase === 'unlocked' || hasTabs

  return (
    <TooltipProvider>
    <div className="flex h-screen flex-col">
      <Titlebar />
      <div className="relative flex min-h-0 flex-1">
        {showWorkspace && <Workspace />}
        {(phase === 'setup' || (welcome && phase === 'unlocked')) && (
          <div className="absolute inset-0 z-20 flex bg-background">
            <Welcome />
          </div>
        )}
        {phase === 'unlocked' && !welcome && <TourOffer />}
        {phase === 'locked' && (
          <div className="absolute inset-0 z-20 flex bg-background">
            <UnlockScreen mode="locked" />
          </div>
        )}
      </div>
      <HostKeyDialog />
      <UpdateConfirm />
      <Toaster theme={dark ? 'dark' : 'light'} position="bottom-right" richColors />
    </div>
    </TooltipProvider>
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
          {active === 'settings' && <SettingsView />}
          {tabs.map((t) => (
            <TabContent key={t.key} tab={t} visible={active === t.key} />
          ))}
        </div>
      </div>
      <ConnectionDialog />
      <Palette />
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
            <FilesView sessionId={tab.sessionId} title={tab.title} />
          ) : (
            <FilesOffline tab={tab} />
          )}
        </div>
      )}
    </>
  )
}

function FilesOffline({ tab }: { tab: Tab }): React.JSX.Element {
  const patch = useSessions((s) => s.patch)
  const busy = tab.status === 'connecting' || tab.status === 'verifying'
  return (
    <div className="m-auto flex flex-col items-center gap-3 text-sm text-muted-foreground">
      {busy ? (
        <span className="flex items-center gap-2">
          <Loader2 className="size-4 animate-spin" strokeWidth={1.75} />
          Conectando…
        </span>
      ) : (
        <>
          <span className="flex items-center gap-2">
            <Unplug className="size-4" strokeWidth={1.75} />
            {tab.message ?? 'Conexão encerrada.'}
          </span>
          <Button size="sm" variant="outline" onClick={() => patch(tab.key, { reconnectReq: Date.now() })}>
            <RotateCw strokeWidth={1.75} />
            Reconectar
          </Button>
        </>
      )}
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
          {count ? 'Clique numa conexão na barra lateral para abrir o terminal.' : 'Crie a primeira para começar.'}
        </p>
      </div>
      <Button onClick={() => edit(null)}>
        <Plus strokeWidth={1.75} />
        Nova conexão
      </Button>
    </main>
  )
}
