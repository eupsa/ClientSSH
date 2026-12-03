import { useEffect, useState } from 'react'
import { Check, FolderPlus, Pencil } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import type { Group } from '../../../shared/vault'
import { call, useApp } from '@/store'

// group: undefined = fechado, null = novo, Group = renomear
export function GroupDialog({
  group,
  onClose
}: {
  group: Group | null | undefined
  onClose: () => void
}): React.JSX.Element {
  const [name, setName] = useState('')
  const refresh = useApp((s) => s.refresh)
  useEffect(() => setName(group?.name ?? ''), [group])

  async function submit(e: React.FormEvent): Promise<void> {
    e.preventDefault()
    const id = await call(window.api.conn.saveGroup({ id: group?.id, name }))
    if (!id) return
    onClose()
    await refresh()
  }

  return (
    <Dialog open={group !== undefined} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {group ? <Pencil className="size-4" strokeWidth={1.75} /> : <FolderPlus className="size-4" strokeWidth={1.75} />}
              {group ? 'Renomear grupo' : 'Novo grupo'}
            </DialogTitle>
          </DialogHeader>
          <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Produção" />
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={!name.trim()}>
              <Check strokeWidth={1.75} />
              Salvar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
