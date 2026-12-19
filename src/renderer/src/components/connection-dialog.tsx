import { useEffect, useState } from 'react'
import {
  History,
  Sparkles,
  AtSign,
  Check,
  FileKey,
  Folder,
  FolderOpen,
  Globe,
  Hash,
  KeyRound,
  LockKeyhole,
  Pencil,
  RefreshCw,
  ServerCog,
  ShieldCheck,
  Tag,
  type LucideIcon
} from 'lucide-react'
import { cn } from 'cn'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/brand'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import type { AuthType, ConnInput } from '../../../shared/vault'
import { call, ok, useApp } from '@/store'
import { Checkbox } from '@/components/ui/checkbox'

const NO_GROUP = '__none'
const basename = (p: string): string => p.split(/[\\/]/).pop() ?? p

export function ConnectionDialog(): React.JSX.Element {
  const editing = useApp((s) => s.editing)
  const groups = useApp((s) => s.groups)
  const edit = useApp((s) => s.edit)
  const refresh = useApp((s) => s.refresh)
  const open = editing !== undefined
  const current = editing ?? undefined

  const [name, setName] = useState('')
  const [host, setHost] = useState('')
  const [port, setPort] = useState('22')
  const [username, setUsername] = useState('')
  const [groupId, setGroupId] = useState(NO_GROUP)
  const [authType, setAuthType] = useState<AuthType>('password')
  const [password, setPassword] = useState('')
  const [keyPath, setKeyPath] = useState('')
  const [keyText, setKeyText] = useState('')
  const [replaceKey, setReplaceKey] = useState(false)
  const [passphrase, setPassphrase] = useState('')
  const [busy, setBusy] = useState(false)
  const [autocomplete, setAutocomplete] = useState(true)

  useEffect(() => {
    if (!open) return
    setName(current?.name ?? '')
    setHost(current?.host ?? '')
    setPort(String(current?.port ?? 22))
    setUsername(current?.username ?? '')
    setGroupId(current?.groupId ?? NO_GROUP)
    setAuthType(current?.authType ?? 'password')
    setPassword('')
    setKeyPath('')
    setKeyText('')
    setReplaceKey(!current?.hasKey)
    setPassphrase('')
    setAutocomplete(current?.autocomplete ?? true)
  }, [open, current])

  async function pickKey(): Promise<void> {
    const p = await window.api.conn.pickKey()
    if (p) {
      setKeyPath(p)
      setKeyText('')
    }
  }

  async function submit(e: React.FormEvent): Promise<void> {
    e.preventDefault()
    // Segredo vazio = manter o salvo. Trocar o método apaga os segredos do outro método.
    const input: ConnInput = {
      id: current?.id,
      name,
      host,
      port: Number(port),
      username,
      groupId: groupId === NO_GROUP ? undefined : groupId,
      authType,
      autocomplete
    }
    if (authType === 'password') {
      if (password) input.password = password
      input.privateKey = ''
      input.passphrase = ''
    } else {
      input.password = ''
      if (keyPath) input.keyPath = keyPath
      else if (keyText.trim()) input.privateKey = keyText
      if (passphrase) input.passphrase = passphrase
    }
    setBusy(true)
    const id = await call(window.api.conn.save(input))
    setBusy(false)
    if (!id) return
    toast.success(current ? 'Conexão atualizada' : 'Conexão salva')
    edit(undefined)
    await refresh()
  }

  const savedPassword = current?.hasPassword && current.authType === 'password'

  return (
    <Dialog open={open} onOpenChange={(o) => !o && edit(undefined)}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {current ? <Pencil className="size-4" strokeWidth={1.75} /> : <ServerCog className="size-4" strokeWidth={1.75} />}
              {current ? 'Editar conexão' : 'Nova conexão'}
            </DialogTitle>
            <DialogDescription>Os dados ficam cifrados no cofre deste computador.</DialogDescription>
          </DialogHeader>

          <Field label="Nome" id="c-name" icon={Tag}>
            <Input id="c-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Servidor de produção" />
          </Field>

          <div className="grid grid-cols-[1fr_6rem] gap-3">
            <Field label="Host" id="c-host" icon={Globe}>
              <Input id="c-host" value={host} onChange={(e) => setHost(e.target.value)} placeholder="exemplo.com ou 10.0.0.5" spellCheck={false} />
            </Field>
            <Field label="Porta" id="c-port" icon={Hash}>
              <Input id="c-port" inputMode="numeric" value={port} onChange={(e) => setPort(e.target.value.replace(/\D/g, ''))} />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Usuário" id="c-user" icon={AtSign}>
              <Input id="c-user" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="root" spellCheck={false} />
            </Field>
            <Field label="Grupo" id="c-group" icon={Folder}>
              <Select value={groupId} onValueChange={setGroupId}>
                <SelectTrigger id="c-group" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_GROUP}>Sem grupo</SelectItem>
                  {groups.map((g) => (
                    <SelectItem key={g.id} value={g.id}>
                      {g.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>

          <div className="flex flex-col gap-2">
            <Label className="flex items-center gap-1.5">
              <ShieldCheck className="size-3.5 text-muted-foreground" strokeWidth={1.75} />
              Autenticação
            </Label>
            <div className="grid grid-cols-2 gap-1 rounded-md border border-input p-1">
              {(
                [
                  ['password', 'Senha', KeyRound],
                  ['key', 'Chave privada', FileKey]
                ] as const
              ).map(([value, label, Icon]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setAuthType(value)}
                  className={cn(
                    'flex items-center justify-center gap-2 rounded-sm py-1.5 text-sm transition-colors',
                    authType === value ? 'bg-accent text-foreground' : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  <Icon className="size-4" strokeWidth={1.75} />
                  {label}
                </button>
              ))}
            </div>
          </div>

          {authType === 'password' ? (
            <Field label="Senha" id="c-pw" icon={KeyRound}>
              <Input
                id="c-pw"
                type="password"
                autoComplete="off"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={savedPassword ? 'Salva. Deixe vazio para manter.' : ''}
              />
            </Field>
          ) : (
            <>
              {!replaceKey ? (
                <div className="flex items-center justify-between rounded-md border border-input px-3 py-2 text-sm">
                  <span className="flex items-center gap-2 text-muted-foreground">
                    <FileKey className="size-4" strokeWidth={1.75} />
                    Chave salva no cofre
                  </span>
                  <Button type="button" variant="ghost" size="sm" onClick={() => setReplaceKey(true)}>
                    <RefreshCw strokeWidth={1.75} />
                    Trocar
                  </Button>
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  <Label htmlFor="c-key" className="flex items-center gap-1.5">
                    <FileKey className="size-3.5 text-muted-foreground" strokeWidth={1.75} />
                    Chave privada
                  </Label>
                  <div className="flex items-center gap-2">
                    <Button type="button" variant="outline" size="sm" onClick={pickKey}>
                      <FolderOpen strokeWidth={1.75} />
                      Escolher arquivo…
                    </Button>
                    <span className="truncate text-sm text-muted-foreground">
                      {keyPath ? basename(keyPath) : 'ou cole a chave abaixo'}
                    </span>
                  </div>
                  {!keyPath && (
                    <Textarea
                      id="c-key"
                      rows={3}
                      spellCheck={false}
                      className="font-mono text-xs"
                      value={keyText}
                      onChange={(e) => setKeyText(e.target.value)}
                      placeholder="-----BEGIN OPENSSH PRIVATE KEY-----"
                    />
                  )}
                </div>
              )}
              <Field label="Passphrase da chave (opcional)" id="c-pp" icon={LockKeyhole}>
                <Input
                  id="c-pp"
                  type="password"
                  autoComplete="off"
                  value={passphrase}
                  onChange={(e) => setPassphrase(e.target.value)}
                  placeholder={current?.hasPassphrase ? 'Salva. Deixe vazio para manter.' : ''}
                />
              </Field>
            </>
          )}

          {/* I.autocomplete por conexão */}
          <div className="flex items-center justify-between gap-3 border-t border-border/60 pt-3">
            <label className="flex cursor-pointer items-center gap-2.5 text-sm">
              <Checkbox checked={autocomplete} onCheckedChange={(v) => setAutocomplete(v === true)} />
              <Sparkles className="size-3.5 text-muted-foreground" strokeWidth={1.75} />
              Autocompletar comandos neste servidor
            </label>
            {current && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-muted-foreground"
                onClick={async () => {
                  if (await ok(window.api.ac.clear(current.id))) toast.success('Histórico deste servidor apagado')
                }}
              >
                <History strokeWidth={1.75} />
                Limpar histórico
              </Button>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => edit(undefined)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={busy || !name.trim() || !host.trim() || !username.trim() || !port}>
              {busy ? <Spinner /> : <Check strokeWidth={1.75} />}
              {busy ? 'Salvando…' : 'Salvar'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function Field({
  label,
  id,
  icon: Icon,
  children
}: {
  label: string
  id: string
  icon: LucideIcon
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id} className="flex items-center gap-1.5">
        <Icon className="size-3.5 text-muted-foreground" strokeWidth={1.75} />
        {label}
      </Label>
      {children}
    </div>
  )
}
