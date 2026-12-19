import { useEffect, useState } from 'react'
import {
  History,
  Server,
  Sparkles,
  Trash2,
  ALargeSmall,
  Check,
  CircleCheck,
  ExternalLink,
  FolderGit2,
  CloudDownload,
  Download,
  RefreshCw,
  RotateCw,
  TriangleAlert,
  Clock,
  ClipboardPaste,
  Compass,
  Database,
  FileInput,
  Fingerprint,
  LifeBuoy,
  ShieldAlert,
  HardDriveDownload,
  HardDriveUpload,
  Info,
  KeyRound,
  AppWindow,
  Lock,
  Minimize2,
  MonitorCog,
  PanelBottomClose,
  HeartPulse,
  Plug,
  Timer,
  Unplug,
  MonitorOff,
  Moon,
  Palette,
  RotateCcw,
  Settings,
  ShieldCheck,
  SquareTerminal,
  Sun,
  SunMoon,
  TextCursor,
  Type,
  UnfoldVertical,
  Zap,
  type LucideIcon
} from 'lucide-react'
import { cn } from 'cn'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { BrandSymbol, Spinner, Wordmark } from '@/components/ui/brand'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { APP_THEMES, CONNECT_TIMEOUT_OPTIONS, KEEPALIVE_MAX_OPTIONS, KEEPALIVE_OPTIONS, type AppTheme, type SshPrefs, type WindowPrefs } from '../../../shared/prefs'
import { AUTO_LOCK_OPTIONS, DEFAULT_PREFS, THEMES, FONTS, type CursorStyle } from '../../../shared/prefs'
import { MIN_PASSWORD } from '../../../shared/vault'
import { TERMINAL_FONTS, TERMINAL_THEMES } from '@/terminal-theme'
import { errorMessage } from '@/errors'
import { ok, useApp } from '@/store'
import { IS_MAC } from '@/keys'
import { ConfirmDialog } from './confirm-dialog'
import { startTour } from '@/tour'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { RecoveryCodeCard } from './recovery'
import { updateHint, updateStatus } from './update'
import { requestInstall, useUpdate } from '@/update'

// Tela de configurações (SPEC I.ui): abre como aba. Tudo salva na hora, no cofre.

type Section = 'appearance' | 'security' | 'terminal' | 'connection' | 'data' | 'about'
const SECTIONS: Array<[Section, string, LucideIcon]> = [
  ['appearance', 'Aparência', SunMoon],
  ['security', 'Segurança', ShieldCheck],
  ['terminal', 'Terminal', SquareTerminal],
  ['connection', 'Conexão', Plug],
  ['data', 'Dados', Database],
  ['about', 'Sobre', Info]
]

