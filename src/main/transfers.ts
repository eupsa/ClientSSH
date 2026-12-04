import { randomUUID } from 'node:crypto'
import { mkdir, readdir, stat } from 'node:fs/promises'
import { basename, join, posix } from 'node:path'
import type { Direction, Protocol, Transfer } from '../shared/files'
import { remote, type Sftp } from './files.ts'
import { scpDownload, ScpError, scpErrorText, scpUpload, type Exec } from './scp.ts'

interface FileJob {
  from: string
  to: string
  size: number
}

export interface TransferDeps {
  getSftp: (sessionId: string) => Promise<Sftp>
  getExec: (sessionId: string) => Exec
  emit: (t: Transfer) => void
}

const CONCURRENCY = 2
const EMIT_MS = 120

// Fila de transferências. Pasta vira lista de arquivos (walk) e progresso soma tudo.
// shortcut: fastGet/fastPut não cancelam no meio; adicionar cancelamento com streams se pedirem.
export class TransferQueue {
  private items: Transfer[] = []
  private running = 0
  private deps: TransferDeps

  constructor(deps: TransferDeps) {
    this.deps = deps
  }

  list(): Transfer[] {
    return this.items.map((t) => ({ ...t }))
  }

  enqueue(
    sessionId: string,
    direction: Direction,
    fromDir: string,
    toDir: string,
    names: string[],
    protocol: Protocol = 'sftp',
    toSessionId?: string
  ): string[] {
    const join2 = direction === 'upload' ? join : posix.join
    const ids = names.map((name) => {
      const t: Transfer = {
        id: randomUUID(),
        sessionId,
        ...(direction === 'copy' ? { toSessionId } : {}),
        direction,
        protocol,
        name,
        from: join2(fromDir, name),
        to: toDir,
        transferred: 0,
        total: 0,
        status: 'queued'
      }
      this.items.push(t)
      this.deps.emit({ ...t })
      return t.id
    })
    this.pump()
    return ids
  }

  clearFinished(): void {
    this.items = this.items.filter((t) => t.status === 'queued' || t.status === 'running')
  }

  // Sessão caiu: o que ainda está na fila falha com mensagem clara.
  failSession(sessionId: string): void {
    for (const t of this.items) {
      if ((t.sessionId === sessionId || t.toSessionId === sessionId) && t.status === 'queued') {
        t.status = 'error'
        t.error = 'Conexão encerrada.'
        this.deps.emit({ ...t })
      }
    }
  }

  private pump(): void {
    while (this.running < CONCURRENCY) {
      const next = this.items.find((t) => t.status === 'queued')
      if (!next) return
      this.running++
      next.status = 'running'
      this.deps.emit({ ...next })
      void this.run(next).finally(() => {
        this.running--
        this.pump()
      })
    }
  }

  private async run(t: Transfer): Promise<void> {
    let last = 0
    const tick = (force = false): void => {
      const now = Date.now()
      if (force || now - last >= EMIT_MS) {
        last = now
        this.deps.emit({ ...t })
      }
    }
    try {
      if (t.protocol === 'scp') {
        const step = (sent: number, total: number): void => {
          t.transferred = sent
          t.total = total
          tick()
        }
        const exec = this.deps.getExec(t.sessionId)
        await (t.direction === 'download' ? scpDownload : scpUpload)(exec, t.from, t.to, step)
        t.status = 'done'
        tick(true)
        return
      }
      const sftp = await this.deps.getSftp(t.sessionId)
      if (t.direction === 'copy') {
        const dst = await this.deps.getSftp(t.toSessionId!)
        const jobs = await planCopy(sftp, dst, t.from, t.to)
        t.total = jobs.reduce((n, j) => n + j.size, 0)
        tick(true)
        let done = 0
        for (const j of jobs) {
          await copyFile(sftp, dst, j.from, j.to, (sent) => {
            t.transferred = done + sent
            tick()
          })
          done += j.size
          t.transferred = done
        }
        t.status = 'done'
        tick(true)
        return
      }
      const jobs = t.direction === 'download' ? await planDownload(sftp, t.from, t.to) : await planUpload(sftp, t.from, t.to)
      t.total = jobs.reduce((n, j) => n + j.size, 0)
      tick(true)
      let done = 0
      for (const j of jobs) {
        await new Promise<void>((res, rej) => {
          const step = (sent: number): void => {
            t.transferred = done + sent
            tick()
          }
          const cb = (err?: Error | null): void => (err ? rej(err) : res())
          if (t.direction === 'download') sftp.fastGet(j.from, j.to, { step }, cb)
          else sftp.fastPut(j.from, j.to, { step }, cb)
        })
        done += j.size
        t.transferred = done
      }
      t.status = 'done'
    } catch (e) {
      t.status = 'error'
      t.error = transferError(e)
    }
    tick(true)
  }
}

