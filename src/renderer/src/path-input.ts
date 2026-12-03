// Caminho digitado/colado na barra do painel de arquivos → caminho absoluto, ou null se não der.
// Aceita aspas em volta, ~ (home do lado), relativo à pasta atual e, no Windows, / como separador.
export function resolvePathInput(raw: string, cur: string, home: string, sep: string): string | null {
  let s = raw.trim().replace(/^(['"])(.*)\1$/, '$2').trim()
  if (!s) return null
  if (sep === '\\') s = s.replace(/\//g, '\\')
  if (s === '~') return home
  if (s.startsWith('~' + sep)) s = home.replace(/[\\/]+$/, '') + s.slice(1)
  const abs = sep === '\\' ? /^[A-Za-z]:\\?/.test(s) || s.startsWith('\\\\') : s.startsWith('/')
  if (!abs) s = cur.replace(/[\\/]+$/, '') + sep + s
  if (sep === '\\' && /^[A-Za-z]:$/.test(s)) s += '\\'
  return s
}
