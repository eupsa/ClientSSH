// ClientSSH UI — componentes React Native (Expo / bare).
// Mesma API de props do pacote web. Metro resolve este arquivo pela condição "react-native".
import React, { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  AccessibilityInfo, ActivityIndicator, Modal, Pressable, StyleSheet, Text as RNText, TextInput, View, useColorScheme,
  type StyleProp, type TextStyle, type ViewStyle,
} from 'react-native';
import { control, fontFamily, palette, radius, space, themes, typography, type ThemeColors, type ThemeName, type TextVariant } from '../tokens';
import {
  BRAILLE_FRAMES, HANDSHAKE_STEPS, asciiBar, clampPercent, connectionLabel, formatAddress, formatLatency,
  useBlink, useDelayedVisible, useFrame, useTyping,
  type ButtonBaseProps, type ConnectionState, type DialogBaseProps, type EmptyStateBaseProps, type HostRowBaseProps, type InputBaseProps,
} from '../core';

export * from '../tokens';
export * from '../core';

/** Passe para useFonts() do expo-font antes de renderizar a UI. */
export const fontAssets = {
  'Geist-Regular': require('../../fonts/Geist-Regular.ttf'),
  'Geist-Medium': require('../../fonts/Geist-Medium.ttf'),
  'Geist-SemiBold': require('../../fonts/Geist-SemiBold.ttf'),
  'GeistMono-Regular': require('../../fonts/GeistMono-Regular.ttf'),
  'GeistMono-Medium': require('../../fonts/GeistMono-Medium.ttf'),
};

/* ---------- Tema ---------- */

type ThemePref = ThemeName | 'system';
const ThemeCtx = createContext<{ theme: ThemeName; pref: ThemePref; setPref: (p: ThemePref) => void }>({
  theme: 'dark', pref: 'system', setPref: () => {},
});

export function ThemeProvider({ children, defaultPref = 'dark' }: { children: ReactNode; defaultPref?: ThemePref }) {
  const [pref, setPref] = useState<ThemePref>(defaultPref);
  const sys = useColorScheme() === 'light' ? 'light' : 'dark';
  const theme = pref === 'system' ? sys : pref;
  return <ThemeCtx.Provider value={{ theme, pref, setPref }}>{children}</ThemeCtx.Provider>;
}

export function useTheme(): { theme: ThemeName; pref: ThemePref; setPref: (p: ThemePref) => void; colors: ThemeColors } {
  const ctx = useContext(ThemeCtx);
  return { ...ctx, colors: themes[ctx.theme] };
}

export function useReducedMotion(): boolean {
  const [r, setR] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setR);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setR);
    return () => sub.remove();
  }, []);
  return r;
}

function fontFor(v: TextVariant): string {
  const t = typography[v];
  if (t.mono) return t.weight >= 500 ? fontFamily.native.monoMedium : fontFamily.native.mono;
  return t.weight === 600 ? fontFamily.native.sansSemiBold : t.weight === 500 ? fontFamily.native.sansMedium : fontFamily.native.sans;
}

export function textStyle(v: TextVariant): TextStyle {
  const t = typography[v];
  // No RN o peso vem do arquivo da fonte; não setar fontWeight evita fallback para a fonte do sistema.
  // No toque a tela fica mais longe que no desktop e os textos pequenos sobem 2px.
  const up = t.size < 16 ? 2 : 0;
  return { fontFamily: fontFor(v), fontSize: t.size + up, lineHeight: t.lineHeight + up };
}

/* ---------- Primitivos ---------- */

export interface TextProps { variant?: TextVariant; muted?: boolean; selectable?: boolean; children?: ReactNode; style?: StyleProp<TextStyle>; numberOfLines?: number; accessibilityLabel?: string }
export function Text({ variant = 'body', muted, selectable, children, style, numberOfLines, accessibilityLabel }: TextProps) {
  const { colors } = useTheme();
  return (
    <RNText
      selectable={selectable}
      numberOfLines={numberOfLines}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole={variant === 'title' || variant === 'heading' ? 'header' : undefined}
      style={[textStyle(variant), { color: muted ? colors.textMuted : colors.text }, style]}
    >
      {children}
    </RNText>
  );
}