export function SettingsView(): React.JSX.Element {
  const [section, setSection] = useState<Section>('appearance')
  return (
    <div className="flex min-w-0 flex-1">
      <nav aria-label="Seções" className="flex w-48 shrink-0 flex-col gap-0.5 border-r border-border/60 p-3">
        <h1 className="mb-2 flex items-center gap-2 px-2 text-sm font-semibold">
          <Settings className="size-4" strokeWidth={1.75} />
          Configurações
        </h1>
        {SECTIONS.map(([id, label, Icon]) => (
          <button
            key={id}
            aria-current={section === id ? 'page' : undefined}
            onClick={() => setSection(id)}
            className={cn(
              'flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors',
              section === id ? 'bg-accent/60 text-foreground' : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <Icon className="size-4" strokeWidth={1.75} />
            {label}
          </button>
        ))}
      </nav>
      <div className="min-w-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex max-w-2xl flex-col gap-8 p-8">
          {section === 'appearance' && <AppearanceSection />}
          {section === 'security' && <SecuritySection />}
          {section === 'terminal' && <TerminalSection />}
          {section === 'connection' && <ConnectionSection />}
          {section === 'data' && <DataSection />}
          {section === 'about' && <AboutSection />}
        </div>
      </div>
    </div>
  )
}

function Group({ icon: Icon, title, text, children }: { icon: LucideIcon; title: string; text?: string; children: React.ReactNode }): React.JSX.Element {
  return (
    <section className="flex flex-col gap-4">
      <header className="flex flex-col gap-1">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <Icon className="size-4" strokeWidth={1.75} />
          {title}
        </h2>
        {text && <p className="text-sm text-muted-foreground">{text}</p>}
      </header>
      <div className="flex flex-col divide-y divide-border/60 rounded-lg border border-border/60">{children}</div>
    </section>
  )
}

function Row({ icon: Icon, label, hint, children, htmlFor }: { icon: LucideIcon; label: string; hint?: string; children: React.ReactNode; htmlFor?: string }): React.JSX.Element {
  return (
    <div className="flex items-center gap-4 px-4 py-3">
      <Icon className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <Label htmlFor={htmlFor} className="text-sm font-medium">
          {label}
        </Label>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </div>
  )
}

export const APP_THEME_LABEL: Record<AppTheme, [string, LucideIcon, string]> = {
  system: ['Sistema', MonitorCog, 'Segue o modo claro/escuro do computador'],
  light: ['Claro', Sun, 'Sempre claro'],
  dark: ['Escuro', Moon, 'Sempre escuro']
}

function AppearanceSection(): React.JSX.Element {
  const theme = useApp((s) => s.appTheme)
  const setTheme = useApp((s) => s.setAppTheme)
  return (
    <>
    <Group icon={SunMoon} title="Tema do app" text="O tema do terminal é separado: escolha em Terminal.">
      <div role="radiogroup" aria-label="Tema do app" className="grid grid-cols-3 gap-3 p-4">
        {APP_THEMES.map((id) => {
          const [label, Icon, hint] = APP_THEME_LABEL[id]
          return (
            <button
              key={id}
              role="radio"
              aria-checked={theme === id}
              onClick={() => void setTheme(id)}
              className={cn(
                'flex flex-col items-start gap-2 rounded-md border p-3 text-left transition-colors',
                theme === id ? 'border-foreground' : 'border-border/60 hover:border-foreground/40'
              )}
            >
              <ThemeSwatch id={id} />
              <span className="flex items-center gap-1.5 text-sm font-medium">
                <Icon className={cn('size-4', theme !== id && 'text-muted-foreground')} strokeWidth={1.75} />
                {label}
              </span>
              <span className="text-xs leading-snug text-muted-foreground">{hint}</span>
            </button>
          )
        })}
      </div>
    </Group>
    <WindowGroup />
    </>
  )
}

// Fica em ui.json (main), não no cofre: vale já na abertura do app.
function WindowGroup(): React.JSX.Element {
  const [w, setW] = useState<WindowPrefs | null>(null)
  useEffect(() => void window.api.windowPrefs.get().then(setW), [])
  const set = (p: Partial<WindowPrefs>): void => void window.api.windowPrefs.set(p).then(setW)
  if (!w) return <></>
  return (
    <Group icon={AppWindow} title="Janela">
      <Row icon={PanelBottomClose} label="Fechar para a bandeja" hint={window.api.platform === 'linux' ? 'O X minimiza em vez de fechar; as sessões continuam abertas. O ícone na bandeja aparece se o seu ambiente suportar (KDE, ou GNOME com a extensão AppIndicator).' : 'O X esconde o app num ícone perto do relógio; as sessões continuam abertas. Para sair, use Sair no menu do ícone.'} htmlFor="s-tray">
        <Switch id="s-tray" checked={w.closeToTray} onCheckedChange={(v) => set({ closeToTray: v })} />
      </Row>
      <Row icon={Minimize2} label="Iniciar minimizado" hint={w.closeToTray ? 'Abre só na bandeja, sem mostrar a janela.' : 'Abre minimizado na barra de tarefas.'} htmlFor="s-min">
        <Switch id="s-min" checked={w.startMinimized} onCheckedChange={(v) => set({ startMinimized: v })} />
      </Row>
    </Group>
  )
}

// Miniatura da janela: claro, escuro ou metade de cada (sistema)
function ThemeSwatch({ id }: { id: AppTheme }): React.JSX.Element {
  const pane = (dark: boolean): React.JSX.Element => (
    <div className={cn('flex flex-1 gap-1 p-1.5', dark ? 'bg-zinc-950' : 'bg-white')}>
      <div className={cn('w-1/3 rounded-sm', dark ? 'bg-zinc-800' : 'bg-zinc-200')} />
      <div className="flex flex-1 flex-col gap-1">
        <div className={cn('h-1.5 w-3/4 rounded-full', dark ? 'bg-zinc-600' : 'bg-zinc-300')} />
        <div className={cn('h-1.5 w-1/2 rounded-full', dark ? 'bg-zinc-700' : 'bg-zinc-200')} />
      </div>
    </div>
  )
  return (
    <div className="flex h-14 w-full overflow-hidden rounded border border-border/60">
      {id === 'system' ? (
        <>
          {pane(false)}
          {pane(true)}
        </>
      ) : (
        pane(id === 'dark')
      )}
    </div>
  )
}

const lockLabel = (m: number): string =>
  m === 0 ? 'Nunca' : m < 60 ? `${m} ${m === 1 ? 'minuto' : 'minutos'}` : `${m / 60} ${m === 60 ? 'hora' : 'horas'}`

function SecuritySection(): React.JSX.Element {
  const prefs = useApp((s) => s.prefs)
  const setPrefs = useApp((s) => s.setPrefs)
  const info = useApp((s) => s.vaultInfo)
  const loadInfo = useApp((s) => s.loadInfo)
  useEffect(() => void loadInfo(), [loadInfo])

  async function setBio(on: boolean): Promise<void> {
    const r = await window.api.vault.setBio(on)
    if (!r.ok && r.error !== 'denied') toast.error(errorMessage(r.error))
    else if (r.ok) toast.success(on ? 'Touch ID ativado' : 'Touch ID desativado')
    await loadInfo()
  }

  return (
    <>
      <Group icon={Lock} title="Bloqueio" text="Trancar o cofre pede a senha mestra de novo. Terminais abertos continuam conectados.">
        <Row icon={Clock} label="Trancar após inatividade" hint="Tempo sem usar o app até trancar sozinho.">
          <Select value={String(prefs.autoLockMinutes)} onValueChange={(v) => void setPrefs({ autoLockMinutes: Number(v) })}>
            <SelectTrigger size="sm" className="w-36" aria-label="Trancar após inatividade">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {AUTO_LOCK_OPTIONS.map((m) => (
                <SelectItem key={m} value={String(m)}>
                  {lockLabel(m)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Row>
        <Row icon={MonitorOff} label="Trancar ao bloquear a tela" hint="Também ao suspender o computador." htmlFor="s-sleep">
          <Switch id="s-sleep" checked={prefs.lockOnSleep} onCheckedChange={(v) => void setPrefs({ lockOnSleep: v })} />
        </Row>
        {info.bioAvailable && (
          <Row icon={Fingerprint} label="Desbloquear com Touch ID" hint="A senha mestra continua valendo. Fica guardado no Keychain deste Mac." htmlFor="s-bio">
            <Switch id="s-bio" checked={info.bio} onCheckedChange={(v) => void setBio(v)} />
          </Row>
        )}
        <Row icon={Lock} label="Trancar agora">
          <Button variant="outline" size="sm" onClick={() => void window.api.vault.lock()}>
            <Lock strokeWidth={1.75} />
            Trancar
          </Button>
        </Row>
      </Group>
      <ChangePassword />
      <RecoveryGroup has={info.recovery} />
    </>
  )
}

function RecoveryGroup({ has }: { has: boolean }): React.JSX.Element {
  const loadInfo = useApp((s) => s.loadInfo)
  const [open, setOpen] = useState(false)
  const [pw, setPw] = useState('')
  const [code, setCode] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  function close(): void {
    setOpen(false)
    setPw('')
    setCode(null)
    setError('')
  }

  async function submit(e: React.FormEvent): Promise<void> {
    e.preventDefault()
    setBusy(true)
    const r = await window.api.vault.newRecovery(pw)
    setBusy(false)
    if (!r.ok) return setError(r.error === 'auth-failed' ? 'Senha mestra incorreta.' : errorMessage(r.error))
    setPw('')
    setError('')
    setCode(r.value)
    void loadInfo()
  }

  return (
    <Group icon={LifeBuoy} title="Chave de recuperação" text="Abre o cofre se você esquecer a senha mestra.">
      <Row
        icon={has ? ShieldCheck : ShieldAlert}
        label={has ? 'Configurada' : 'Não configurada'}
        hint={has ? 'Gerar outra invalida a anterior.' : 'Sem ela, esquecer a senha mestra significa perder o cofre.'}
      >
        <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
          <KeyRound strokeWidth={1.75} />
          {has ? 'Gerar nova chave' : 'Gerar chave'}
        </Button>
      </Row>
      <Dialog open={open} onOpenChange={(o) => !o && close()}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <LifeBuoy className="size-4" strokeWidth={1.75} />
              {code ? 'Nova chave de recuperação' : 'Gerar chave de recuperação'}
            </DialogTitle>
            <DialogDescription>
              {code
                ? 'Guarde num gerenciador de senhas ou anote em papel. Ela aparece só agora; a anterior deixou de valer.'
                : 'Confirme a senha mestra. A chave atual, se houver, deixa de valer.'}
            </DialogDescription>
          </DialogHeader>
          {code ? (
            <>
              <RecoveryCodeCard code={code} />
              <DialogFooter>
                <Button onClick={close}>
                  <Check strokeWidth={1.75} />
                  Guardei a chave
                </Button>
              </DialogFooter>
            </>
          ) : (
            <form onSubmit={submit} className="flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <Label htmlFor="rk-pw" className="flex items-center gap-1.5">
                  <KeyRound className="size-3.5 text-muted-foreground" strokeWidth={1.75} />
                  Senha mestra
                </Label>
                <Input id="rk-pw" type="password" autoFocus autoComplete="off" value={pw} onChange={(e) => setPw(e.target.value)} />
              </div>
              {error && (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}
              <DialogFooter>
                <Button type="button" variant="ghost" onClick={close}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={busy || !pw}>
                  {busy ? <Spinner /> : <KeyRound strokeWidth={1.75} />}
                  Gerar
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </Group>
  )
}

function ChangePassword(): React.JSX.Element {
  const [cur, setCur] = useState('')
  const [next, setNext] = useState('')
  const [next2, setNext2] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent): Promise<void> {
    e.preventDefault()
    if (next.length < MIN_PASSWORD) return setError(errorMessage('weak-password'))
    if (next !== next2) return setError('As senhas novas não conferem.')
    if (next === cur) return setError('A senha nova é igual à atual.')
    setError('')
    setBusy(true)
    const r = await window.api.vault.changePassword(cur, next)
    setBusy(false)
    if (!r.ok) return setError(r.error === 'auth-failed' ? 'Senha atual incorreta.' : errorMessage(r.error))
    setCur('')
    setNext('')
    setNext2('')
    toast.success('Senha mestra trocada', { description: 'Use a nova senha para destrancar o cofre.' })
  }

  const field = (id: string, label: string, v: string, set: (s: string) => void): React.JSX.Element => (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id} className="flex items-center gap-1.5">
        <KeyRound className="size-3.5 text-muted-foreground" strokeWidth={1.75} />
        {label}
      </Label>
      <Input id={id} type="password" autoComplete="off" value={v} onChange={(e) => set(e.target.value)} />
    </div>
  )

  return (
    <Group icon={KeyRound} title="Senha mestra" text="Só o acesso do cofre muda: a chave de recuperação e o Touch ID continuam valendo.">
      <form onSubmit={submit} className="flex flex-col gap-4 p-4">
        {field('cp-cur', 'Senha atual', cur, setCur)}
        <div className="grid grid-cols-2 gap-4">
          {field('cp-new', 'Nova senha', next, setNext)}
          {field('cp-new2', 'Confirmar nova senha', next2, setNext2)}
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="flex justify-end">
          <Button type="submit" size="sm" disabled={busy || !cur || !next || !next2}>
            {busy ? <Spinner /> : <Check strokeWidth={1.75} />}
            {busy ? 'Cifrando…' : 'Trocar senha'}
          </Button>
        </div>
      </form>
    </Group>
  )
}

const CURSORS: Array<[CursorStyle, string]> = [
  ['block', 'Bloco'],
  ['bar', 'Barra'],
  ['underline', 'Sublinhado']
]

// I.autocomplete: sugestões no terminal. Por conexão, desliga em Editar conexão.
function AutocompleteGroup(): React.JSX.Element {
  const a = useApp((s) => s.prefs.autocomplete)
  const setPrefs = useApp((s) => s.setPrefs)
  const set = (p: Partial<typeof a>): void => void setPrefs({ autocomplete: p })
  const [confirm, setConfirm] = useState(false)
  return (
    <Group
      icon={Sparkles}
      title="Autocompletar"
      text={`Sugere o resto do comando enquanto você digita. → aceita tudo, ${IS_MAC ? '⌥→' : 'Ctrl+→'} aceita uma palavra.`}
    >
      <Row icon={Sparkles} label="Sugerir comandos" hint="Desligue só para um servidor em Editar conexão." htmlFor="s-ac">
        <Switch id="s-ac" checked={a.enabled} onCheckedChange={(v) => set({ enabled: v })} />
      </Row>
      <Row icon={History} label="Lembrar comandos digitados" hint="Fica no cofre cifrado, por servidor. Linhas com cara de senha ou token, e as que começam com espaço, não são guardadas." htmlFor="s-ach">
        <Switch id="s-ach" checked={a.history} disabled={!a.enabled} onCheckedChange={(v) => set({ history: v })} />
      </Row>
      <Row icon={Server} label="Sugerir programas do servidor" hint="Lê a lista de programas instalados ao conectar." htmlFor="s-acc">
        <Switch id="s-acc" checked={a.serverCommands} disabled={!a.enabled} onCheckedChange={(v) => set({ serverCommands: v })} />
      </Row>
      <Row icon={Trash2} label="Limpar histórico" hint="Apaga os comandos lembrados de todos os servidores.">
        <Button variant="outline" size="sm" onClick={() => setConfirm(true)}>
          <Trash2 strokeWidth={1.75} />
          Limpar
        </Button>
      </Row>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Limpar histórico de comandos?"
        description="Os comandos lembrados de todos os servidores serão apagados do cofre. Snippets continuam."
        action="Limpar"
        onConfirm={async () => {
          setConfirm(false)
          if (await ok(window.api.ac.clear(null))) toast.success('Histórico apagado')
        }}
      />
    </Group>
  )
}

function TerminalSection(): React.JSX.Element {
  const t = useApp((s) => s.prefs.terminal)
  const setPrefs = useApp((s) => s.setPrefs)
  const set = (p: Partial<typeof t>): void => void setPrefs({ terminal: p })
  const isDefault = JSON.stringify(t) === JSON.stringify(DEFAULT_PREFS.terminal)

  return (
    <>
      <Group icon={Palette} title="Tema" text="Vale para todos os terminais, inclusive os já abertos.">
        <div role="radiogroup" aria-label="Tema do terminal" className="grid grid-cols-2 gap-3 p-4">
          {THEMES.map((id) => {
            const def = TERMINAL_THEMES[id]
            const th = def.theme
            return (
              <button
                key={id}
                role="radio"
                aria-checked={t.theme === id}
                onClick={() => set({ theme: id })}
                className={cn(
                  'flex flex-col gap-2 rounded-md border p-2 text-left transition-colors',
                  t.theme === id ? 'border-foreground' : 'border-border/60 hover:border-foreground/40'
                )}
              >
                <div className="flex h-14 flex-col justify-between rounded px-2.5 py-2 font-mono text-[11px]" style={{ background: th.background, color: th.foreground }}>
                  <span>
                    <span style={{ color: th.green }}>user@web</span>:<span style={{ color: th.blue }}>~</span>$ ls
                  </span>
                  <span className="flex gap-1">
                    {[th.red, th.green, th.yellow, th.blue, th.magenta, th.cyan].map((c, i) => (
                      <span key={i} className="size-2.5 rounded-full" style={{ background: c }} />
                    ))}
                  </span>
                </div>
                <span className="flex items-center gap-1.5 text-sm">
                  {t.theme === id && <Check className="size-3.5" strokeWidth={1.75} />}
                  {def.label}
                </span>
              </button>
            )
          })}
        </div>
      </Group>

      <Group icon={Type} title="Texto e cursor">
        <Row icon={Type} label="Fonte">
          <Select value={t.font} onValueChange={(v) => set({ font: v as typeof t.font })}>
            <SelectTrigger size="sm" className="w-44" aria-label="Fonte">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {FONTS.map((f) => (
                <SelectItem key={f} value={f}>
                  <span style={{ fontFamily: TERMINAL_FONTS[f].stack }}>{TERMINAL_FONTS[f].label}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Row>
        <Row icon={ALargeSmall} label="Tamanho">
          <div className="flex w-44 items-center gap-3">
            <Slider aria-label="Tamanho da fonte" min={10} max={24} step={1} value={[t.fontSize]} onValueChange={([v]) => set({ fontSize: v })} />
            <span className="w-8 text-right text-xs text-muted-foreground tabular-nums">{t.fontSize}px</span>
          </div>
        </Row>
        <Row icon={UnfoldVertical} label="Altura da linha">
          <div className="flex w-44 items-center gap-3">
            <Slider aria-label="Altura da linha" min={1} max={1.6} step={0.05} value={[t.lineHeight]} onValueChange={([v]) => set({ lineHeight: v })} />
            <span className="w-8 text-right text-xs text-muted-foreground tabular-nums">{t.lineHeight.toFixed(2)}</span>
          </div>
        </Row>
        <Row icon={TextCursor} label="Cursor">
          <div role="radiogroup" aria-label="Formato do cursor" className="flex rounded-md border border-border/60 p-0.5">
            {CURSORS.map(([c, label]) => (
              <button
                key={c}
                role="radio"
                aria-checked={t.cursorStyle === c}
                onClick={() => set({ cursorStyle: c })}
                className={cn(
                  'rounded px-2.5 py-1 text-xs transition-colors',
                  t.cursorStyle === c ? 'bg-accent text-foreground' : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </Row>
        <Row icon={Zap} label="Cursor piscando" htmlFor="s-blink">
          <Switch id="s-blink" checked={t.cursorBlink} onCheckedChange={(v) => set({ cursorBlink: v })} />
        </Row>
        {window.api.platform !== 'darwin' && (
          <Row icon={ClipboardPaste} label="Ctrl+V cola" hint="Desligado, Ctrl+V vai para o servidor (útil no vim). Ctrl+Shift+V e o clique direito sempre colam." htmlFor="s-ctrlv">
            <Switch id="s-ctrlv" checked={t.ctrlVPaste} onCheckedChange={(v) => set({ ctrlVPaste: v })} />
          </Row>
        )}
      </Group>

      <AutocompleteGroup />

      <Preview />

      <div className="flex justify-end">
        <Button variant="ghost" size="sm" disabled={isDefault} onClick={() => set(DEFAULT_PREFS.terminal)}>
          <RotateCcw strokeWidth={1.75} />
          Restaurar padrão
        </Button>
      </div>
    </>
  )
}

// Prévia em HTML (não abre um xterm só p/ isso)
function Preview(): React.JSX.Element {
  const t = useApp((s) => s.prefs.terminal)
  const th = TERMINAL_THEMES[t.theme].theme
  const cursor =
    t.cursorStyle === 'block'
      ? { background: th.cursor, color: th.cursorAccent }
      : t.cursorStyle === 'bar'
        ? { boxShadow: `inset 2px 0 0 ${th.cursor}` }
        : { boxShadow: `inset 0 -2px 0 ${th.cursor}` }
  return (
    <section aria-label="Prévia do terminal" className="overflow-hidden rounded-lg border border-border/60">
      <pre
        className="m-0 overflow-hidden px-4 py-3"
        style={{ background: th.background, color: th.foreground, fontFamily: TERMINAL_FONTS[t.font].stack, fontSize: t.fontSize, lineHeight: t.lineHeight }}
      >
        <span style={{ color: th.green }}>deploy@web-01</span>:<span style={{ color: th.blue }}>~/app</span>$ git pull{'\n'}
        Already up to date.{'\n'}
        <span style={{ color: th.green }}>deploy@web-01</span>:<span style={{ color: th.blue }}>~/app</span>$ systemctl status nginx{'\n'}
        <span style={{ color: th.green }}>●</span> nginx.service - <span style={{ color: th.yellow }}>active (running)</span>
        {'\n'}
        <span style={{ color: th.red }}>error</span> <span style={{ color: th.brightBlack }}>2 warnings ignored</span>
        {'\n'}
        <span style={{ color: th.green }}>deploy@web-01</span>:<span style={{ color: th.blue }}>~/app</span>${' '}
        <span className={cn(t.cursorBlink && 'animate-pulse')} style={cursor}>
          {' '}
        </span>
      </pre>
    </section>
  )
}

function Choice({ label, value, options, fmt, onChange }: { label: string; value: number; options: number[]; fmt: (n: number) => string; onChange: (n: number) => void }): React.JSX.Element {
  return (
    <Select value={String(value)} onValueChange={(v) => onChange(Number(v))}>
      <SelectTrigger size="sm" className="w-40" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((n) => (
          <SelectItem key={n} value={String(n)}>
            {fmt(n)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

const secs = (n: number): string => (n < 60 ? `${n} segundos` : `${n / 60} ${n === 60 ? 'minuto' : 'minutos'}`)

function ConnectionSection(): React.JSX.Element {
  const s = useApp((x) => x.prefs.ssh)
  const setPrefs = useApp((x) => x.setPrefs)
  const set = (p: Partial<SshPrefs>): void => void setPrefs({ ssh: p })
  const drop = s.keepaliveSec * s.keepaliveMax
  return (
    <Group icon={Plug} title="Conexão SSH" text="Vale para as próximas conexões. Terminais já abertos mantêm o valor de quando conectaram.">
      <Row icon={Timer} label="Tempo para conectar" hint="Quanto esperar o servidor responder antes de desistir.">
        <Choice label="Tempo para conectar" value={s.connectTimeoutSec} options={CONNECT_TIMEOUT_OPTIONS} fmt={secs} onChange={(v) => set({ connectTimeoutSec: v })} />
      </Row>
      <Row icon={HeartPulse} label="Manter conexão viva" hint="Envia um sinal periódico para o roteador e o servidor não derrubarem a sessão parada.">
        <Choice label="Manter conexão viva" value={s.keepaliveSec} options={KEEPALIVE_OPTIONS} fmt={(n) => (n === 0 ? 'Desligado' : `A cada ${secs(n)}`)} onChange={(v) => set({ keepaliveSec: v })} />
      </Row>
      <Row
        icon={Unplug}
        label="Desconectar após falhas"
        hint={s.keepaliveSec ? `Sem resposta por cerca de ${secs(drop)}, a sessão é encerrada.` : 'Só vale com o sinal ligado.'}
      >
        <Choice label="Desconectar após falhas" value={s.keepaliveMax} options={KEEPALIVE_MAX_OPTIONS} fmt={(n) => `${n} sem resposta`} onChange={(v) => set({ keepaliveMax: v })} />
      </Row>
    </Group>
  )
}

function DataSection(): React.JSX.Element {
  const openDialog = useApp((s) => s.openDialog)
  const count = useApp((s) => s.connections.length)
  return (
    <Group icon={Database} title="Dados" text={`${count} ${count === 1 ? 'conexão salva' : 'conexões salvas'} no cofre deste computador.`}>
      <Row icon={HardDriveUpload} label="Exportar" hint="Arquivo .clientssh cifrado, para levar a outro computador.">
        <Button variant="outline" size="sm" onClick={() => openDialog('export')}>
          <HardDriveUpload strokeWidth={1.75} />
          Exportar
        </Button>
      </Row>
      <Row icon={HardDriveDownload} label="Importar" hint="Trazer conexões de um arquivo .clientssh.">
        <Button variant="outline" size="sm" onClick={() => openDialog('import')}>
          <HardDriveDownload strokeWidth={1.75} />
          Importar
        </Button>
      </Row>
      <Row icon={FileInput} label="Importar ~/.ssh/config" hint="Escolha quais hosts do seu config viram conexões.">
        <Button variant="outline" size="sm" onClick={() => openDialog('ssh-import')}>
          <FileInput strokeWidth={1.75} />
          Importar
        </Button>
      </Row>
    </Group>
  )
}

function UpdatesGroup(): React.JSX.Element | null {
  const s = useUpdate((x) => x.s)
  if (!s) return null
  const Icon = s.phase === 'error' ? TriangleAlert : s.phase === 'none' ? CircleCheck : CloudDownload
  return (
    <Group icon={CloudDownload} title="Atualizações" text={`ClientSSH ${s.current}`}>
      <Row icon={Icon} label={updateStatus(s)} hint={s.mode === 'off' ? undefined : updateHint(s)}>
        {s.phase === 'ready' ? (
          <Button size="sm" onClick={requestInstall}>
            <RotateCw strokeWidth={1.75} />
            Reiniciar e atualizar
          </Button>
        ) : s.phase === 'available' && s.mode === 'manual' ? (
          <Button size="sm" onClick={() => void window.api.update.download()}>
            <Download strokeWidth={1.75} />
            Baixar
          </Button>
        ) : s.phase === 'downloading' ? (
          <Spinner className="text-muted-foreground" />
        ) : (
          <Button variant="outline" size="sm" disabled={s.mode === 'off' || s.phase === 'checking'} onClick={() => void window.api.update.check()}>
            {s.phase === 'checking' ? <Spinner /> : <RefreshCw strokeWidth={1.75} />}
            Procurar agora
          </Button>
        )}
      </Row>
      {s.mode !== 'off' && (
        <Row icon={RefreshCw} label="Procurar sozinho" hint="Ao abrir o app e a cada 6 horas. Só consulta github.com." htmlFor="s-upd">
          <Switch id="s-upd" checked={s.autoCheck} onCheckedChange={(v) => void window.api.update.setAuto(v)} />
        </Row>
      )}
    </Group>
  )
}


function AboutSection(): React.JSX.Element {
  const [info, setInfo] = useState<Awaited<ReturnType<typeof window.api.appInfo>> | null>(null)
  useEffect(() => void window.api.appInfo().then(setInfo), [])
  return (
    <>
      <div className="flex items-center gap-3">
        <BrandSymbol size={40} />
        <Wordmark className="text-2xl" />
      </div>
      <Group icon={Info} title="ClientSSH" text="Cliente SSH, SFTP e SCP para o seu computador.">
        {(
          [
            ['Versão', info?.version],
            ['Electron', info?.electron],
            ['Chromium', info?.chrome],
            ['Node', info?.node]
          ] as const
        ).map(([k, v]) => (
          <div key={k} className="flex items-center justify-between px-4 py-2.5 text-sm">
            <span className="text-muted-foreground">{k}</span>
            <span className="font-mono text-xs">{v ?? '…'}</span>
          </div>
        ))}
        <div className="flex items-center justify-between px-4 py-2.5 text-sm">
          <span className="text-muted-foreground">Criado por</span>
          <span>Pedro Araujo · código aberto, Apache-2.0</span>
        </div>
        <Row icon={FolderGit2} label="Código-fonte" hint="github.com/eupsa/ClientSSH">
          <Button variant="outline" size="sm" onClick={() => window.api.openExternal('https://github.com/eupsa/ClientSSH')}>
            <ExternalLink strokeWidth={1.75} />
            Abrir no GitHub
          </Button>
        </Row>
      </Group>
      <UpdatesGroup />
      <Group icon={Compass} title="Tour guiado" text="Mostra onde fica cada coisa no app. Leva um minuto.">
        <Row icon={Compass} label="Fazer o tour de novo">
          <Button variant="outline" size="sm" onClick={startTour}>
            <Compass strokeWidth={1.75} />
            Começar tour
          </Button>
        </Row>
      </Group>
    </>
  )
}
