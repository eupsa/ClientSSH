import { randomUUID } from 'node:crypto'
import { Client, type ClientChannel, type ConnectConfig, type SFTPWrapper } from 'ssh2'
import type { SshPrefs } from '../shared/prefs'
import type { Connection } from './vault.ts'
import { checkHostKey, fingerprint, hostId, keyType } from './hostkey.ts'
import type { HostKeyPrompt, SessionStatus } from '../shared/ssh'
import { Flow } from './flow.ts'

// Prefs → ssh2. keepalive 0 desliga; sem resposta a keepaliveMax pings seguidos → cai.
export function timing(p: SshPrefs): Pick<ConnectConfig, 'readyTimeout' | 'keepaliveInterval' | 'keepaliveCountMax'> {
  return { readyTimeout: p.connectTimeoutSec * 1000, keepaliveInterval: p.keepaliveSec * 1000, keepaliveCountMax: p.keepaliveMax }
}

export interface SshDeps {
  getConnection: (id: string) => Connection | undefined
  sshPrefs: () => SshPrefs
  knownHosts: () => Record<string, string>
  saveHostKey: (id: string, fp: string) => Promise<void>
  askHostKey: (p: HostKeyPrompt) => Promise<boolean>
  onData: (sessionId: string, data: Uint8Array) => void
  onStatus: (sessionId: string, status: SessionStatus, message?: string, retry?: boolean) => void
}

interface Session {
  client: Client
  stream?: ClientChannel
  closed: boolean
  rejected?: boolean
  ready?: boolean
  sftp?: Promise<SFTPWrapper>
  flow?: Flow
}

const MAX_DIM = 1000

// Traduz erros do ssh2 p/ pt-BR. Nunca repassa a mensagem crua (pode ecoar dados do servidor).
export function errorText(e: unknown): string {
  const err = e as { level?: string; code?: string; message?: string }
  if (err?.level === 'client-authentication') return 'Autenticação falhou. Confira usuário, senha ou chave.'
  if (err?.code === 'ENOTFOUND' || err?.code === 'EAI_AGAIN') return 'Host não encontrado.'
  if (err?.code === 'ECONNREFUSED') return 'Conexão recusada pelo servidor.'
  if (err?.code === 'ETIMEDOUT' || err?.level === 'client-timeout') return 'Tempo esgotado ao conectar.'
  if (err?.code === 'EHOSTUNREACH' || err?.code === 'ENETUNREACH') return 'Host inacessível.'
  if (err?.code === 'ECONNRESET') return 'Conexão encerrada pelo servidor.'
  if (err?.code === 'host-key-rejected') return 'Chave do servidor não confirmada. Conexão cancelada.'
  const msg = err?.message ?? ''
  if (/no passphrase given/i.test(msg)) return 'A chave é protegida por passphrase. Edite a conexão e informe a passphrase.'
  if (/bad passphrase/i.test(msg)) return 'Passphrase incorreta. Edite a conexão e confira a passphrase da chave.'
  if (/passphrase/i.test(msg)) return 'Passphrase da chave ausente ou incorreta.'
  if (/privateKey|private key/i.test(msg)) return 'Não foi possível ler a chave privada.'
  return 'Falha na conexão SSH.'
}

// V26: só queda/falha de rede reconecta sozinha. Auth, chave ilegível e host key nunca.
export function retryable(e: unknown): boolean {
  const err = e as { level?: string; code?: string }
  if (err?.level === 'client-timeout') return true // inclui keepalive sem resposta
  return ['ECONNRESET', 'ETIMEDOUT', 'ECONNREFUSED', 'ECONNABORTED', 'EPIPE', 'EHOSTUNREACH', 'ENETUNREACH', 'ENOTFOUND', 'EAI_AGAIN'].includes(err?.code ?? '')
}

export class SshManager {
  private sessions = new Map<string, Session>()
  private deps: SshDeps

  constructor(deps: SshDeps) {
    this.deps = deps
  }

