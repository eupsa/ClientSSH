import { useEffect, useRef, useState } from 'react'
import { Fingerprint, LifeBuoy, Loader2, LockKeyhole, LockKeyholeOpen, ShieldPlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { MIN_PASSWORD } from '../../../shared/vault'
import { errorMessage } from '@/errors'
import { useApp } from '@/store'
import { ForgotDialog } from './recovery'

export function UnlockScreen({ mode }: { mode: 'setup' | 'locked' }): React.JSX.Element {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const unlocked = useApp((s) => s.unlocked)
  const setRecoveryCode = useApp((s) => s.setRecoveryCode)
  const bio = useApp((s) => s.vaultInfo.bio)
  const [forgot, setForgot] = useState(false)
  const setup = mode === 'setup'

  // Touch ID (I.bio): pede sozinho uma vez ao abrir a tela, se a janela estiver em foco.
  const asked = useRef(false)
  useEffect(() => {
    if (setup || !bio || asked.current || !document.hasFocus()) return
    asked.current = true
    void unlockBio()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bio, setup])

  async function unlockBio(): Promise<void> {
    setError('')
    setBusy(true)
    const r = await window.api.vault.unlockBio()
    setBusy(false)
    if (r.ok) return unlocked()
    if (r.error === 'auth-failed') {
      setError('O Touch ID foi desativado. Use a senha mestra e ative de novo em Configurações.')
      void useApp.getState().loadInfo()
    }
    // denied = cancelou: fica na senha, sem erro
  }

  async function submit(e: React.FormEvent): Promise<void> {
    e.preventDefault()
    setError('')
    if (setup && password.length < MIN_PASSWORD) return setError(errorMessage('weak-password'))
    if (setup && password !== confirm) return setError('As senhas não conferem.')
    setBusy(true)
    const r = setup ? await window.api.vault.create(password) : await window.api.vault.unlock(password)
    setBusy(false)
    if (!r.ok) return setError(errorMessage(r.error))
    if (setup) setRecoveryCode(r.value as string)
    setPassword('')
    setConfirm('')
    await unlocked()
  }

  return (
    <div className="flex flex-1 items-center justify-center p-6">
      <form onSubmit={submit} className="flex w-full max-w-sm flex-col gap-5">
        <div className="flex flex-col items-center gap-3 text-center">
          <LockKeyhole className="size-9 text-muted-foreground" strokeWidth={1.5} />
          <h1 className="text-xl font-semibold tracking-tight">
            {setup ? 'Criar cofre' : 'Desbloquear cofre'}
          </h1>
          <p className="text-sm text-muted-foreground">
            {setup
              ? 'Escolha uma senha mestra. Ela cifra todas as conexões salvas neste computador.'
              : 'Digite a senha mestra para abrir suas conexões.'}
          </p>
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="pw">Senha mestra</Label>
          <Input
            id="pw"
            type="password"
            autoFocus
            autoComplete={setup ? 'new-password' : 'current-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>

        {setup && (
          <div className="flex flex-col gap-2">
            <Label htmlFor="pw2">Confirmar senha</Label>
            <Input
              id="pw2"
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </div>
        )}

        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}

        <Button type="submit" disabled={busy || !password}>
          {busy ? (
            <Loader2 className="animate-spin" />
          ) : setup ? (
            <ShieldPlus strokeWidth={1.75} />
          ) : (
            <LockKeyholeOpen strokeWidth={1.75} />
          )}
          {busy ? 'Aguarde…' : setup ? 'Criar cofre' : 'Desbloquear'}
        </Button>

        {!setup && bio && (
          <Button type="button" variant="outline" disabled={busy} onClick={() => void unlockBio()}>
            <Fingerprint strokeWidth={1.75} />
            Usar Touch ID
          </Button>
        )}

        {!setup && (
          <>
            <Button type="button" variant="link" size="sm" className="self-center text-muted-foreground" onClick={() => setForgot(true)}>
              <LifeBuoy strokeWidth={1.75} />
              Esqueci a senha
            </Button>
            <ForgotDialog open={forgot} onOpenChange={setForgot} />
          </>
        )}

        {setup && (
          <p className="text-center text-xs text-muted-foreground">
            Em seguida você recebe uma chave de recuperação. Só ela abre o cofre se você esquecer a senha.
          </p>
        )}
      </form>
    </div>
  )
}
