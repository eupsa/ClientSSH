// Filtro da paleta ⌘K: cada palavra digitada tem de aparecer inteira no texto do item (sem acento, sem caixa).
// O padrão do cmdk é aproximado demais ("tour" casava com "Porta mortauser").
const fold = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

export function paletteFilter(value: string, search: string, keywords?: string[]): number {
  const hay = fold([value, ...(keywords ?? [])].join(' '))
  const words = fold(search).split(/\s+/).filter(Boolean)
  return words.every((w) => hay.includes(w)) ? 1 : 0
}
