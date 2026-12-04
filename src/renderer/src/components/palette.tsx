import { useEffect } from 'react'
import { Command } from 'cmdk'
import { paletteFilter } from '@/palette-filter'
import {
  AppWindow,
  Code,
  Compass,
  FileInput,
  FolderPlus,
  HardDriveDownload,
  HardDriveUpload,
  House,
  Lock,
  Plus,
  Search,
  Server,
  Settings,
  type LucideIcon
} from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { useApp } from '@/store'
import { APP_THEMES } from '../../../shared/prefs'
import { APP_THEME_LABEL } from './settings'
import { insertIntoActive, useSessions } from '@/sessions'
import { useSnippets } from '@/snippets'
import { toast } from 'sonner'
import { IS_MAC, MOD, isPaletteKey, isSettingsKey } from '@/keys'
import { startTour } from '@/tour'

// Paleta de comandos (SPEC I.ui): ⌘K no mac; Ctrl+K fora do terminal ou Ctrl+Shift+K em qualquer lugar.

export function useGlobalShortcuts(): void {
  useEffect(() => {
    function onKey(e: KeyboardEvent): void {
      if (useApp.getState().phase !== 'unlocked') return
      const inTerminal = !!(document.activeElement as HTMLElement | null)?.closest('.xterm')
      if (isPaletteKey(e, inTerminal)) {
        const s = useApp.getState()
        s.openDialog(s.dialog === 'palette' ? null : 'palette')
      } else if (isSettingsKey(e)) {
        useApp.getState().openDialog(null)
        useSessions.getState().openSettings()
      } else return
      // capture: o xterm nem vê a tecla
      e.preventDefault()
      e.stopPropagation()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])
}

function Item({ icon: Icon, label, hint, kbd, onSelect, value }: { icon: LucideIcon; label: string; hint?: string; kbd?: string; value?: string; onSelect: () => void }): React.JSX.Element {
  return (
    <Command.Item
      value={value ?? label}
      onSelect={onSelect}
      className="flex cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-muted-foreground outline-none data-[selected=true]:bg-accent/60 data-[selected=true]:text-foreground"
    >
      <Icon className="size-4 shrink-0" strokeWidth={1.75} />
      <span className="truncate text-foreground">{label}</span>
      {hint && <span className="truncate text-xs">{hint}</span>}
      {kbd && <kbd className="ml-auto font-sans text-xs">{kbd}</kbd>}
    </Command.Item>
  )
}

const heading = 'px-2.5 pt-2 pb-1 text-xs text-muted-foreground [&_[cmdk-group-heading]]:pb-1'

export function Palette(): React.JSX.Element {
  const open = useApp((s) => s.dialog === 'palette')
  const openDialog = useApp((s) => s.openDialog)
  const connections = useApp((s) => s.connections)
  const groups = useApp((s) => s.groups)
  const edit = useApp((s) => s.edit)
  const appTheme = useApp((s) => s.appTheme)
  const setAppTheme = useApp((s) => s.setAppTheme)
  const tabs = useSessions((s) => s.tabs)
  const snippets = useSnippets((s) => s.list)
  const sessions = useSessions.getState()

  // fecha e roda; abrir outro diálogo troca o 'palette' direto por ele
  const run = (fn: () => void) => (): void => {
    openDialog(null)
    fn()
  }
  const groupName = (id?: string): string | undefined => groups.find((g) => g.id === id)?.name

  return (
    <Dialog open={open} onOpenChange={(o) => !o && openDialog(null)}>
      <DialogContent showCloseButton={false} className="top-[20%] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-lg">
        <DialogTitle className="sr-only">Paleta de comandos</DialogTitle>
        <DialogDescription className="sr-only">Busque conexões, abas e ações.</DialogDescription>
        <Command loop filter={paletteFilter} label="Paleta de comandos" className="flex flex-col">
          <div className="flex items-center gap-2 border-b border-border/60 px-3">
            <Search className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
            <Command.Input
              autoFocus
              placeholder="Buscar conexão ou ação…"
              className="h-11 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
          </div>
          <Command.List className="max-h-80 overflow-y-auto p-1.5">
            <Command.Empty className="flex flex-col items-center gap-2 py-8 text-sm text-muted-foreground">
              <Search className="size-5" strokeWidth={1.5} />
              Nada encontrado.
            </Command.Empty>

            {tabs.length > 0 && (
              <Command.Group heading="Abas abertas" className={heading}>
                {tabs.map((t) => (
                  <Item key={t.key} value={`aba ${t.key} ${t.title}`} icon={AppWindow} label={t.title} onSelect={run(() => sessions.activate(t.key))} />
                ))}
              </Command.Group>
            )}

            {connections.length > 0 && (
              <Command.Group heading="Abrir terminal" className={heading}>
                {connections.map((c) => (
                  <Item
                    key={c.id}
                    value={`conn ${c.id} ${c.name} ${c.username}@${c.host} ${groupName(c.groupId) ?? ''}`}
                    icon={Server}
                    label={c.name}
                    hint={`${c.username}@${c.host}${c.port === 22 ? '' : `:${c.port}`}`}
                    onSelect={run(() => sessions.open(c))}
                  />
                ))}
              </Command.Group>
            )}

            {snippets.length > 0 && (
              <Command.Group heading="Snippets" className={heading}>
                {snippets.map((sn) => (
                  <Item
                    key={sn.id}
                    value={`snippet ${sn.id} ${sn.name} ${sn.command}`}
                    icon={Code}
                    label={sn.name}
                    hint={sn.command}
                    onSelect={run(() => {
                      if (!insertIntoActive(sn.command)) toast.info('Abra um terminal conectado para usar o snippet.')
                    })}
                  />
                ))}
              </Command.Group>
            )}

            <Command.Group heading="Ações" className={heading}>
              <Item icon={Plus} label="Nova conexão" onSelect={run(() => edit(null))} />
              <Item icon={FolderPlus} label="Novo grupo" onSelect={() => openDialog('new-group')} />
              <Item icon={FileInput} label="Importar ~/.ssh/config" onSelect={() => openDialog('ssh-import')} />
              <Item icon={HardDriveUpload} label="Exportar conexões" onSelect={() => openDialog('export')} />
              <Item icon={HardDriveDownload} label="Importar conexões" onSelect={() => openDialog('import')} />
              <Item icon={House} label="Ir para o início" onSelect={run(() => sessions.activate('home'))} />
              <Item icon={Settings} label="Configurações" kbd={`${MOD},`} onSelect={run(sessions.openSettings)} />
              <Item icon={Compass} label="Tour guiado" hint="conhecer o app" onSelect={run(startTour)} />
              <Item icon={Lock} label="Trancar cofre" onSelect={run(() => void window.api.vault.lock())} />
            </Command.Group>

            <Command.Group heading="Tema do app" className={heading}>
              {APP_THEMES.filter((t) => t !== appTheme).map((t) => {
                const [label, Icon] = APP_THEME_LABEL[t]
                return <Item key={t} value={`tema ${label} aparência`} icon={Icon} label={`Tema: ${label}`} onSelect={run(() => void setAppTheme(t))} />
              })}
            </Command.Group>
          </Command.List>
          <footer className="flex items-center gap-3 border-t border-border/60 px-3 py-2 text-xs text-muted-foreground">
            <span>↑↓ navegar</span>
            <span>↵ abrir</span>
            <span>esc fechar</span>
            <span className="ml-auto">{IS_MAC ? '⌘K' : 'Ctrl+K · Ctrl+Shift+K no terminal'}</span>
          </footer>
        </Command>
      </DialogContent>
    </Dialog>
  )
}
