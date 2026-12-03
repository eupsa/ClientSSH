import { safeStorage, systemPreferences } from 'electron'
import { readFile, rm, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { VaultError, atomicWrite } from './vault.ts'

// Touch ID (SPEC §I.bio, V17): a chave de dados fica cifrada pelo safeStorage (Keychain) em bio.bin
// e só é lida depois que o Touch ID confirma. Windows Hello/Linux: o Electron não tem API.
export class Biometric {
  readonly file: string

  constructor(dir: string) {
    this.file = join(dir, 'bio.bin')
  }

  // Não toca no safeStorage aqui: acessar o Keychain pode abrir pedido de permissão do macOS (B4).
  available(): boolean {
    return process.platform === 'darwin' && systemPreferences.canPromptTouchID()
  }

  async enabled(): Promise<boolean> {
    return this.available() && stat(this.file).then(() => true, () => false)
  }

  async enable(dk: Buffer): Promise<void> {
    try {
      await this.prompt('ativar o desbloqueio com Touch ID')
      if (!(await safeStorage.isAsyncEncryptionAvailable())) throw new VaultError('failed')
      await atomicWrite(this.file, await safeStorage.encryptStringAsync(dk.toString('base64')))
    } finally {
      dk.fill(0)
    }
  }

  async read(): Promise<Buffer> {
    await this.prompt('desbloquear o cofre')
    const { result } = await safeStorage.decryptStringAsync(await readFile(this.file))
    return Buffer.from(result, 'base64')
  }

  disable(): Promise<void> {
    return rm(this.file, { force: true })
  }

  private async prompt(reason: string): Promise<void> {
    if (!this.available()) throw new VaultError('denied')
    try {
      await systemPreferences.promptTouchID(reason)
    } catch {
      throw new VaultError('denied') // cancelou ou falhou
    }
  }
}
