import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { driver, type DriveStep } from 'driver.js'
import 'driver.js/dist/driver.css'
import {
  AppWindow,
  ArrowLeftRight,
  Compass,
  FileInput,
  FolderPlus,
  FolderTree,
  Lock,
  Plus,
  Search,
  Server,
  Settings,
  Sparkles,
  type LucideIcon
} from 'lucide-react'
import { useApp } from '@/store'
import { useSessions } from '@/sessions'
import { IS_MAC, MOD } from '@/keys'

// Tour guiado (SPEC I.tour): driver.js com o visual do app (index.css .cssh-tour), ícones sem fundo (V12).

const icon = (I: LucideIcon): string => renderToStaticMarkup(createElement(I, { className: 'cssh-tour-icon', strokeWidth: 1.75 }))
const title = (I: LucideIcon, t: string): string => `${icon(I)}<span>${t}</span>`

function steps(): DriveStep[] {
  const kbd = (k: string): string => `<kbd>${k}</kbd>`
  const s = (el: string | undefined, I: LucideIcon, t: string, d: string, side?: 'top' | 'bottom' | 'left' | 'right'): DriveStep => ({
    element: el,
    popover: { title: title(I, t), description: d, side, align: 'start' }
  })
  return [
    s(undefined, Sparkles, 'Tour pelo ClientSSH', 'Um minuto para conhecer onde fica cada coisa. Use as setas do teclado ou os botões abaixo. Esc sai.'),
    s('[data-tour="search"]', Search, 'Buscar conexões', 'Filtra pelo nome, host, usuário ou grupo enquanto você digita.', 'right'),
    s('aside button[aria-label="Nova conexão"]', Plus, 'Nova conexão', 'Host, porta, usuário e a senha ou chave privada. Tudo vai para o cofre cifrado.', 'bottom'),
    s('aside button[aria-label="Novo grupo"]', FolderPlus, 'Grupos', 'Organize os servidores por projeto ou ambiente. Para mudar uma conexão de grupo, edite a conexão.', 'bottom'),
    s('aside button[aria-label="Importar ~/.ssh/config"]', FileInput, 'Importar do ~/.ssh/config', 'Traz os hosts que você já usa no terminal, com as chaves privadas. Você escolhe quais.', 'bottom'),
    s('[data-tour="connections"]', Server, 'Suas conexões', 'Clique numa conexão para abrir o terminal. Passe o mouse para editar ou excluir.', 'right'),
    s('[data-tour="tabs"]', AppWindow, 'Abas', 'Cada servidor abre numa aba, e dá para ter vários ao mesmo tempo. No canto direito da aba você troca entre Terminal e Arquivos.', 'bottom'),
    s(
      undefined,
      FolderTree,
      'Arquivos lado a lado',
      `Na visão Arquivos, seu computador fica à esquerda e o servidor à direita. Arraste para enviar ou baixar, por SFTP ou SCP. ${kbd(IS_MAC ? '⌘L' : 'Ctrl+L')} digita ou cola um caminho.`
    ),
    s('[data-tour="portable"]', ArrowLeftRight, 'Levar para outro computador', 'Exporte tudo num arquivo .clientssh cifrado com senha própria e importe na outra máquina.', 'top'),
    s('aside button[aria-label="Configurações"]', Settings, 'Configurações', `Tema do app e do terminal, fonte, tempo de conexão, auto-lock, senha mestra e chave de recuperação. Atalho ${kbd(MOD + ',')}.`, 'top'),
    s('header button[aria-label="Trancar cofre"]', Lock, 'Trancar o cofre', 'Tranca na hora. Sozinho, ele tranca depois de um tempo sem uso ou quando a tela bloqueia. Terminais abertos continuam conectados.', 'bottom'),
    s(
      undefined,
      Compass,
      'Paleta de comandos',
      `${kbd(IS_MAC ? '⌘K' : 'Ctrl+K')} abre qualquer conexão, aba ou ação pelo teclado. Este tour também está lá e em Configurações → Sobre.`
    )
  ]
}

export function startTour(): void {
  // tela principal limpa: sem diálogo aberto, na aba Início
  useApp.getState().openDialog(null)
  useApp.getState().edit(undefined)
  useSessions.getState().activate('home')
  const d = driver({
    steps: steps(),
    popoverClass: 'cssh-tour',
    showProgress: true,
    progressText: '{{current}} de {{total}}',
    nextBtnText: 'Próximo',
    prevBtnText: 'Voltar',
    doneBtnText: 'Concluir',
    closeBtnLabel: 'Fechar tour',
    overlayOpacity: 0.55,
    stagePadding: 6,
    stageRadius: 8,
    smoothScroll: true,
    disableActiveInteraction: true
  })
  // espera a aba Início renderizar
  requestAnimationFrame(() => d.drive())
}
