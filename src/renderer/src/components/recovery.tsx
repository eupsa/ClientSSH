import { useState } from 'react'
import { ArrowLeft, Check, ChevronRight, Copy, KeyRound, LifeBuoy, Loader2, RotateCcw, Trash2, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { MIN_PASSWORD } from '../../../shared/vault'
import { errorMessage } from '@/errors'
import { useApp } from '@/store'

// Chave de recuperação (SPEC I.recovery) e "Esqueci a senha" (I.reset).

export function RecoveryCodeCard({ code }: { code: string }): React.JSX.Element {
  const [copied, setCopied] = useState(false)
  async function copy(): Promise<void> {
    await navigator.clipboard.writeText(code)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border border-border/60 px-4 py-5">
      <code className="select-all text-center font-mono text-lg tracking-wider">{code}</code>
      <Button type="button" variant="outline" size="sm" onClick={() => void copy()}>
        {copied ? <Check strokeWidth={1.75} /> : <Copy strokeWidth={1.75} />}
        {copied ? 'Copiada' : 'Copiar'}
      </Button>
    </div>
  )
}

type Mode = 'choose' | 'recover' | 'reset'

export function ForgotDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }): React.JSX.Element {
  const hasRecovery = useApp((s) => s.vaultInfo.recovery)
  const [mode, setMode] = useState<Mode>('choose')
  const close = (o: boolean): void => {
    onOpenChange(o)
    if (!o) setMode('choose')
  }
  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-md">
        {mode === 'choose' && (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <LifeBuoy className="size-4" strokeWidth={1.75} />
                Esqueci a senha mestra
              </DialogTitle>
              <DialogDescription>
                A senha mestra não fica gravada em lugar nenhum, então o app não consegue mostrá-la nem redefini-la sozinho.
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-2">
              <Option
                Icon={KeyRound}
                title="Usar a chave de recuperação"
                text={
                  hasRecovery
                    ? 'A chave mostrada quando você criou o cofre. Abre o cofre e você escolhe uma senha nova.'
                    : 'Este cofre não tem chave de recuperação (foi criado antes dela existir).'
                }
                disabled={!hasRecovery}
                onClick={() => setMode('recover')}
              />
              <Option
                Icon={RotateCcw}
                title="Começar do zero"
                text="Cria um cofre novo e vazio. Dá para trazer conexões de um backup .clientssh ou do ~/.ssh/config."
                onClick={() => setMode('reset')}
              />
            </div>
          </>
        )}
        {mode === 'recover' && <Recover back={() => setMode('choose')} done={() => close(false)} />}
        {mode === 'reset' && <Reset back={() => setMode('choose')} done={() => close(false)} />}
      </DialogContent>
    </Dialog>
  )
}

function Option({ Icon, title, text, onClick, disabled }: { Icon: typeof KeyRound; title: string; text: string; onClick: () => void; disabled?: boolean }): React.JSX.Element {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="group flex items-center gap-3 rounded-lg border border-border/60 px-4 py-3 text-left transition-colors enabled:hover:border-foreground/40 disabled:opacity-50"
    >
      <Icon className="size-5 shrink-0 text-muted-foreground group-enabled:group-hover:text-foreground" strokeWidth={1.5} />
      <span className="flex flex-1 flex-col gap-0.5">
        <span className="text-sm font-medium">{title}</span>
        <span className="text-xs text-muted-foreground">{text}</span>
      </span>
      {!disabled && <ChevronRight className="size-4 text-muted-foreground" strokeWidth={1.5} />}
    </button>
  )
}

function Field({ id, label, ...p }: { id: string; label: string } & React.ComponentProps<typeof Input>): React.JSX.Element {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id} className="flex items-center gap-1.5">
        <KeyRound className="size-3.5 text-muted-foreground" strokeWidth={1.75} />
        {label}
      </Label>
      <Input id={id} {...p} />
    </div>
  )
}

function Recover({ back, done }: { back: () => void; done: () => void }): React.JSX.Element {
  const unlocked = useApp((s) => s.unlocked)
  const [code, setCode] = useState('')
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent): Promise<void> {
    e.preventDefault()
    if (pw.length < MIN_PASSWORD) return setError(errorMessage('weak-password'))
    if (pw !== pw2) return setError('As senhas não conferem.')
    setError('')
    setBusy(true)
    const r = await window.api.vault.recover(code, pw)
    setBusy(false)
    if (!r.ok) return setError(r.error === 'auth-failed' ? 'Chave de recuperação incorreta.' : errorMessage(r.error))
    done()
    toast.success('Senha mestra redefinida', { description: 'A chave de recuperação continua valendo.' })
    await unlocked()
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <KeyRound className="size-4" strokeWidth={1.75} />
          Usar a chave de recuperação
        </DialogTitle>
        <DialogDescription>Digite a chave e escolha a nova senha mestra.</DialogDescription>
      </DialogHeader>
      <Field
        id="rc-code"
        label="Chave de recuperação"
        autoFocus
        spellCheck={false}
        autoComplete="off"
        placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX"
        className="font-mono uppercase"
        value={code}
        onChange={(e) => setCode(e.target.value)}
      />
      <div className="grid grid-cols-2 gap-4">
        <Field id="rc-pw" label="Nova senha" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
        <Field id="rc-pw2" label="Confirmar" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={back} className="mr-auto">
          <ArrowLeft strokeWidth={1.75} /> Voltar
        </Button>
        <Button type="submit" disabled={busy || !code || !pw}>
          {busy ? <Loader2 className="animate-spin" /> : <Check strokeWidth={1.75} />}
          Redefinir senha
        </Button>
      </DialogFooter>
    </form>
  )
}

function Reset({ back, done }: { back: () => void; done: () => void }): React.JSX.Element {
  const wasReset = useApp((s) => s.wasReset)
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const ok = typed.trim().toUpperCase() === 'APAGAR'

  async function submit(e: React.FormEvent): Promise<void> {
    e.preventDefault()
    if (!ok) return
    setBusy(true)
    const r = await window.api.vault.reset('APAGAR')
    setBusy(false)
    if (!r.ok) return void toast.error(errorMessage(r.error))
    done()
    wasReset()
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2 text-destructive">
          <TriangleAlert className="size-4" strokeWidth={1.75} />
          Começar do zero
        </DialogTitle>
        <DialogDescription>
          As conexões, senhas, chaves privadas e servidores conhecidos deste cofre deixam de aparecer no app. Terminais
          abertos continuam conectados.
        </DialogDescription>
      </DialogHeader>
      <p className="text-xs text-muted-foreground">
        O arquivo cifrado antigo não é apagado: fica guardado na pasta do app com o nome <code>vault.bin.…old</code>, caso
        você lembre a senha depois.
      </p>
      <Field
        id="reset-confirm"
        label='Digite "APAGAR" para confirmar'
        autoFocus
        autoComplete="off"
        spellCheck={false}
        value={typed}
        onChange={(e) => setTyped(e.target.value)}
      />
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={back} className="mr-auto">
          <ArrowLeft strokeWidth={1.75} /> Voltar
        </Button>
        <Button type="submit" variant="destructive" disabled={!ok || busy}>
          {busy ? <Loader2 className="animate-spin" /> : <Trash2 strokeWidth={1.75} />}
          Apagar e começar do zero
        </Button>
      </DialogFooter>
    </form>
  )
}
