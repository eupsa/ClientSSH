import { useState } from 'react'
import { Loader2, LockKeyhole, LockKeyholeOpen, ShieldPlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { MIN_PASSWORD } from '../../../shared/vault'
import { errorMessage } from '@/errors'
import { useApp } from '@/store'

export function UnlockScreen({ mode }: { mode: 'setup' | 'locked' }): React.JSX.Element {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const unlocked = useApp((s) => s.unlocked)
  const setup = mode === 'setup'

  async function submit(e: React.FormEvent): Promise<void> {
    e.preventDefault()
    setError('')
    if (setup && password.length < MIN_PASSWORD) return setError(errorMessage('weak-password'))
    if (setup && password !== confirm) return setError('As senhas não conferem.')
    setBusy(true)
    const r = setup ? await window.api.vault.create(password) : await window.api.vault.unlock(password)
    setBusy(false)
    if (!r.ok) return setError(errorMessage(r.error))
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

        {setup && (
          <p className="text-center text-xs text-muted-foreground">
            Não há como recuperar essa senha. Se você esquecê-la, o cofre não abre.
          </p>
        )}
      </form>
    </div>
  )
}
