import { createReadStream, createWriteStream } from 'node:fs'
import { mkdir, readdir, stat } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { once } from 'node:events'
import type { Duplex } from 'node:stream'

// SCP clássico (protocolo rcp) sobre um canal exec do ssh2. Usado quando o servidor não tem SFTP.
// O comando remoto é fixo (`scp -f`/`scp -t`); o caminho vai entre aspas simples, já validado em paths.ts.

export type Exec = (cmd: string) => Promise<Duplex & { on(ev: 'exit', cb: (code: number | null) => void): unknown }>
export type Progress = (transferred: number, total: number) => void

export class ScpError extends Error {
  readonly exitCode?: number | null
  constructor(message: string, exitCode?: number | null) {
    super(message)
    this.name = 'ScpError'
    this.exitCode = exitCode
  }
}

export function quote(p: string): string {
  return `'${p.replace(/'/g, `'\\''`)}'`
}

// Nome vindo do servidor: nada de separador nem "..", senão escreveria fora da pasta escolhida.
function safeName(n: string): string {
  if (!n || n === '.' || n === '..' || /[/\\\0]/.test(n)) throw new ScpError('nome inválido do servidor')
  return n
}

const HIGH_WATER = 1024 * 1024

// Leitor sob demanda de um stream: bytes, linhas e blocos.
class Reader {
  private buf: Buffer = Buffer.alloc(0)
  private ended = false
  private wake: (() => void) | null = null

  private s: Duplex

  constructor(s: Duplex) {
    this.s = s
    s.on('data', (c: Buffer) => {
      this.buf = this.buf.length ? Buffer.concat([this.buf, c]) : c
      if (this.buf.length > HIGH_WATER) s.pause()
      this.notify()
    })
    const end = (): void => {
      this.ended = true
      this.notify()
    }
    s.on('end', end)
    s.on('close', end)
  }

  private notify(): void {
    const w = this.wake
    this.wake = null
    w?.()
  }

  private async fill(): Promise<boolean> {
    while (!this.buf.length) {
      if (this.ended) return false
      this.s.resume()
      await new Promise<void>((r) => (this.wake = r))
    }
    return true
  }

  // -1 = fim do stream
  async byte(): Promise<number> {
    if (!(await this.fill())) return -1
    const b = this.buf[0]
    this.buf = this.buf.subarray(1)
    return b
  }

  async line(): Promise<string> {
    const parts: Buffer[] = []
    for (;;) {
      if (!(await this.fill())) throw new ScpError('conexão encerrada')
      const i = this.buf.indexOf(10)
      if (i >= 0) {
        parts.push(this.buf.subarray(0, i))
        this.buf = this.buf.subarray(i + 1)
        return Buffer.concat(parts).toString('utf8')
      }
      parts.push(this.buf)
      this.buf = Buffer.alloc(0)
    }
  }

  async chunk(max: number): Promise<Buffer> {
    if (!(await this.fill())) throw new ScpError('conexão encerrada')
    const c = this.buf.subarray(0, max)
    this.buf = this.buf.subarray(c.length)
    return c
  }
}

async function ack(r: Reader): Promise<void> {
  const b = await r.byte()
  if (b === 0) return
  if (b === -1) throw new ScpError('conexão encerrada')
  throw new ScpError(b === 1 || b === 2 ? await r.line() : 'resposta inválida do servidor')
}

function exitOf(ch: Awaited<ReturnType<Exec>>): Promise<number | null> {
  return new Promise((res) => {
    let code: number | null = null
    ch.on('exit', (c) => (code = c))
    ch.on('close', () => res(code))
  })
}

async function write(ch: Duplex, data: Buffer | string): Promise<void> {
  if (!ch.write(data)) await once(ch, 'drain')
}

// Servidor → pasta local. Total cresce conforme o servidor anuncia os arquivos.
export async function scpDownload(exec: Exec, from: string, toDir: string, progress: Progress): Promise<void> {
  const ch = await exec(`scp -r -f ${quote(from)}`)
  const exit = exitOf(ch)
  const r = new Reader(ch)
  const dirs = [toDir]
  let total = 0
  let done = 0
  try {
    await write(ch, '\0')
    for (;;) {
      const b = await r.byte()
      if (b === -1) break
      if (b === 1 || b === 2) throw new ScpError(await r.line())
      const line = String.fromCharCode(b) + (await r.line())
      const cur = dirs[dirs.length - 1]
      if (line[0] === 'E') {
        if (dirs.length === 1) throw new ScpError('resposta inválida do servidor')
        dirs.pop()
      } else if (line[0] === 'D' || line[0] === 'C') {
        const m = /^[CD]([0-7]{4}) (\d+) (.+)$/.exec(line)
        if (!m) throw new ScpError('resposta inválida do servidor')
        const dest = join(cur, safeName(m[3]))
        if (line[0] === 'D') {
          await mkdir(dest, { recursive: true })
          dirs.push(dest)
        } else {
          const size = Number(m[2])
          total += size
          progress(done, total)
          await write(ch, '\0')
          const out = createWriteStream(dest, { mode: parseInt(m[1], 8) & 0o777 })
          try {
            let left = size
            while (left > 0) {
              const c = await r.chunk(left)
              left -= c.length
              done += c.length
              if (!out.write(c)) await once(out, 'drain')
              progress(done, total)
            }
          } catch (e) {
            out.destroy()
            throw e
          }
          out.end()
          await once(out, 'close')
          await ack(r) // fim do arquivo vindo do servidor
        }
      } else if (line[0] !== 'T') {
        throw new ScpError('resposta inválida do servidor')
      }
      await write(ch, '\0')
    }
  } finally {
    ch.end()
  }
  const code = await exit
  if (code) throw new ScpError('scp terminou com erro', code)
}

async function sizeOf(p: string): Promise<number> {
  const st = await stat(p)
  if (!st.isDirectory()) return st.size
  let n = 0
  for (const d of await readdir(p, { withFileTypes: true })) {
    if (!d.isSymbolicLink()) n += await sizeOf(join(p, d.name))
  }
  return n
}

// Arquivo ou pasta local → pasta remota.
export async function scpUpload(exec: Exec, from: string, toDir: string, progress: Progress): Promise<void> {
  const total = await sizeOf(from)
  const ch = await exec(`scp -r -d -t ${quote(toDir)}`)
  const exit = exitOf(ch)
  const r = new Reader(ch)
  let done = 0
  progress(0, total)

  const send = async (p: string): Promise<void> => {
    const st = await stat(p)
    const name = basename(p)
    if (/\n/.test(name)) throw new ScpError('nome com quebra de linha não é suportado pelo SCP')
    const mode = (st.mode & 0o777).toString(8).padStart(4, '0')
    if (st.isDirectory()) {
      await write(ch, `D${mode} 0 ${name}\n`)
      await ack(r)
      for (const d of await readdir(p, { withFileTypes: true })) {
        if (!d.isSymbolicLink()) await send(join(p, d.name))
      }
      await write(ch, 'E\n')
      await ack(r)
      return
    }
    await write(ch, `C${mode} ${st.size} ${name}\n`)
    await ack(r)
    for await (const c of createReadStream(p)) {
      await write(ch, c as Buffer)
      done += (c as Buffer).length
      progress(done, total)
    }
    await write(ch, '\0')
    await ack(r)
  }

  try {
    await ack(r)
    await send(from)
  } finally {
    ch.end()
  }
  const code = await exit
  if (code) throw new ScpError('scp terminou com erro', code)
}

// Pasta inicial do usuário no servidor, sem SFTP.
export async function scpHome(exec: Exec): Promise<string> {
  const ch = await exec('pwd')
  const exit = exitOf(ch)
  const r = new Reader(ch)
  const line = (await r.line().catch(() => '')).trim()
  ch.end()
  await exit
  return line.startsWith('/') ? line : '/'
}

export function scpErrorText(e: ScpError): string {
  if (e.exitCode === 127) return 'scp não está instalado no servidor.'
  if (/no such file/i.test(e.message)) return 'Arquivo não encontrado.'
  if (/permission denied/i.test(e.message)) return 'Sem permissão.'
  if (/not a directory/i.test(e.message)) return 'Destino não é uma pasta.'
  return 'Falha na transferência.'
}