export function transferError(e: unknown): string {
  if (e instanceof ScpError) return scpErrorText(e)
  const code = (e as { code?: string | number })?.code
  if (code === 'EACCES' || code === 'EPERM' || code === 3) return 'Sem permissão.'
  if (code === 'ENOENT' || code === 2) return 'Arquivo não encontrado.'
  if (code === 'ENOSPC') return 'Sem espaço em disco.'
  if (code === 'session-closed') return 'Conexão encerrada.'
  return 'Falha na transferência.'
}

// Remoto → local. Cria as pastas locais durante o plano.
export async function planDownload(s: Sftp, from: string, toDir: string): Promise<FileJob[]> {
  const st = await remote.stat(s, from)
  const dest = join(toDir, posix.basename(from))
  if (!st.isDirectory()) return [{ from, to: dest, size: st.size }]
  await mkdir(dest, { recursive: true })
  const { entries } = await remote.list(s, from)
  const out: FileJob[] = []
  // links p/ pasta não são seguidos (evita loop); links p/ arquivo baixam o conteúdo
  for (const e of entries) {
    if (e.type === 'link' && e.isDir) continue
    out.push(...(await planDownload(s, posix.join(from, e.name), dest)))
  }
  return out
}

// Pasta remota: cria; se já existe, segue; outro erro propaga.
async function ensureDir(s: Sftp, dir: string): Promise<void> {
  await remote.mkdir(s, dir).catch(async (e) => {
    const exists = await remote.stat(s, dir).then((x) => x.isDirectory(), () => false)
    if (!exists) throw e
  })
}

// Servidor → servidor. Cria as pastas no destino durante o plano; links p/ pasta não são seguidos.
export async function planCopy(src: Sftp, dst: Sftp, from: string, toDir: string): Promise<FileJob[]> {
  const st = await remote.stat(src, from)
  const dest = posix.join(toDir, posix.basename(from))
  if (!st.isDirectory()) return [{ from, to: dest, size: st.size }]
  await ensureDir(dst, dest)
  const { entries } = await remote.list(src, from)
  const out: FileJob[] = []
  for (const e of entries) {
    if (e.type === 'link' && e.isDir) continue
    out.push(...(await planCopy(src, dst, posix.join(from, e.name), dest)))
  }
  return out
}

// Lê do SFTP de origem e escreve no de destino em fluxo: nada passa pelo disco deste computador.
function copyFile(src: Sftp, dst: Sftp, from: string, to: string, step: (sent: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const r = src.createReadStream(from)
    const w = dst.createWriteStream(to)
    let sent = 0
    const fail = (e: unknown): void => {
      r.destroy()
      w.destroy()
      reject(e)
    }
    r.on('data', (c: Buffer) => {
      sent += c.length
      step(sent)
    })
    r.on('error', fail)
    w.on('error', fail)
    w.on('close', () => resolve())
    r.pipe(w)
  })
}

// Local → remoto. Cria as pastas remotas durante o plano.
export async function planUpload(s: Sftp, from: string, toDir: string): Promise<FileJob[]> {
  const st = await stat(from)
  const dest = posix.join(toDir, basename(from))
  if (!st.isDirectory()) return [{ from, to: dest, size: st.size }]
  await ensureDir(s, dest)
  const out: FileJob[] = []
  for (const d of await readdir(from, { withFileTypes: true })) {
    if (d.isSymbolicLink()) continue
    out.push(...(await planUpload(s, join(from, d.name), dest)))
  }
  return out
}
