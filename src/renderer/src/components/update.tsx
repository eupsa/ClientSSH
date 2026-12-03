import { RotateCw } from 'lucide-react'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { useUpdate } from '@/update'
import type { UpdateState } from '../../../shared/update'

// Configurações → Sobre → Atualizações, e a confirmação de reiniciar (SPEC I.update).

export function updateStatus(s: UpdateState): string {
  if (s.mode === 'off') return 'Atualização automática só funciona no app instalado.'
  switch (s.phase) {
    case 'checking':
      return 'Procurando atualizações…'
    case 'none':
      return `Você está na versão mais recente (${s.current}).`
    case 'available':
      return `Versão ${s.version} disponível. Você está na ${s.current}.`
    case 'downloading':
      return `Baixando a versão ${s.version}… ${s.percent ?? 0}%`
    case 'ready':
      return `Versão ${s.version} baixada. Reinicie para usar.`
    case 'error':
      return s.error === 'offline' ? 'Sem conexão com a internet.' : 'Não foi possível procurar atualizações. Tente de novo mais tarde.'
    default:
      return `Versão ${s.current}.`
  }
}

export const updateHint = (s: UpdateState): string =>
  s.mode === 'manual'
    ? 'Nesta instalação o download abre no navegador: instale por cima, o cofre continua.'
    : 'Baixa em segundo plano e instala quando você reiniciar o app.'

export function UpdateConfirm(): React.JSX.Element {
  const open = useUpdate((x) => x.confirming)
  const close = (): void => useUpdate.setState({ confirming: false })
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(o) => !o && close()}
      icon={RotateCw}
      title="Reiniciar para atualizar?"
      description="Os terminais e transferências abertos serão encerrados. O cofre e as conexões salvas não mudam."
      action="Reiniciar e atualizar"
      onConfirm={() => {
        close()
        void window.api.update.install()
      }}
    />
  )
}