export interface ButtonProps extends ButtonBaseProps { children?: ReactNode; icon?: ReactNode; style?: StyleProp<ViewStyle> }
export function Button({ variant = 'secondary', size = 'md', loading, disabled, accessibilityLabel, onPress, children, icon, style }: ButtonProps) {
  const { colors } = useTheme();
  const off = disabled || loading;
  const fg = variant === 'primary' ? colors.inverseText : variant === 'danger' ? colors.error : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      disabled={off}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [
        s.btn,
        { height: control.touch[size], paddingHorizontal: size === 'sm' ? space[3] : space[4] },
        variant === 'primary' && { backgroundColor: colors.inverseBg },
        variant === 'secondary' && { backgroundColor: colors.border },
        variant === 'danger' && { borderColor: colors.error, borderWidth: 1 },
        pressed && !off && { opacity: 0.7 },
        off && { opacity: 0.4 },
        style,
      ]}
    >
      {loading ? <ActivityIndicator size="small" color={fg} /> : icon}
      {children != null && <RNText style={[textStyle('label'), { fontFamily: fontFamily.native.sansSemiBold, color: fg, fontSize: size === 'sm' ? 15 : 16 }]}>{children}</RNText>}
    </Pressable>
  );
}

export interface InputProps extends InputBaseProps { autoFocus?: boolean; onSubmit?: () => void }
export function Input({ label, hint, error, mono, value, placeholder, secure, disabled, onChangeText, onBlur, keyboardType, autoFocus, onSubmit }: InputProps) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      {label && <Text variant="label">{label}</Text>}
      <TextInput
        accessibilityLabel={label}
        value={value}
        placeholder={placeholder}
        placeholderTextColor={colors.textSubtle}
        secureTextEntry={secure}
        editable={!disabled}
        autoFocus={autoFocus}
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        onChangeText={onChangeText}
        onSubmitEditing={onSubmit}
        onFocus={() => setFocused(true)}
        onBlur={() => { setFocused(false); onBlur?.(); }}
        keyboardType={keyboardType === 'numeric' ? 'number-pad' : 'default'}
        style={[
          s.input,
          textStyle(mono ? 'mono' : 'body'),
          { fontSize: 16 /* <16 faz o iOS dar zoom */, color: colors.text, backgroundColor: colors.surface,
            borderColor: error ? colors.error : focused ? colors.focus : colors.borderStrong, opacity: disabled ? 0.4 : 1 },
        ]}
      />
      {(error || hint) && <Text variant="caption" style={error ? { color: colors.error } : { color: colors.textMuted }}>{error ?? hint}</Text>}
    </View>
  );
}

export function Dialog({ open, title, description, confirmLabel, cancelLabel, destructive, onConfirm, onCancel }: DialogBaseProps) {
  const { colors } = useTheme();
  const reduce = useReducedMotion();
  return (
    <Modal visible={open} transparent statusBarTranslucent animationType={reduce ? 'none' : 'fade'} onRequestClose={onCancel}>
      <View style={s.overlay}>
        <Pressable accessible={false} onPress={onCancel} style={s.scrim} />
        <View accessibilityViewIsModal style={[s.card, s.dialog, { backgroundColor: colors.elevated, borderColor: colors.border }]}>
          <Text variant="heading">{title}</Text>
          {description && <Text muted>{description}</Text>}
          <View style={s.actions}>
            <Button variant="ghost" onPress={onCancel}>{cancelLabel}</Button>
            <Button variant={destructive ? 'danger' : 'primary'} onPress={onConfirm}>{confirmLabel}</Button>
          </View>
        </View>
      </View>
    </Modal>
  );
}

