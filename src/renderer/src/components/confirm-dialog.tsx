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
import { Trash2, type LucideIcon } from 'lucide-react'

interface Props {
  open: boolean
  title: string
  description: string
  action: string
  icon?: LucideIcon
  onConfirm: () => void
  onOpenChange: (open: boolean) => void
}

export function ConfirmDialog(p: Props): React.JSX.Element {
  return (
    <AlertDialog open={p.open} onOpenChange={p.onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{p.title}</AlertDialogTitle>
          <AlertDialogDescription>{p.description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={p.onConfirm}>
            {(() => {
              const Icon = p.icon ?? Trash2
              return <Icon strokeWidth={1.75} />
            })()}
            {p.action}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
