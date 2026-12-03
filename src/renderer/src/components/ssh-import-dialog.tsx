import { useEffect, useState } from 'react'
import { Check, FileInput, KeyRound, Loader2, LockKeyhole, TriangleAlert } from 'lucide-react'
import { cn } from 'cn'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { SshImportHost, SshImportPreview } from '../../../shared/vault'
import { call, useApp } from '@/store'

const AUTH: Record<SshImportHost['auth'], { label: string; Icon: typeof KeyRound }> = {
  key: { label: 'chave', Icon: KeyRound },
  'key-locked': { label: 'chave com senha: informe a frase-senha depois', Icon: LockKeyhole },
  password: { label: 'sem chave: defina a senha depois', Icon: TriangleAlert }
}

export function SshImportDialog({
  open,
  onClose,
  onImported
}: {
  open: boolean
  onClose: () => void
  onImported?: () => void
}): React.JSX.Element {
  const refresh = useApp((s) => s.refresh)
  const [data, setData] = useState<SshImportPreview | null>(null)
  const [missing, setMissing] = useState(false)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setData(null)
    setMissing(false)
    void window.api.sshcfg.preview().then((r) => {
      if (!r.ok) {
        if (r.error === 'not-found') setMissing(true)
        else void call(Promise.resolve(r)).then(onClose)
        return
      }
      setData(r.value)
      setPicked(new Set(r.value.hosts.filter((h) => !h.exists).map((h) => h.alias)))
    })
  }, [open, onClose])

  function toggle(alias: string): void {
    const next = new Set(picked)
    if (next.has(alias)) next.delete(alias)
    else next.add(alias)
    setPicked(next)
  }

  async function submit(): Promise<void> {
    setBusy(true)
    const n = await call(window.api.sshcfg.import([...picked]))
    setBusy(false)
    if (n === undefined) return
    toast.success(n === 1 ? '1 conexão importada' : `${n} conexões importadas`)
    onClose()
    onImported?.()
    await refresh()
  }

  const hosts = data?.hosts ?? []
  const all = hosts.length > 0 && picked.size === hosts.length

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileInput className="size-4" strokeWidth={1.75} />
            Importar ~/.ssh/config
          </DialogTitle>
          <DialogDescription>
            Escolha os hosts. Chaves privadas são copiadas para o cofre cifrado.
          </DialogDescription>
        </DialogHeader>

        {missing ? (
          <p className="py-6 text-center text-sm text-muted-foreground">Arquivo ~/.ssh/config não encontrado.</p>
        ) : !data ? (
          <div className="flex justify-center py-8 text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
          </div>
        ) : hosts.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">Nenhum host sem curinga no arquivo.</p>
        ) : (
          <div className="flex min-h-0 flex-col gap-2">
            <label className="flex items-center gap-2 px-1 text-xs text-muted-foreground">
              <Checkbox
                checked={all ? true : picked.size ? 'indeterminate' : false}
                onCheckedChange={() => setPicked(all ? new Set() : new Set(hosts.map((h) => h.alias)))}
              />
              {picked.size} de {hosts.length} selecionados
            </label>
            <ul className="max-h-80 overflow-y-auto rounded-md border border-border/60">
              {hosts.map((h) => {
                const { label, Icon } = AUTH[h.auth]
                return (
                  <li key={h.alias}>
                    <label className="flex cursor-pointer items-start gap-3 px-3 py-2 hover:bg-accent/40">
                      <Checkbox checked={picked.has(h.alias)} onCheckedChange={() => toggle(h.alias)} className="mt-0.5" />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-sm">{h.alias}</span>
                        <span className="truncate font-mono text-xs text-muted-foreground">
                          {h.username}@{h.host}
                          {h.port !== 22 && `:${h.port}`}
                        </span>
                        <span
                          className={cn(
                            'mt-0.5 flex items-center gap-1 text-xs',
                            h.auth === 'key' ? 'text-muted-foreground' : 'text-amber-600 dark:text-amber-400'
                          )}
                        >
                          <Icon className="size-3" strokeWidth={1.75} />
                          {label}
                        </span>
                      </span>
                      {h.exists && (
                        <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                          <Check className="size-3" strokeWidth={1.75} />
                          já existe
                        </span>
                      )}
                    </label>
                  </li>
                )
              })}
            </ul>
            {(data.skipped.include || data.skipped.match) && (
              <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
                <TriangleAlert className="mt-0.5 size-3 shrink-0" strokeWidth={1.75} />
                {data.skipped.include && data.skipped.match
                  ? 'Include e Match não são lidos'
                  : `${data.skipped.include ? 'Include' : 'Match'} não é lido`}{' '}
                nesta versão; hosts definidos só ali ficam de fora.
              </p>
            )}
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button onClick={() => void submit()} disabled={!picked.size || busy || !data}>
            {busy ? <Loader2 className="animate-spin" /> : <FileInput strokeWidth={1.75} />}
            Importar{picked.size ? ` ${picked.size}` : ''}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
