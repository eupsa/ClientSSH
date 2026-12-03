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

  available(): boolean {
    return process.platform === 'darwin' && systemPreferences.canPromptTouchID() && safeStorage.isEncryptionAvailable()
  }

  async enabled(): Promise<boolean> {
    return this.available() && stat(this.file).then(() => true, () => false)
  }

  async enable(dk: Buffer): Promise<void> {
    try {
      await this.prompt('ativar o desbloqueio com Touch ID')
      await atomicWrite(this.file, safeStorage.encryptString(dk.toString('base64')))
    } finally {
      dk.fill(0)
    }
  }

  async read(): Promise<Buffer> {
    await this.prompt('desbloquear o cofre')
    return Buffer.from(safeStorage.decryptString(await readFile(this.file)), 'base64')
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
