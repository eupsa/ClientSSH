// Atalhos globais. No mac ⌘; no Win/Linux Ctrl (Ctrl+K fora do terminal, p/ não roubar o readline).
export const IS_MAC = navigator.platform.toLowerCase().includes('mac')
export const MOD = IS_MAC ? '⌘' : 'Ctrl+'

export const isMod = (e: KeyboardEvent): boolean => (IS_MAC ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey) && !e.altKey

// ⌘K / Ctrl+Shift+K (qualquer lugar) / Ctrl+K (fora do terminal)
export function isPaletteKey(e: KeyboardEvent, inTerminal: boolean): boolean {
  if (!isMod(e) || e.key.toLowerCase() !== 'k') return false
  return IS_MAC ? !e.shiftKey : e.shiftKey || !inTerminal
}

export const isSettingsKey = (e: KeyboardEvent): boolean => isMod(e) && !e.shiftKey && e.key === ','
