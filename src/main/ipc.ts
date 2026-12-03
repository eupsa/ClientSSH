import { ipcMain, powerMonitor, type BrowserWindow } from 'electron'
import { Vault, VaultError } from './vault.ts'
import { MIN_PASSWORD, type Result, type VaultStatus } from '../shared/vault'

// Fronteira de confiança: tudo que vem do renderer é validado aqui (SPEC §V10).
function password(v: unknown): string {
  if (typeof v !== 'string' || v.length === 0 || v.length > 1024) {
    throw new VaultError('invalid-input')
  }
  return v
}

async function run(fn: () => Promise<void> | void): Promise<Result> {
  try {
    await fn()
    return { ok: true }
  } catch (e) {
    if (e instanceof VaultError) return { ok: false, error: e.code }
    console.error('vault: erro inesperado', e instanceof Error ? e.name : typeof e)
    return { ok: false, error: 'corrupt' }
  }
}

export function registerVaultIpc(vault: Vault, getWindow: () => BrowserWindow | null): void {
  vault.onLock = () => getWindow()?.webContents.send('vault:locked')

  ipcMain.handle(
    'vault:status',
    async (): Promise<VaultStatus> => ({ exists: await vault.exists(), unlocked: vault.unlocked })
  )
  ipcMain.handle('vault:create', (_e, pw: unknown) =>
    run(() => {
      const p = password(pw)
      if (p.length < MIN_PASSWORD) throw new VaultError('weak-password')
      return vault.create(p)
    })
  )
  ipcMain.handle('vault:unlock', (_e, pw: unknown) => run(() => vault.unlock(password(pw))))
  ipcMain.handle('vault:lock', () => run(() => vault.lock()))
  ipcMain.on('vault:activity', () => vault.touch())

  // Tela bloqueada ou suspensão também trancam o cofre.
  powerMonitor.on('lock-screen', () => vault.lock())
  powerMonitor.on('suspend', () => vault.lock())
}
