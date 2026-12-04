import { lstat, mkdir, readdir, rename, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, posix } from 'node:path'
import type { FileEntryWithStats, SFTPWrapper, Stats } from 'ssh2'
import type { Entry, Listing } from '../shared/files'

// Subconjunto do SFTPWrapper que o app usa (fake nos testes).
export type Sftp = Pick<
  SFTPWrapper,
  | 'readdir'
  | 'stat'
  | 'lstat'
  | 'realpath'
  | 'mkdir'
  | 'rename'
  | 'unlink'
  | 'rmdir'
  | 'chmod'
  | 'fastGet'
  | 'fastPut'
  | 'createReadStream'
  | 'createWriteStream'
>

const S_IFMT = 0o170000
const S_IFDIR = 0o040000
const S_IFLNK = 0o120000

function sortEntries(e: Entry[]): Entry[] {
  return e.sort((a, b) => Number(b.isDir) - Number(a.isDir) || a.name.localeCompare(b.name, 'pt-BR', { numeric: true }))
}

// p = promisify p/ callbacks do ssh2 (err primeiro)
function p<T>(fn: (cb: (err: Error | undefined | null, v: T) => void) => void): Promise<T> {
  return new Promise((res, rej) => fn((err, v) => (err ? rej(err) : res(v))))
}

// ---------- remoto ----------

export const remote = {
  home: (s: Sftp): Promise<string> => p((cb) => s.realpath('.', cb)),

  stat: (s: Sftp, path: string): Promise<Stats> => p((cb) => s.stat(path, cb)),

  async list(s: Sftp, path: string): Promise<Listing> {
    const raw = await p<FileEntryWithStats[]>((cb) => s.readdir(path, cb))
    const entries = await Promise.all(
      raw
        .filter((r) => r.filename !== '.' && r.filename !== '..')
        .map(async (r): Promise<Entry> => {
          const kind = r.attrs.mode & S_IFMT
          let isDir = kind === S_IFDIR
          if (kind === S_IFLNK) {
            // segue o link só p/ saber se é pasta; link quebrado = arquivo
            isDir = await remote.stat(s, posix.join(path, r.filename)).then((st) => st.isDirectory(), () => false)
          }
          return {
            name: r.filename,
            type: kind === S_IFLNK ? 'link' : isDir ? 'dir' : 'file',
            isDir,
            size: r.attrs.size,
            mtime: r.attrs.mtime * 1000,
            mode: r.attrs.mode & 0o7777
          }
        })
    )
    return { path, entries: sortEntries(entries) }
  },

  mkdir: (s: Sftp, path: string): Promise<void> => p((cb) => s.mkdir(path, cb)),
  rename: (s: Sftp, from: string, to: string): Promise<void> => p((cb) => s.rename(from, to, cb)),
  chmod: (s: Sftp, path: string, mode: number): Promise<void> => p((cb) => s.chmod(path, mode, cb)),

  // Apaga arquivo ou pasta (recursivo). lstat: link é apagado, nunca seguido.
  async rm(s: Sftp, path: string): Promise<void> {
    const st = await p<Stats>((cb) => s.lstat(path, cb))
    if (!st.isDirectory()) return p((cb) => s.unlink(path, cb))
    const { entries } = await remote.list(s, path)
    for (const e of entries) await remote.rm(s, posix.join(path, e.name))
    return p((cb) => s.rmdir(path, cb))
  }
}

// ---------- local ----------

export const local = {
  home: (): string => homedir(),

  async list(path: string): Promise<Listing> {
    const dirents = await readdir(path, { withFileTypes: true })
    const entries = await Promise.all(
      dirents.map(async (d): Promise<Entry | null> => {
        const full = join(path, d.name)
        const st = await lstat(full).catch(() => null)
        if (!st) return null
        const isLink = st.isSymbolicLink()
        const isDir = isLink ? await stat(full).then((t) => t.isDirectory(), () => false) : st.isDirectory()
        return {
          name: d.name,
          type: isLink ? 'link' : isDir ? 'dir' : 'file',
          isDir,
          size: st.size,
          mtime: st.mtimeMs,
          mode: st.mode & 0o7777
        }
      })
    )
    return { path, entries: sortEntries(entries.filter((e): e is Entry => e !== null)) }
  },

  mkdir: (path: string): Promise<void> => mkdir(path).then(() => undefined),
  rename: (from: string, to: string): Promise<void> => rename(from, to)
  // apagar local = lixeira do sistema (shell.trashItem no ipc), reversível
}
