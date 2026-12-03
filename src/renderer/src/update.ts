import { create } from 'zustand'
import { toast } from 'sonner'
import type { UpdateState } from '../../shared/update'
import { useSessions } from '@/sessions'

// Atualização (SPEC I.update): estado vindo do main + avisos. Reiniciar com terminal aberto pede confirmação.

interface State {
  s: UpdateState | null
  confirming: boolean
}
export const useUpdate = create<State>(() => ({ s: null, confirming: false }))

export function requestInstall(): void {
  const open = useSessions.getState().tabs.some((t) => t.status === 'ready')
  if (open) useUpdate.setState({ confirming: true })
  else void window.api.update.install()
}

let notified = ''
function notify(s: UpdateState): void {
  const key = `${s.phase}:${s.version}`
  if (!s.version || key === notified) return
  if (s.phase === 'ready') {
    notified = key
    toast.success('Atualização pronta', {
      description: `ClientSSH ${s.version} foi baixado. Reinicie para usar.`,
      duration: Infinity,
      action: { label: 'Reiniciar', onClick: requestInstall }
    })
  } else if (s.phase === 'available' && s.mode === 'manual') {
    notified = key
    toast.info('Nova versão disponível', {
      description: `ClientSSH ${s.version}. Baixe e instale por cima desta.`,
      duration: Infinity,
      action: { label: 'Baixar', onClick: () => void window.api.update.download() }
    })
  }
}

export function wireUpdates(): () => void {
  void window.api.update.get().then((s) => useUpdate.setState({ s }))
  return window.api.update.onState((s) => {
    useUpdate.setState({ s })
    notify(s)
  })
}
