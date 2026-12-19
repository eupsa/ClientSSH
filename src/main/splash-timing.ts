// Tempos da splash (sem electron p/ ser testável). Mínimo evita "piscar"; teto garante que nunca segura o app.
export const SPLASH_MIN_MS = 400
export const SPLASH_FADE_MS = 150
export const SPLASH_MAX_MS = 1200

// Quanto ainda segurar a janela principal quando ela fica pronta `elapsed` ms após a splash abrir.
export const splashHold = (elapsed: number): number => Math.max(0, SPLASH_MIN_MS - elapsed)