  open(connectionId: string, cols: number, rows: number): string {
    const c = this.deps.getConnection(connectionId)
    if (!c) throw new Error('not-found')
    const id = randomUUID()
    const client = new Client()
    const s: Session = { client, closed: false }
    this.sessions.set(id, s)
    const status = (st: SessionStatus, msg?: string, retry?: boolean): void => {
      if (!s.closed) this.deps.onStatus(id, st, msg, retry)
    }

    const hid = hostId(c.host, c.port)
    const config: ConnectConfig = {
      host: c.host,
      port: c.port,
      username: c.username,
      ...timing(this.deps.sshPrefs()),
      // V7: chave nova pergunta; chave diferente da salva bloqueia até o usuário aceitar.
      hostVerifier: (key: Buffer, verify: (ok: boolean) => void) => {
        const fp = fingerprint(key)
        const known = this.deps.knownHosts()
        const st = checkHostKey(known, hid, fp)
        if (st === 'known') return verify(true)
        status('verifying')
        this.deps
          .askHostKey({
            sessionId: id,
            host: c.host,
            port: c.port,
            keyType: keyType(key),
            fingerprint: fp,
            previous: st === 'changed' ? known[hid] : undefined
          })
          .then(async (ok) => {
            // cofre trancado no meio: conecta mesmo assim, só não salva
            if (ok) await this.deps.saveHostKey(hid, fp).catch(() => {})
            else s.rejected = true
            verify(ok)
          })
          .catch(() => verify(false))
      }
    }
    if (c.authType === 'password') config.password = c.password
    else {
      config.privateKey = c.privateKey
      if (c.passphrase) config.passphrase = c.passphrase
    }

    client
      .on('ready', () => {
        client.shell({ term: 'xterm-256color', cols: dim(cols, 80), rows: dim(rows, 24) }, (err, stream) => {
          if (err) {
            status('error', 'O servidor recusou abrir o terminal.')
            return this.close(id)
          }
          s.stream = stream
          s.ready = true
          status('ready')
          const flow = (s.flow = new Flow(
            () => (stream.pause(), stream.stderr.pause()),
            () => (stream.resume(), stream.stderr.resume())
          ))
          const out = (d: Buffer): void => {
            flow.sent(d.length)
            this.deps.onData(id, d)
          }
          stream.on('data', out)
          stream.stderr.on('data', out)
          stream.on('close', () => {
            status('closed', 'Sessão encerrada.')
            this.close(id)
          })
        })
      })
      .on('error', (e) => {
        status('error', s.rejected ? errorText({ code: 'host-key-rejected' }) : errorText(e), !s.rejected && retryable(e))
        this.close(id)
      })
      .on('close', () => {
        // socket caiu com o shell aberto (o exit do shell fecha o stream antes e já encerrou a sessão)
        status('closed', 'Conexão encerrada.', s.ready === true)
        this.close(id)
      })

    status('connecting')
    try {
      client.connect(config)
    } catch (e) {
      // chave ilegível / passphrase errada estouram aqui, síncrono
      queueMicrotask(() => {
        status('error', errorText(e))
        this.close(id)
      })
    }
    return id
  }

  // Canal SFTP na mesma conexão SSH, aberto sob demanda e reaproveitado.
  sftp(id: string): Promise<SFTPWrapper> {
    const s = this.sessions.get(id)
    if (!s?.ready) return Promise.reject(Object.assign(new Error('session-closed'), { code: 'session-closed' }))
    s.sftp ??= new Promise<SFTPWrapper>((res, rej) => s.client.sftp((err, w) => (err ? rej(err) : res(w))))
    s.sftp.catch(() => (s.sftp = undefined))
    return s.sftp
  }

  // Comando remoto num canal à parte (SCP). Só comandos fixos montados no main (V10).
  exec(id: string, cmd: string): Promise<ClientChannel> {
    const s = this.sessions.get(id)
    if (!s?.ready) return Promise.reject(Object.assign(new Error('session-closed'), { code: 'session-closed' }))
    return new Promise((res, rej) => s.client.exec(cmd, (err, ch) => (err ? rej(err) : res(ch))))
  }

  write(id: string, data: string): void {
    this.sessions.get(id)?.stream?.write(data)
  }

  // V25: renderer confirmou que o xterm processou n bytes
  ack(id: string, n: number): void {
    this.sessions.get(id)?.flow?.acked(n)
  }

  resize(id: string, cols: number, rows: number): void {
    this.sessions.get(id)?.stream?.setWindow(dim(rows, 24), dim(cols, 80), 0, 0)
  }

  close(id: string): void {
    const s = this.sessions.get(id)
    if (!s) return
    s.closed = true
    this.sessions.delete(id)
    s.client.end()
  }

  closeAll(): void {
    for (const id of [...this.sessions.keys()]) this.close(id)
  }
}

function dim(n: number, fallback: number): number {
  return Number.isInteger(n) && n > 0 && n <= MAX_DIM ? n : fallback
}
