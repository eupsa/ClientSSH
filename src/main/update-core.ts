import { UPDATE_REPO, type UpdateError, type UpdateMode } from '../shared/update.ts'

// Partes puras do atualizador (testáveis sem Electron).

export function updateMode(platform: NodeJS.Platform, env: NodeJS.ProcessEnv, packaged: boolean, hasPackageType: boolean): UpdateMode {
  if (!packaged) return 'off'
  // Squirrel.Mac só aceita atualização com a mesma assinatura Apple; assinatura ad-hoc falha ("did not pass validation")
  if (platform === 'darwin') return 'manual'
  // o .exe portátil não tem instalador para trocar
  if (platform === 'win32') return env.PORTABLE_EXECUTABLE_DIR ? 'manual' : 'auto'
  if (platform === 'linux') return env.APPIMAGE || hasPackageType ? 'auto' : 'manual'
  return 'off'
}

// 'none' = não há versão publicada utilizável: o usuário está na última, não é erro.
export function classifyUpdateError(e: unknown): UpdateError | 'none' {
  const err = e as { code?: string; message?: string; statusCode?: number } | undefined
  const code = err?.code ?? ''
  const msg = err?.message ?? String(e)
  if (['ERR_UPDATER_NO_PUBLISHED_VERSIONS', 'ERR_UPDATER_LATEST_VERSION_NOT_FOUND', 'ERR_UPDATER_CHANNEL_FILE_NOT_FOUND'].includes(code)) return 'none'
  // repositório sem release ainda: o feed vem vazio e o erro não tem código
  if (/No published versions on GitHub/.test(msg)) return 'none'
  if (/ENOTFOUND|EAI_AGAIN|ENETUNREACH|ECONNREFUSED|ECONNRESET|ETIMEDOUT|net::ERR_(INTERNET_DISCONNECTED|NAME_NOT_RESOLVED|NETWORK_CHANGED|CONNECTION|TIMED_OUT|PROXY)/.test(code + ' ' + msg)) return 'offline'
  return 'failed'
}

// Download manual: link direto pro arquivo da versão (nomes sem versão, C2).
export function manualDownloadUrl(platform: NodeJS.Platform, env: NodeJS.ProcessEnv, version: string): string {
  const base = `https://github.com/${UPDATE_REPO}/releases`
  const tag = `v${version.replace(/^v/, '')}`
  if (platform === 'darwin') return `${base}/download/${tag}/ClientSSH.dmg`
  if (platform === 'win32' && env.PORTABLE_EXECUTABLE_DIR) return `${base}/download/${tag}/ClientSSH-Portable.exe`
  return `${base}/tag/${tag}`
}
