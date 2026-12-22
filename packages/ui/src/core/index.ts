// Lógica compartilhada (só React, sem DOM e sem React Native).
// Web e Native usam exatamente os mesmos hooks, textos e estados.
import { useEffect, useRef, useState } from 'react';
import { motion } from '../tokens';

export type ConnectionState = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'error';

export const connectionLabel: Record<ConnectionState, string> = {
  idle: 'desconectado',
  connecting: 'conectando',
  connected: 'conectado',
  reconnecting: 'reconectando',
  error: 'falhou',
};

export const BRAILLE_FRAMES = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'] as const;

export const HANDSHAKE_STEPS = ['resolvendo host', 'troca de chaves', 'autenticando', 'abrindo shell'] as const;

/** Liga/desliga a cada `ms` (corte seco). Parado em `true` se `enabled` for false. */
export function useBlink(enabled = true, ms: number = motion.cursorBlinkMs): boolean {
  const [on, setOn] = useState(true);
  useEffect(() => {
    if (!enabled) { setOn(true); return; }
    const t = setInterval(() => setOn(v => !v), ms);
    return () => clearInterval(t);
  }, [enabled, ms]);
  return on;
}

/** Índice de quadro em loop. */
export function useFrame(count: number, enabled = true, ms: number = motion.brailleFrameMs): number {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (!enabled) { setI(0); return; }
    const t = setInterval(() => setI(v => (v + 1) % count), ms);
    return () => clearInterval(t);
  }, [count, enabled, ms]);
  return i;
}

/** Texto "digitado". Com movimento reduzido devolve o texto inteiro. */
export function useTyping(text: string, enabled = true, loop = true): string {
  const [n, setN] = useState(enabled ? 0 : text.length);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    if (!enabled) { setN(text.length); return; }
    let i = 0;
    const tick = () => {
      i = loop ? (i + 1) % (text.length + 20) : Math.min(i + 1, text.length);
      setN(Math.min(i, text.length));
      if (!loop && i >= text.length) return;
      const pause = i >= text.length ? 120 : motion.typingMs + (Math.random() * 2 - 1) * motion.typingJitterMs;
      timer.current = setTimeout(tick, pause);
    };
    timer.current = setTimeout(tick, motion.typingMs);
    return () => clearTimeout(timer.current);
  }, [text, enabled, loop]);
  return text.slice(0, n);
}

/** Só fica `true` depois de `delay` ms. Evita loader piscando em operações rápidas. */
export function useDelayedVisible(active: boolean, delay: number = motion.loaderDelayMs): boolean {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!active) { setVisible(false); return; }
    const t = setTimeout(() => setVisible(true), delay);
    return () => clearTimeout(t);
  }, [active, delay]);
  return visible;
}

export function clampPercent(v: number | undefined): number {
  return Math.max(0, Math.min(100, Math.round(v ?? 0)));
}

/** Barra de progresso em ASCII: [██████░░░░] 60% */
export function asciiBar(percent: number, width = 20): string {
  const p = clampPercent(percent);
  const filled = Math.round((p / 100) * width);
  return `[${'█'.repeat(filled)}${'░'.repeat(width - filled)}] ${String(p).padStart(3, ' ')}%`;
}

export function formatAddress(host: { user?: string; hostname: string; port?: number }): string {
  const port = host.port && host.port !== 22 ? `:${host.port}` : '';
  return `${host.user ? host.user + '@' : ''}${host.hostname}${port}`;
}

export function formatLatency(ms?: number): string {
  if (ms == null) return '—';
  return ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`;
}

export function formatBytes(bytes: number): string {
  const u = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0; let v = bytes;
  while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
  return `${v.toFixed(i === 0 ? 0 : 1)} ${u[i]}`;
}

/* ---------- Contratos de props: idênticos nas duas plataformas ---------- */

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonBaseProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  disabled?: boolean;
  /** Nome acessível quando o botão só tem ícone. */
  accessibilityLabel?: string;
  onPress?: () => void;
}

export interface InputBaseProps {
  label?: string;
  hint?: string;
  error?: string;
  mono?: boolean;
  value?: string;
  placeholder?: string;
  secure?: boolean;
  disabled?: boolean;
  onChangeText?: (v: string) => void;
  /** Saiu do campo: hora de validar. */
  onBlur?: () => void;
  /** 'numeric' abre o teclado só com números (porta). */
  keyboardType?: 'default' | 'numeric';
}

/** Confirmação modal. Esc, voltar do Android ou tocar fora = cancelar. */
export interface DialogBaseProps {
  open: boolean;
  title: string;
  description?: string;
  confirmLabel: string;
  cancelLabel: string;
  /** A confirmação apaga algo: botão em vermelho em vez de primário. */
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export interface HostRowBaseProps {
  name: string;
  user?: string;
  hostname: string;
  port?: number;
  state?: ConnectionState;
  latencyMs?: number;
  selected?: boolean;
  onPress?: () => void;
}

export interface EmptyStateBaseProps {
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
}
