import type { ErrorCode } from '../../shared/vault'

const MESSAGES: Record<ErrorCode, string> = {
  exists: 'Já existe um cofre neste computador.',
  missing: 'Cofre não encontrado.',
  locked: 'Cofre trancado. Desbloqueie para continuar.',
  'weak-password': 'Use pelo menos 8 caracteres.',
  'invalid-input': 'Dados inválidos. Confira os campos.',
  'invalid-key': 'Chave privada inválida. Use uma chave OpenSSH ou PEM.',
  'not-found': 'Item não encontrado.',
  'auth-failed': 'Senha incorreta.',
  corrupt: 'Cofre corrompido ou ilegível.',
  'newer-schema': 'Este cofre foi criado por uma versão mais nova do ClientSSH.',
  denied: 'Sem permissão.',
  failed: 'A operação falhou.',
  'session-closed': 'A conexão foi encerrada. Reconecte para continuar.',
  'bad-file': 'Arquivo inválido ou corrompido. Use um arquivo .clientssh exportado pelo app.',
  'key-needs-passphrase': 'Esta chave privada é protegida por passphrase. Informe a passphrase no campo abaixo da chave.',
  'bad-passphrase': 'Passphrase incorreta para esta chave privada.',
  'newer-file': 'Este arquivo foi exportado por uma versão mais nova do ClientSSH. Atualize o app para importar.'
}

export const errorMessage = (code: ErrorCode): string => MESSAGES[code]
