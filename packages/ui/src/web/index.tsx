// ClientSSH UI — componentes React DOM (Electron renderer / web).
// Mesma API de props do pacote native: troque a plataforma, não o código de tela.
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { themes, type ThemeName, type TextVariant } from '../tokens';
import {
  BRAILLE_FRAMES, HANDSHAKE_STEPS, asciiBar, clampPercent, connectionLabel, formatAddress, formatLatency,
  useBlink, useDelayedVisible, useFrame, useTyping,
  type ButtonBaseProps, type ConnectionState, type DialogBaseProps, type EmptyStateBaseProps, type HostRowBaseProps, type InputBaseProps,
} from '../core';

export * from '../tokens';
export * from '../core';

/* ---------- Tema ---------- */

type ThemePref = ThemeName | 'system';
const ThemeCtx = createContext<{ theme: ThemeName; pref: ThemePref; setPref: (p: ThemePref) => void }>({
  theme: 'dark', pref: 'system', setPref: () => {},
});

function systemTheme(): ThemeName {
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

export function ThemeProvider({ children, defaultPref = 'dark' }: { children: ReactNode; defaultPref?: ThemePref }) {
  const [pref, setPref] = useState<ThemePref>(defaultPref);
  const [sys, setSys] = useState<ThemeName>(systemTheme);
  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: light)');
    const on = () => setSys(mq.matches ? 'light' : 'dark');
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  const theme = pref === 'system' ? sys : pref;
  useEffect(() => {
    document.documentElement.dataset.csshTheme = theme;
    document.documentElement.classList.add('cssh-root');
  }, [theme]);
  return <ThemeCtx.Provider value={{ theme, pref, setPref }}>{children}</ThemeCtx.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeCtx);
  return { ...ctx, colors: themes[ctx.theme] };
}

