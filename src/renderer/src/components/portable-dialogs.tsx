import { useEffect, useState } from 'react'
import {
  CalendarClock,
  CopyPlus,
  FileLock,
  Fingerprint,
  Folder,
  FolderOpen,
  HardDriveDownload,
  HardDriveUpload,
  KeyRound,
  Loader2,
  LockKeyhole,
  LockKeyholeOpen,
  Replace,
  Server,
  TriangleAlert,
  type LucideIcon
} from 'lucide-react'
import { cn } from 'cn'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { MIN_PASSWORD, type ImportMode, type ImportSummary } from '../../../shared/vault'
import { errorMessage } from '@/errors'
import { useApp } from '@/store'

// Exportar/importar .clientssh (SPEC I.export, V8, V9). A senha daqui é só do arquivo.

function Note({ icon: Icon, children, warn }: { icon: LucideIcon; children: React.ReactNode; warn?: boolean }): React.JSX.Element {
  return (
    <p className={cn('flex gap-2 text-xs leading-relaxed', warn ? 'text-amber-600 dark:text-amber-400' : 'text-muted-foreground')}>
      <Icon className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.75} />
      <span>{children}</span>
    </p>
  )
}

function PasswordField({
  id,
  label,
  value,
  onChange,
  autoFocus
}: {
  id: string
  label: string
  value: string
  onChange: (v: string) => void
  autoFocus?: boolean
}): React.JSX.Element {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id} className="flex items-center gap-1.5">
        <KeyRound className="size-3.5 text-muted-foreground" strokeWidth={1.75} />
        {label}
      </Label>
      <Input id={id} type="password" autoComplete="off" autoFocus={autoFocus} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  )
}

