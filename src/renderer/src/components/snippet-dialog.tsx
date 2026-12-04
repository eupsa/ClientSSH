import { useEffect, useState } from 'react'
import { Check, Code, Pencil, Server, SquareTerminal, Tag } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import type { Snippet } from '../../../shared/autocomplete'
import { useApp } from '@/store'
import { useSnippets } from '@/snippets'

// snippet: undefined = fechado, null = novo, Snippet = editar (I.autocomplete)
export function SnippetDialog({ snippet, onClose }: { snippet: Snippet | null | undefined; onClose: () => void }): React.JSX.Element {
  const connections = useApp((s) => s.connections)
  const save = useSnippets((s) => s.save)
  const [name, setName] = useState('')
  const [command, setCommand] = useState('')
  const [all, setAll] = useState(true)
  const [ids, setIds] = useState<string[]>([])

  useEffect(() => {
    setName(snippet?.name ?? '')
    setCommand(snippet?.command ?? '')
    setAll(!snippet?.connIds)
    setIds(snippet?.connIds ?? [])
  }, [snippet])

  const valid = name.trim() && command.trim() && (all || ids.length > 0)

  async function submit(e: React.FormEvent): Promise<void> {
    e.preventDefault()
    if (!valid) return
    if (await save({ id: snippet?.id, name, command, ...(all ? {} : { connIds: ids }) })) onClose()
  }

  return (
    <Dialog open={snippet !== undefined} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {snippet ? <Pencil className="size-4" strokeWidth={1.75} /> : <Code className="size-4" strokeWidth={1.75} />}
              {snippet ? 'Editar snippet' : 'Novo snippet'}
            </DialogTitle>
            <DialogDescription>Aparece como sugestão ao digitar e vai para o terminal com um clique, sem Enter.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Label htmlFor="sn-name" className="flex items-center gap-1.5">
              <Tag className="size-3.5" strokeWidth={1.75} />
              Nome
            </Label>
            <Input id="sn-name" autoFocus value={name} maxLength={100} onChange={(e) => setName(e.target.value)} placeholder="Logs do app" />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="sn-cmd" className="flex items-center gap-1.5">
              <SquareTerminal className="size-3.5" strokeWidth={1.75} />
              Comando
            </Label>
            <Input
              id="sn-cmd"
              value={command}
              maxLength={2000}
              spellCheck={false}
              onChange={(e) => setCommand(e.target.value)}
              placeholder="docker compose logs -f --tail 100"
              className="font-mono text-xs"
            />
          </div>
          <div className="flex items-center justify-between gap-3">
            <Label htmlFor="sn-all" className="flex items-center gap-1.5">
              <Server className="size-3.5" strokeWidth={1.75} />
              Todos os servidores
            </Label>
            <Switch id="sn-all" checked={all} onCheckedChange={setAll} />
          </div>
          {!all && (
            <div className="flex max-h-44 flex-col gap-1 overflow-y-auto rounded-md border border-border/60 p-2">
              {connections.map((c) => (
                <label key={c.id} className="flex cursor-pointer items-center gap-2.5 rounded px-1.5 py-1 text-sm hover:bg-accent/50">
                  <Checkbox
                    checked={ids.includes(c.id)}
                    onCheckedChange={(v) => setIds((cur) => (v === true ? [...cur, c.id] : cur.filter((x) => x !== c.id)))}
                  />
                  <span className="truncate">{c.name}</span>
                  <span className="truncate font-mono text-[11px] text-muted-foreground">
                    {c.username}@{c.host}
                  </span>
                </label>
              ))}
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={!valid}>
              <Check strokeWidth={1.75} />
              Salvar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
