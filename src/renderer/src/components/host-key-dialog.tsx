import { useEffect, useState } from 'react'
import { ShieldAlert, ShieldCheck, ShieldQuestion } from 'lucide-react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from '@/components/ui/alert-dialog'
import type { HostKeyPrompt } from '../../../shared/ssh'

// V7: confirmação de chave do servidor. Fila p/ várias abas conectando ao mesmo tempo.
export function HostKeyDialog(): React.JSX.Element {
  const [queue, setQueue] = useState<HostKeyPrompt[]>([])
  const p = queue[0]

  useEffect(() => window.api.ssh.onHostKey((x) => setQueue((q) => [...q, x])), [])

  function answer(ok: boolean): void {
    if (!p) return
    window.api.ssh.answerHostKey(p.sessionId, ok)
    setQueue((q) => q.slice(1))
  }

  const changed = !!p?.previous
  const Icon = changed ? ShieldAlert : ShieldQuestion

  return (
    <AlertDialog open={!!p} onOpenChange={(o) => !o && answer(false)}>
      <AlertDialogContent className="sm:max-w-lg">
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <Icon className={changed ? 'size-5 text-destructive' : 'size-5 text-muted-foreground'} strokeWidth={1.75} />
            {changed ? 'A chave do servidor mudou!' : 'Servidor desconhecido'}
          </AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="flex flex-col gap-3 text-sm">
              {changed ? (
                <p className="text-destructive">
                  A chave de <b>{p?.host}:{p?.port}</b> é diferente da que foi salva. Isso pode ser uma
                  reinstalação do servidor ou um ataque (alguém interceptando a conexão). Só continue se você
                  tiver certeza de que o servidor mudou.
                </p>
              ) : (
                <p>
                  É a primeira conexão com <b>{p?.host}:{p?.port}</b>. Confira se o fingerprint abaixo é o do
                  servidor antes de confiar.
                </p>
              )}
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 rounded-md border border-border p-3 font-mono text-xs">
                <dt className="text-muted-foreground">tipo</dt>
                <dd>{p?.keyType}</dd>
                {changed && (
                  <>
                    <dt className="text-muted-foreground">antes</dt>
                    <dd className="break-all line-through opacity-70">{p?.previous}</dd>
                  </>
                )}
                <dt className="text-muted-foreground">{changed ? 'agora' : 'chave'}</dt>
                <dd className="break-all text-foreground">{p?.fingerprint}</dd>
              </dl>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel autoFocus>Cancelar conexão</AlertDialogCancel>
          <AlertDialogAction variant={changed ? 'destructive' : 'default'} onClick={() => answer(true)}>
            {changed ? <ShieldAlert strokeWidth={1.75} /> : <ShieldCheck strokeWidth={1.75} />}
            {changed ? 'Substituir chave e conectar' : 'Confiar e conectar'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
