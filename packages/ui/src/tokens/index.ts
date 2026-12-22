// ClientSSH design tokens — fonte única de verdade para Electron e React Native.
// Regra: componentes nunca usam valores soltos; sempre um token daqui.

export const palette = {
  terminalBlack: '#0A0A0A',
  screenWhite: '#FAFAFA',
  bufferGray: '#8A8A8A',
  sessionGraphite: '#262626',
  lineGray: '#E4E4E4',
  // derivados (mesma família neutra, sem matiz)
  gray950: '#111111',
  gray900: '#171717',
  gray800: '#262626',
  gray700: '#3A3A3A',
  gray600: '#5C5C5C',
  gray500: '#6B6B6B',
  gray400: '#8A8A8A',
  gray200: '#E4E4E4',
  gray100: '#F2F2F2',
  white: '#FFFFFF',
  // estados: só para status de conexão/feedback, nunca decorativo
  connected: '#22C55E',
  reconnecting: '#F59E0B',
  error: '#EF4444',
} as const;

export type ThemeName = 'dark' | 'light';

export interface ThemeColors {
  bg: string; // fundo da janela
  surface: string; // painéis, cards
  elevated: string; // menus, popovers, modais
  border: string;
  borderStrong: string;
  text: string;
  textMuted: string; // secundário (contraste AA garantido)
  textSubtle: string; // desabilitado, placeholders
  inverseBg: string; // botão primário
  inverseText: string;
  focus: string;
  selection: string;
  terminalBg: string;
  terminalFg: string;
  connected: string;
  reconnecting: string;
  error: string;
}

export const themes: Record<ThemeName, ThemeColors> = {
  // Dark é o padrão: o app é um terminal.
  dark: {
    bg: palette.terminalBlack,
    surface: palette.gray950,
    elevated: palette.gray900,
    border: palette.gray800,
    borderStrong: palette.gray700,
    text: palette.screenWhite,
    textMuted: palette.gray400, // 5.9:1 sobre #0A0A0A
    textSubtle: palette.gray600,
    inverseBg: palette.screenWhite,
    inverseText: palette.terminalBlack,
    focus: palette.screenWhite,
    selection: 'rgba(250,250,250,0.18)',
    terminalBg: palette.terminalBlack,
    terminalFg: palette.screenWhite,
    connected: palette.connected,
    reconnecting: palette.reconnecting,
    error: palette.error,
  },
  light: {
    bg: palette.screenWhite,
    surface: palette.white,
    elevated: palette.white,
    border: palette.gray200,
    borderStrong: '#CFCFCF',
    text: palette.terminalBlack,
    textMuted: palette.gray500, // #8A8A8A não passa AA no claro; usar #6B6B6B
    textSubtle: palette.gray400,
    inverseBg: palette.terminalBlack,
    inverseText: palette.screenWhite,
    focus: palette.terminalBlack,
    selection: 'rgba(10,10,10,0.12)',
    terminalBg: palette.terminalBlack, // o terminal é sempre escuro
    terminalFg: palette.screenWhite,
    connected: '#16A34A',
    reconnecting: '#D97706',
    error: '#DC2626',
  },
};

/** Grid de 4px. Use as chaves, não os números. */
export const space = { 0: 0, 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40, 12: 48, 16: 64 } as const;

export const radius = { none: 0, sm: 4, md: 8, lg: 12, full: 9999 } as const;

export const fontFamily = {
  sans: 'Geist',
  mono: 'Geist Mono',
  // nomes PostScript para React Native (expo-font / UIAppFonts)
  native: {
    sans: 'Geist-Regular',
    sansMedium: 'Geist-Medium',
    sansSemiBold: 'Geist-SemiBold',
    mono: 'GeistMono-Regular',
    monoMedium: 'GeistMono-Medium',
  },
  webStack: {
    sans: 'Geist, system-ui, -apple-system, "Segoe UI", sans-serif',
    mono: '"Geist Mono", ui-monospace, "SF Mono", Menlo, Consolas, monospace',
  },
} as const;

export type TextVariant = 'title' | 'heading' | 'body' | 'label' | 'caption' | 'mono' | 'code';

export const typography: Record<TextVariant, { size: number; lineHeight: number; weight: 400 | 500 | 600; mono: boolean }> = {
  title: { size: 24, lineHeight: 32, weight: 600, mono: false },
  heading: { size: 16, lineHeight: 24, weight: 600, mono: false },
  body: { size: 14, lineHeight: 20, weight: 400, mono: false },
  label: { size: 13, lineHeight: 18, weight: 500, mono: false },
  caption: { size: 12, lineHeight: 16, weight: 400, mono: false },
  mono: { size: 13, lineHeight: 20, weight: 400, mono: true },
  code: { size: 12, lineHeight: 16, weight: 500, mono: true },
};

/** Altura de controles. Desktop é denso; toque precisa de 44pt (Apple HIG). */
export const control = {
  desktop: { sm: 28, md: 32, lg: 40 },
  touch: { sm: 40, md: 48, lg: 52 },
  minTouchTarget: 44,
} as const;

export const motion = {
  cursorBlinkMs: 530,
  typingMs: 45,
  typingJitterMs: 15,
  brailleFrameMs: 80,
  loaderDelayMs: 300, // nada de loader antes de 300ms
  splashMaxMs: 1200,
  fast: 120,
  base: 200,
  slow: 300,
  easing: [0.2, 0, 0, 1] as const, // cubic-bezier(.2,0,0,1)
  easingCss: 'cubic-bezier(.2,0,0,1)',
} as const;

export const zIndex = { base: 0, sticky: 10, dropdown: 100, modal: 1000, toast: 2000 } as const;

export const terminal = {
  fontSize: { desktop: 13, mobile: 12 },
  lineHeight: 1.25,
  cursorStyle: 'block' as const,
  cursorBlink: true,
  scrollback: 10000,
  // ANSI 16 cores: neutras e legíveis, só os estados têm cor viva
  ansi: {
    black: '#0A0A0A', red: '#EF4444', green: '#22C55E', yellow: '#F59E0B',
    blue: '#60A5FA', magenta: '#C084FC', cyan: '#22D3EE', white: '#E4E4E4',
    brightBlack: '#5C5C5C', brightRed: '#F87171', brightGreen: '#4ADE80', brightYellow: '#FBBF24',
    brightBlue: '#93C5FD', brightMagenta: '#D8B4FE', brightCyan: '#67E8F9', brightWhite: '#FAFAFA',
  },
} as const;

/** Tema pronto para o xterm.js (Electron) e para o xterm dentro da WebView (RN). */
export const xtermTheme = {
  background: themes.dark.terminalBg,
  foreground: themes.dark.terminalFg,
  cursor: palette.screenWhite,
  cursorAccent: palette.terminalBlack,
  selectionBackground: 'rgba(250,250,250,0.25)',
  ...terminal.ansi,
};

export const tokens = { palette, themes, space, radius, fontFamily, typography, control, motion, zIndex, terminal, xtermTheme };
export default tokens;