export function ExportDialog({ open, onClose }: { open: boolean; onClose: () => void }): React.JSX.Element {
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const count = useApp((s) => s.connections.length)

  useEffect(() => {
    if (!open) return
    setPw('')
    setPw2('')
    setError('')
  }, [open])

  async function submit(e: React.FormEvent): Promise<void> {
    e.preventDefault()
    if (pw.length < MIN_PASSWORD) return setError(errorMessage('weak-password'))
    if (pw !== pw2) return setError('As senhas não conferem.')
    setError('')
    setBusy(true)
    const r = await window.api.io.export(pw)
    setBusy(false)
    if (!r.ok) return setError(errorMessage(r.error))
    if (r.value === null) return // cancelou o "salvar como"
    toast.success('Conexões exportadas', { description: r.value })
    onClose()
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="flex flex-col gap-5">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <HardDriveUpload className="size-4" strokeWidth={1.75} />
              Exportar conexões
            </DialogTitle>
            <DialogDescription>
              Gera um arquivo <span className="font-mono text-foreground">.clientssh</span> com{' '}
              {count === 1 ? 'a conexão salva' : `as ${count} conexões salvas`}, senhas, chaves privadas, grupos e chaves de
              servidor. Use para levar tudo para outro computador.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-2">
            <Note icon={LockKeyhole}>
              O arquivo é cifrado com uma senha só desta exportação. Pode ser diferente da senha mestra.
            </Note>
            <Note icon={TriangleAlert} warn>
              Quem tiver o arquivo e a senha consegue entrar nos seus servidores. Guarde os dois com cuidado e em lugares
              separados.
            </Note>
          </div>

          <PasswordField id="x-pw" label="Senha do arquivo" value={pw} onChange={setPw} autoFocus />
          <PasswordField id="x-pw2" label="Confirmar senha" value={pw2} onChange={setPw2} />
          {error && (
            <p role="alert" className="-mt-2 text-sm text-destructive">
              {error}
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={busy || !pw || !count}>
              {busy ? <Loader2 className="animate-spin" /> : <HardDriveUpload strokeWidth={1.75} />}
              {busy ? 'Cifrando…' : 'Exportar'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

const MODES: Array<{ mode: ImportMode; Icon: LucideIcon; title: string; text: string }> = [
  {
    mode: 'merge',
    Icon: CopyPlus,
    title: 'Mesclar',
    text: 'Itens repetidos entram como cópia. Nada que já está neste computador muda.'
  },
  {
    mode: 'replace',
    Icon: Replace,
    title: 'Substituir',
    text: 'Itens repetidos são sobrescritos pelos do arquivo, inclusive as chaves de servidor confiadas.'
  }
]

export function ImportDialog({ open, onClose }: { open: boolean; onClose: () => void }): React.JSX.Element {
  const refresh = useApp((s) => s.refresh)
  const [file, setFile] = useState<string | null>(null)
  const [pw, setPw] = useState('')
  const [summary, setSummary] = useState<ImportSummary | null>(null)
  const [mode, setMode] = useState<ImportMode>('merge')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setFile(null)
    setPw('')
    setSummary(null)
    setMode('merge')
    setError('')
  }, [open])

  function close(): void {
    void window.api.io.cancelImport()
    onClose()
  }

  async function pick(): Promise<void> {
    setError('')
    const r = await window.api.io.pickImport()
    if (!r.ok) return setError(errorMessage(r.error))
    if (r.value === null) return
    setFile(r.value)
    setSummary(null)
    setPw('')
  }

  async function submit(e: React.FormEvent): Promise<void> {
    e.preventDefault()
    setError('')
    setBusy(true)
    if (!summary) {
      const r = await window.api.io.previewImport(pw)
      setBusy(false)
      setPw('')
      if (!r.ok) return setError(r.error === 'auth-failed' ? 'Senha incorreta para este arquivo.' : errorMessage(r.error))
      return setSummary(r.value)
    }
    const r = await window.api.io.applyImport(mode)
    setBusy(false)
    if (!r.ok) return setError(errorMessage(r.error))
    toast.success(r.value === 1 ? '1 conexão importada' : `${r.value} conexões importadas`)
    onClose()
    await refresh()
  }

  const when = summary?.exportedAt ? new Date(summary.exportedAt).toLocaleString('pt-BR', { dateStyle: 'long', timeStyle: 'short' }) : null

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="flex flex-col gap-5">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <HardDriveDownload className="size-4" strokeWidth={1.75} />
              Importar conexões
            </DialogTitle>
            <DialogDescription>
              Abra um arquivo <span className="font-mono text-foreground">.clientssh</span> exportado de outro computador.
              Nada muda no seu cofre até você confirmar.
            </DialogDescription>
          </DialogHeader>

          <div className="flex items-center gap-3 rounded-md border border-border/60 px-3 py-2">
            <FileLock className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
            <span className={cn('min-w-0 flex-1 truncate text-sm', !file && 'text-muted-foreground')}>
              {file ?? 'Nenhum arquivo escolhido'}
            </span>
            <Button type="button" variant="ghost" size="sm" onClick={() => void pick()}>
              <FolderOpen strokeWidth={1.75} />
              {file ? 'Trocar' : 'Escolher…'}
            </Button>
          </div>

          {file && !summary && (
            <PasswordField id="i-pw" label="Senha do arquivo" value={pw} onChange={setPw} autoFocus />
          )}

          {summary && (
            <>
              <ul className="grid grid-cols-3 gap-2 text-center">
                {(
                  [
                    [Server, summary.connections, summary.connections === 1 ? 'conexão' : 'conexões'],
                    [Folder, summary.groups, summary.groups === 1 ? 'grupo' : 'grupos'],
                    [Fingerprint, summary.knownHosts, summary.knownHosts === 1 ? 'chave de servidor' : 'chaves de servidor']
                  ] as const
                ).map(([Icon, n, label]) => (
                  <li key={label} className="flex flex-col items-center gap-1 rounded-md border border-border/60 py-3">
                    <Icon className="size-4 text-muted-foreground" strokeWidth={1.75} />
                    <span className="text-lg font-semibold tabular-nums">{n}</span>
                    <span className="text-xs text-muted-foreground">{label}</span>
                  </li>
                ))}
              </ul>
              {when && <Note icon={CalendarClock}>Exportado em {when}.</Note>}

              {summary.conflicts > 0 && (
                <div className="flex flex-col gap-2">
                  <Note icon={TriangleAlert} warn>
                    {summary.conflicts === 1 ? '1 item já existe' : `${summary.conflicts} itens já existem`} neste computador.
                    O que fazer?
                  </Note>
                  <div role="radiogroup" aria-label="Itens repetidos" className="grid grid-cols-2 gap-2">
                    {MODES.map(({ mode: m, Icon, title, text }) => (
                      <button
                        key={m}
                        type="button"
                        role="radio"
                        aria-checked={mode === m}
                        onClick={() => setMode(m)}
                        className={cn(
                          'flex flex-col gap-1 rounded-md border px-3 py-2 text-left transition-colors',
                          mode === m ? 'border-foreground' : 'border-border/60 hover:border-foreground/40'
                        )}
                      >
                        <span className="flex items-center gap-1.5 text-sm font-medium">
                          <Icon className={cn('size-3.5', mode !== m && 'text-muted-foreground')} strokeWidth={1.75} />
                          {title}
                        </span>
                        <span className="text-xs leading-snug text-muted-foreground">{text}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {error && (
            <p role="alert" className="-mt-2 text-sm text-destructive">
              {error}
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={close}>
              Cancelar
            </Button>
            {summary ? (
              <Button type="submit" disabled={busy}>
                {busy ? <Loader2 className="animate-spin" /> : <HardDriveDownload strokeWidth={1.75} />}
                Importar
              </Button>
            ) : (
              <Button type="submit" disabled={busy || !file || !pw}>
                {busy ? <Loader2 className="animate-spin" /> : <LockKeyholeOpen strokeWidth={1.75} />}
                {busy ? 'Abrindo…' : 'Abrir arquivo'}
              </Button>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