export function useReducedMotion(): boolean {
  const q = '(prefers-reduced-motion: reduce)';
  const [r, setR] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(q).matches);
  useEffect(() => {
    const mq = matchMedia(q);
    const on = () => setR(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return r;
}

const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ');

/* ---------- Primitivos ---------- */

export interface TextProps { variant?: TextVariant; muted?: boolean; selectable?: boolean; children?: ReactNode; className?: string; as?: 'span' | 'p' | 'h1' | 'h2' | 'h3' | 'label' }
export function Text({ variant = 'body', muted, selectable, children, className, as = 'span' }: TextProps) {
  const Tag = as;
  return <Tag className={cx(`cssh-t-${variant}`, muted && 'cssh-muted', selectable && 'cssh-selectable', className)}>{children}</Tag>;
}

export interface ButtonProps extends ButtonBaseProps { children?: ReactNode; icon?: ReactNode; type?: 'button' | 'submit'; className?: string }
export function Button({ variant = 'secondary', size = 'md', loading, disabled, accessibilityLabel, onPress, children, icon, type = 'button', className }: ButtonProps) {
  return (
    <button
      type={type}
      className={cx('cssh-btn cssh-focusable', className)}
      data-variant={variant}
      data-size={size}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      aria-label={accessibilityLabel}
      onClick={onPress}
    >
      {loading ? <Braille label="" /> : icon}
      {children}
    </button>
  );
}

export interface InputProps extends InputBaseProps { id?: string; autoFocus?: boolean; onSubmit?: () => void }
export function Input({ id, label, hint, error, mono, value, placeholder, secure, disabled, onChangeText, onBlur, keyboardType, autoFocus, onSubmit }: InputProps) {
  const fid = id ?? `cssh-${label?.replace(/\W+/g, '-').toLowerCase() ?? 'input'}`;
  return (
    <div className="cssh-field">
      {label && <label htmlFor={fid} className="cssh-t-label">{label}</label>}
      <input
        id={fid}
        className={cx('cssh-input', mono && 'mono')}
        type={secure ? 'password' : 'text'}
        value={value}
        placeholder={placeholder}
        disabled={disabled}
        autoFocus={autoFocus}
        spellCheck={false}
        autoCapitalize="off"
        autoComplete="off"
        aria-invalid={!!error || undefined}
        aria-describedby={error || hint ? `${fid}-msg` : undefined}
        inputMode={keyboardType === 'numeric' ? 'numeric' : undefined}
        onChange={e => onChangeText?.(e.target.value)}
        onBlur={onBlur}
        onKeyDown={e => { if (e.key === 'Enter') onSubmit?.(); }}
      />
      {(error || hint) && <span id={`${fid}-msg`} className={error ? 'cssh-field-error' : 'cssh-t-caption cssh-muted'}>{error ?? hint}</span>}
    </div>
  );
}

export function Dialog({ open, title, description, confirmLabel, cancelLabel, destructive, onConfirm, onCancel }: DialogBaseProps) {
  const ref = useRef<HTMLDialogElement>(null);
  // <dialog> nativo: showModal prende o foco e o Esc dispara `cancel`.
  useEffect(() => {
    const d = ref.current;
    if (open && d && !d.open) d.showModal();
    else if (!open && d?.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className="cssh-dialog"
      aria-label={title}
      onCancel={e => { e.preventDefault(); onCancel(); }}
      onClick={e => { if (e.target === e.currentTarget) onCancel(); }}
    >
      <div className="cssh-dialog-body">
        <Text variant="heading" as="h2">{title}</Text>
        {description && <Text muted as="p">{description}</Text>}
        <div className="cssh-dialog-actions">
          <Button variant="ghost" onPress={onCancel}>{cancelLabel}</Button>
          <Button variant={destructive ? 'danger' : 'primary'} onPress={onConfirm}>{confirmLabel}</Button>
        </div>
      </div>
    </dialog>
  );
}

export function Card({ children, className }: { children?: ReactNode; className?: string }) {
  return <div className={cx('cssh-card', className)}>{children}</div>;
}

export function StatusDot({ state = 'idle' }: { state?: ConnectionState }) {
  return <span className="cssh-dot" data-state={state} role="img" aria-label={connectionLabel[state]} />;
}

export function HostRow({ name, user, hostname, port, state = 'idle', latencyMs, selected, onPress }: HostRowBaseProps) {
  return (
    <button type="button" className="cssh-host cssh-focusable" aria-selected={selected} onClick={onPress}>
      <StatusDot state={state} />
      <span style={{ display: 'grid', minWidth: 0 }}>
        <span className="cssh-t-label" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</span>
        <span className="cssh-t-code cssh-muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{formatAddress({ user, hostname, port })}</span>
      </span>
      <span className="cssh-t-code cssh-muted">{state === 'connected' ? formatLatency(latencyMs) : connectionLabel[state]}</span>
    </button>
  );
}

/** Atalho de teclado. Só desktop (no native renderiza null). */
export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="cssh-kbd">{children}</kbd>;
}

export function EmptyState({ title, description, actionLabel, onAction }: EmptyStateBaseProps) {
  return (
    <div style={{ display: 'grid', justifyItems: 'center', gap: 12, padding: 48, textAlign: 'center' }}>
      <ClientSSHSymbol size={40} />
      <Text variant="heading" as="h2">{title}</Text>
      {description && <Text muted as="p">{description}</Text>}
      {actionLabel && <Button variant="primary" onPress={onAction}>{actionLabel}</Button>}
    </div>
  );
}

/* ---------- Marca e loaders ---------- */

export function ClientSSHSymbol({ size = 48, cursorVisible = true }: { size?: number; cursorVisible?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <polyline points="27,32 45,50 27,68" fill="none" stroke="currentColor" strokeWidth={9} strokeLinecap="square" strokeLinejoin="miter" />
      <rect x={53} y={60} width={22} height={9} fill="currentColor" opacity={cursorVisible ? 1 : 0} />
    </svg>
  );
}

/** Espera curta e indefinida. */
export function CursorLoader({ size = 48 }: { size?: number }) {
  const on = useBlink(!useReducedMotion());
  return <span className="cssh-loader" role="status" aria-label="Carregando"><ClientSSHSymbol size={size} cursorVisible={on} /></span>;
}

export function Braille({ label }: { label: string }) {
  const i = useFrame(BRAILLE_FRAMES.length, !useReducedMotion());
  return (
    <span role="status" aria-label={label || 'Carregando'} style={{ display: 'inline-flex', gap: 8, alignItems: 'center', fontFamily: 'var(--cssh-font-mono)' }}>
      <span aria-hidden="true">{BRAILLE_FRAMES[i]}</span>{label && <span>{label}</span>}
    </span>
  );
}

export function Typing({ text, loop = true }: { text: string; loop?: boolean }) {
  const reduce = useReducedMotion();
  const shown = useTyping(text, !reduce, loop);
  const on = useBlink(!reduce);
  return <span className="cssh-t-mono" role="status" aria-label={text}>{shown}<span aria-hidden="true" style={{ opacity: on ? 1 : 0 }}>▁</span></span>;
}

/** Etapas da conexão SSH (0–4). */
export function Handshake({ step }: { step: number }) {
  return (
    <span className="cssh-loader" role="status" aria-label={HANDSHAKE_STEPS[Math.min(step, 3)]}>
      <span className="cssh-steps">
        {HANDSHAKE_STEPS.map((s, i) => (
          <span key={s} className={cx(i <= step && 'on')}>{i < step ? '✓ ' : i === step ? <Braille label="" /> : '  '} {s}</span>
        ))}
      </span>
    </span>
  );
}

export function Progress({ value, label }: { value: number; label?: string }) {
  const p = clampPercent(value);
  return (
    <span className="cssh-t-mono" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={p} aria-label={label}>
      {label && <span className="cssh-muted">{label} </span>}{asciiBar(p)}
    </span>
  );
}

export function Skeleton({ rows = 3 }: { rows?: number }) {
  return <span className="cssh-skeleton" aria-hidden="true">{Array.from({ length: rows }, (_, i) => <i key={i} style={{ width: `${90 - (i % 3) * 18}%` }} />)}</span>;
}

/** Envolve qualquer loader: só aparece se a espera passar de 300ms. */
export function Delayed({ active, children }: { active: boolean; children: ReactNode }) {
  return useDelayedVisible(active) ? <>{children}</> : null;
}