export function Card({ children, style }: { children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  return <View style={[s.card, { backgroundColor: colors.surface, borderColor: colors.border }, style]}>{children}</View>;
}

export function StatusDot({ state = 'idle' }: { state?: ConnectionState }) {
  const { colors } = useTheme();
  const reduce = useReducedMotion();
  const blinking = (state === 'reconnecting' || state === 'connecting') && !reduce;
  const on = useBlink(blinking);
  const bg = state === 'connected' ? colors.connected : state === 'error' ? colors.error
    : state === 'idle' ? colors.textSubtle : colors.reconnecting;
  return <View accessibilityRole="image" accessibilityLabel={connectionLabel[state]} style={[s.dot, { backgroundColor: bg, opacity: on ? 1 : 0 }]} />;
}

export function HostRow({ name, user, hostname, port, state = 'idle', latencyMs, selected, onPress }: HostRowBaseProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${name}, ${connectionLabel[state]}`}
      onPress={onPress}
      style={({ pressed }) => [s.host, (pressed || selected) && { backgroundColor: colors.elevated }]}
    >
      <StatusDot state={state} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text variant="label" numberOfLines={1}>{name}</Text>
        <Text variant="code" muted numberOfLines={1}>{formatAddress({ user, hostname, port })}</Text>
      </View>
      {state !== 'idle' && <Text variant="code" muted>{state === 'connected' ? formatLatency(latencyMs) : connectionLabel[state]}</Text>}
    </Pressable>
  );
}

/** Atalhos de teclado não existem no toque. Mantido para a API ficar igual. */
export function Kbd(_: { children: ReactNode }) { return null; }

export function EmptyState({ title, description, actionLabel, onAction }: EmptyStateBaseProps) {
  return (
    <View style={{ alignItems: 'center', gap: space[3], padding: space[12] }}>
      <ClientSSHSymbol size={40} />
      <Text variant="heading" style={{ textAlign: 'center' }}>{title}</Text>
      {description && <Text muted style={{ textAlign: 'center' }}>{description}</Text>}
      {actionLabel && <Button variant="primary" onPress={onAction}>{actionLabel}</Button>}
    </View>
  );
}

/* ---------- Marca e loaders ---------- */
// Símbolo desenhado com Views (sem react-native-svg) para não exigir dependência nativa extra.
export function ClientSSHSymbol({ size = 48, cursorVisible = true, color }: { size?: number; cursorVisible?: boolean; color?: string }) {
  const { colors } = useTheme();
  const c = color ?? colors.text;
  const k = size / 100; const w = 9 * k; const len = 18 * Math.SQRT2 * k + w / 2;
  const arm = (y: number, deg: number): ViewStyle => ({
    position: 'absolute', width: len, height: w, backgroundColor: c,
    left: 36 * k - len / 2, top: y * k - w / 2, transform: [{ rotate: `${deg}deg` }],
  });
  return (
    <View style={{ width: size, height: size }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={arm(41, 45)} />
      <View style={arm(59, -45)} />
      <View style={{ position: 'absolute', left: 53 * k, top: 60 * k, width: 22 * k, height: w, backgroundColor: c, opacity: cursorVisible ? 1 : 0 }} />
    </View>
  );
}

export function CursorLoader({ size = 48 }: { size?: number }) {
  const on = useBlink(!useReducedMotion());
  return <View accessibilityRole="progressbar" accessibilityLabel="Carregando"><ClientSSHSymbol size={size} cursorVisible={on} /></View>;
}

export function Braille({ label }: { label: string }) {
  const i = useFrame(BRAILLE_FRAMES.length, !useReducedMotion());
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={label || 'Carregando'} style={{ flexDirection: 'row', gap: space[2], alignItems: 'center' }}>
      <Text variant="mono">{BRAILLE_FRAMES[i]}</Text>{label ? <Text variant="mono">{label}</Text> : null}
    </View>
  );
}

export function Typing({ text, loop = true }: { text: string; loop?: boolean }) {
  const reduce = useReducedMotion();
  const shown = useTyping(text, !reduce, loop);
  const on = useBlink(!reduce);
  return <Text variant="mono" accessibilityLabel={text}>{shown}<RNText style={{ opacity: on ? 1 : 0 }}>▁</RNText></Text>;
}

export function Handshake({ step }: { step: number }) {
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={HANDSHAKE_STEPS[Math.min(step, 3)]} style={{ gap: space[1] }}>
      {HANDSHAKE_STEPS.map((st, i) => (
        <View key={st} style={{ flexDirection: 'row', gap: space[2], opacity: i <= step ? 1 : 0.35 }}>
          {i === step ? <Braille label="" /> : <Text variant="mono">{i < step ? '✓' : ' '}</Text>}
          <Text variant="mono">{st}</Text>
        </View>
      ))}
    </View>
  );
}

export function Progress({ value, label }: { value: number; label?: string }) {
  const p = clampPercent(value);
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: p }}>
      {label && <Text variant="mono" muted>{label}</Text>}
      <Text variant="mono">{asciiBar(p, 16)}</Text>
    </View>
  );
}

export function Skeleton({ rows = 3 }: { rows?: number }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: space[2], width: '100%' }} accessibilityElementsHidden>
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={{ height: 12, borderRadius: radius.sm, backgroundColor: colors.border, width: `${90 - (i % 3) * 18}%` }} />
      ))}
    </View>
  );
}

export function Delayed({ active, children }: { active: boolean; children: ReactNode }) {
  return useDelayedVisible(active) ? <>{children}</> : null;
}

const s = StyleSheet.create({
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[2], borderRadius: radius.lg, minWidth: control.minTouchTarget },
  input: { height: control.touch.md, paddingHorizontal: space[3], borderRadius: radius.md, borderWidth: 1 },
  card: { borderWidth: 1, borderRadius: radius.lg, padding: space[4] },
  overlay: { flex: 1, justifyContent: 'center', padding: space[6] },
  scrim: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: palette.terminalBlack, opacity: 0.7 },
  dialog: { gap: space[3] },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: space[2] },
  dot: { width: 8, height: 8, borderRadius: 4 },
  host: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: control.minTouchTarget, paddingHorizontal: space[4], paddingVertical: space[2], borderRadius: radius.md },
});
