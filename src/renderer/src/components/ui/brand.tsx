import { useEffect, useState } from 'react'
import { cn } from 'cn'

// Marca ClientSSH (pacote de marca v1.0). Logo sempre em currentColor do texto, sem cor/gradiente/sombra.
// Loaders: role=status + aria-label; com prefers-reduced-motion ficam estáticos (cursor fixo, texto inteiro, 1 quadro).

const reducedMotion = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Símbolo `>_`. Abaixo de 24px usa a variante pixel (legível em tamanho pequeno). */
export function BrandSymbol({ size = 24, blink, className }: { size?: number; blink?: boolean; className?: string }): React.JSX.Element {
  const cursor = cn(blink && 'cssh-cursor')
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" className={cn('shrink-0', className)}>
      {size < 24 ? (
        <>
          <path d="M25 30h12v12h-12zM37 42h12v12h-12zM25 54h12v12h-12z" fill="currentColor" />
          <rect className={cursor} x="55" y="57" width="22" height="9" fill="currentColor" />
        </>
      ) : (
        <>
          <polyline points="27,32 45,50 27,68" fill="none" stroke="currentColor" strokeWidth="9" strokeLinecap="square" strokeLinejoin="miter" />
          <rect className={cursor} x="53" y="60" width="22" height="9" fill="currentColor" />
        </>
      )}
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

const FRAMES = '⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏'

/** Spinner braille (80ms/quadro). Ocupa o lugar de um ícone de 16px. `delay`: só aparece após 300ms (loader de área). */
export function Spinner({ label = 'Carregando', delay, className }: { label?: string; delay?: boolean; className?: string }): React.JSX.Element {
  const [f, setF] = useState(0)
  useEffect(() => {
    if (reducedMotion()) return
    const t = setInterval(() => setF((n) => (n + 1) % FRAMES.length), 80)
    return () => clearInterval(t)
  }, [])
  return (
    <span
      role="status"
      aria-label={label}
      className={cn('inline-flex size-4 shrink-0 items-center justify-center font-mono leading-none', delay && 'cssh-delay', className)}
    >
      <span aria-hidden="true">{FRAMES[f]}</span>
    </span>
  )
}

/** Texto sendo digitado (45ms±15ms por letra), com cursor piscando; recomeça após uma pausa. */
export function Typing({ text, className }: { text: string; className?: string }): React.JSX.Element {
  const [n, setN] = useState(() => (reducedMotion() ? text.length : 0))
  useEffect(() => {
    if (reducedMotion()) return setN(text.length)
    let i = 0
    let t: ReturnType<typeof setTimeout>
    const tick = (): void => {
      i = (i + 1) % (text.length + 20) // 20 ticks de pausa com o texto inteiro
      setN(Math.min(i, text.length))
      t = setTimeout(tick, i >= text.length ? 120 : 30 + Math.random() * 30)
    }
    setN(0)
    t = setTimeout(tick, 45)
    return () => clearTimeout(t)
  }, [text])
  return (
    <span role="status" aria-label={text} className={cn('font-mono', className)}>
      <span aria-hidden="true">
        {text.slice(0, n)}
        <span className="cssh-cursor">▁</span>
      </span>
    </span>
  )
}

/** Símbolo com cursor piscando (loader de tela inteira). */
export function CursorLoader({ size = 48, label = 'Carregando', className }: { size?: number; label?: string; className?: string }): React.JSX.Element {
  return (
    <span role="status" aria-label={label} className={cn('inline-flex', className)}>
      <BrandSymbol size={size} blink />
    </span>
  )
}

const HANDSHAKE = ['resolvendo host', 'troca de chaves', 'autenticando', 'abrindo shell']

/** Etapas da conexão SSH (step 0–4; 4 = todas concluídas). */
export function Handshake({ step, className }: { step: number; className?: string }): React.JSX.Element {
  return (
    <div role="status" aria-label={HANDSHAKE[Math.min(step, 3)]} className={cn('grid justify-items-start gap-1 font-mono text-sm', className)}>
      {HANDSHAKE.map((s, i) => (
        <span key={s} className={i <= step ? '' : 'opacity-35'}>
          {i < step ? '✓ ' : '  '}
          {s}
          {i === step && <span className="cssh-cursor">_</span>}
        </span>
      ))}
    </div>
  )
}

/** Barra ASCII de 20 células: [█████░░░…]  60% */
export function AsciiProgress({ value, label, className }: { value: number; label?: string; className?: string }): React.JSX.Element {
  const p = Math.round(Math.max(0, Math.min(100, value)))
  const n = Math.round(p / 5)
  return (
    <span
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={p}
      aria-label={label ?? `${p}%`}
      className={cn('font-mono whitespace-pre', className)}
    >
      [{'█'.repeat(n)}
      <span className="text-muted-foreground">{'░'.repeat(20 - n)}</span>] {String(p).padStart(3)}%
    </span>
  )
}

/** Linhas de terminal vazias enquanto a lista carrega. Aparece após 300ms. */
export function Skeleton({ rows = 4, label = 'Carregando', className }: { rows?: number; label?: string; className?: string }): React.JSX.Element {
  return (
    <div role="status" aria-label={label} className={cn('cssh-delay grid gap-1 font-mono text-sm text-muted-foreground opacity-50', className)}>
      {Array.from({ length: rows }, (_, i) => (
        <span key={i} aria-hidden="true">
          &gt; {'_'.repeat(10 + ((i * 7) % 8))}
        </span>
      ))}
    </div>
  )
}
