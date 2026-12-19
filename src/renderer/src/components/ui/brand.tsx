import {
  BRAILLE_FRAMES,
  ClientSSHSymbol,
  Delayed,
  Progress,
  Skeleton as UiSkeleton,
  Typing as UiTyping,
  useBlink,
  useDelayedVisible,
  useFrame,
  useReducedMotion
} from '@clientssh/ui'
import { cn } from 'cn'

// Encaixe do @clientssh/ui nas telas do app: símbolo e loaders vêm do pacote; aqui ficam só
// className, tamanho de ícone e atraso de 300ms, mais o que o pacote não tem (símbolo pixel <24px, wordmark).
// Handshake, CursorLoader, Braille etc.: importe direto de '@clientssh/ui'.

/** Símbolo `>_` em currentColor. Abaixo de 24px usa a variante pixel. */
export function BrandSymbol({ size = 24, blink, className }: { size?: number; blink?: boolean; className?: string }): React.JSX.Element {
  const on = useBlink(!!blink && !useReducedMotion())
  if (size >= 24)
    return (
      <span className={cn('inline-flex shrink-0', className)}>
        <ClientSSHSymbol size={size} cursorVisible={on} />
      </span>
    )
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" className={cn('shrink-0', className)}>
      <path d="M25 30h12v12h-12zM37 42h12v12h-12zM25 54h12v12h-12z" fill="currentColor" />
      <rect x="55" y="57" width="22" height="9" fill="currentColor" opacity={on ? 1 : 0} />
    </svg>
  )
}

/** "Client" Geist 600 + "SSH" Geist Mono 500, sem espaço. */
export function Wordmark({ className }: { className?: string }): React.JSX.Element {
  return (
    <span className={cn('whitespace-nowrap', className)}>
      <span className="font-sans font-semibold tracking-[-0.02em]">Client</span>
      <span className="font-mono font-medium">SSH</span>
    </span>
  )
}

/** Braille do pacote no lugar de um ícone de 16px. `delay`: só aparece após 300ms (loader de área). */
export function Spinner({ label = 'Carregando', delay, className }: { label?: string; delay?: boolean; className?: string }): React.JSX.Element | null {
  const i = useFrame(BRAILLE_FRAMES.length, !useReducedMotion())
  const visible = useDelayedVisible(true)
  if (delay && !visible) return null
  return (
    <span role="status" aria-label={label} className={cn('inline-flex size-4 shrink-0 items-center justify-center font-mono leading-none', className)}>
      <span aria-hidden="true">{BRAILLE_FRAMES[i]}</span>
    </span>
  )
}

export function Typing({ text, className }: { text: string; className?: string }): React.JSX.Element {
  return (
    <span className={className}>
      <UiTyping text={text} />
    </span>
  )
}

/** Barra ASCII do pacote: [█████░░░…]  60% */
export function AsciiProgress({ value, label, className }: { value: number; label?: string; className?: string }): React.JSX.Element {
  return (
    <span className={cn('whitespace-pre', className)}>
      <Progress value={value} label={label} />
    </span>
  )
}

/** Linhas de conteúdo carregando; aparece só após 300ms. */
export function Skeleton({ rows = 4, label = 'Carregando', className }: { rows?: number; label?: string; className?: string }): React.JSX.Element {
  return (
    <Delayed active>
      <div role="status" aria-label={label} className={className}>
        <UiSkeleton rows={rows} />
      </div>
    </Delayed>
  )
}
