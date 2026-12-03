import { useEffect, useState } from 'react'
import { Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'

export interface PromptSpec {
  title: string
  description?: string
  initial?: string
  placeholder?: string
  action: string
  validate?: (v: string) => string | null // mensagem de erro ou null
  onSubmit: (v: string) => void
}

export function PromptDialog({ spec, onClose }: { spec: PromptSpec | null; onClose: () => void }): React.JSX.Element {
  const [value, setValue] = useState('')
  useEffect(() => setValue(spec?.initial ?? ''), [spec])
  const error = spec?.validate && value ? spec.validate(value) : null

  return (
    <Dialog open={!!spec} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (!spec || !value.trim() || error) return
            spec.onSubmit(value.trim())
            onClose()
          }}
        >
          <DialogHeader>
            <DialogTitle>{spec?.title}</DialogTitle>
            {spec?.description && <DialogDescription>{spec.description}</DialogDescription>}
          </DialogHeader>
          <Input
            autoFocus
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onFocus={(e) => {
              // renomear: seleciona o nome sem a extensão
              const dot = e.target.value.lastIndexOf('.')
              e.target.setSelectionRange(0, dot > 0 ? dot : e.target.value.length)
            }}
            placeholder={spec?.placeholder}
            spellCheck={false}
            aria-invalid={!!error}
          />
          {error && <p className="-mt-2 text-xs text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={!value.trim() || !!error}>
              <Check strokeWidth={1.75} />
              {spec?.action}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function validName(v: string): string | null {
  const s = v.trim()
  if (s === '.' || s === '..' || /[/\\\0]/.test(s)) return 'Nome inválido.'
  if (s.length > 255) return 'Nome muito longo.'
  return null
}
