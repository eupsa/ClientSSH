import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as fs from 'node:fs'
import { mkdtemp, mkdir, readFile, writeFile, symlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { remotePath, localPath, itemName, names } from '../src/main/paths.ts'
import { remote, local, type Sftp } from '../src/main/files.ts'
import { TransferQueue, transferError } from '../src/main/transfers.ts'
import { VaultError } from '../src/main/vault.ts'
import type { Transfer } from '../src/shared/files.ts'

const code = (c: string) => (e: unknown) => e instanceof VaultError && e.code === c

test('V10: validação de caminhos e nomes', () => {
  assert.equal(remotePath('/home/u'), '/home/u')
  for (const bad of ['rel/x', '', 1, null, '/a\0b', '/' + 'a'.repeat(5000)]) {
    assert.throws(() => remotePath(bad), code('invalid-input'), String(bad))
  }
  assert.throws(() => localPath('relativo'), code('invalid-input'))
  assert.equal(itemName(' novo '), 'novo')
  for (const bad of ['', '.', '..', 'a/b', 'a\\b', 'x\0', 'a'.repeat(256), 3]) {
    assert.throws(() => itemName(bad), code('invalid-input'), String(bad))
  }
  assert.throws(() => names([]), code('invalid-input'))
  assert.throws(() => names(['ok', '../x']), code('invalid-input'))
})

// SFTP falso em cima do fs local: "remoto" = outra pasta temporária.
function attrs(st: fs.Stats) {
  return Object.assign(Object.create(null), {
    mode: st.mode, uid: st.uid, gid: st.gid, size: st.size, atime: st.atimeMs / 1000, mtime: Math.floor(st.mtimeMs / 1000),
    isDirectory: () => st.isDirectory(), isFile: () => st.isFile(), isSymbolicLink: () => st.isSymbolicLink()
  })
}
const cb = (f: (...a: never[]) => void) => f as never
const fake: Sftp = {
  realpath: cb((p: string, done: (e: unknown, v?: string) => void) => done(undefined, p === '.' ? '/' : p)),
  readdir: cb((p: string, done: (e: unknown, v?: unknown) => void) =>
    fs.readdir(p, (e, list) => done(e ?? undefined, list?.map((n) => ({ filename: n, longname: n, attrs: attrs(fs.lstatSync(join(p, n))) }))))),
  stat: cb((p: string, done: (e: unknown, v?: unknown) => void) => fs.stat(p, (e, st) => done(e ?? undefined, st && attrs(st)))),
  lstat: cb((p: string, done: (e: unknown, v?: unknown) => void) => fs.lstat(p, (e, st) => done(e ?? undefined, st && attrs(st)))),
  mkdir: cb((p: string, done: (e: unknown) => void) => fs.mkdir(p, (e) => done(e ?? undefined))),
  rename: cb((a: string, b: string, done: (e: unknown) => void) => fs.rename(a, b, (e) => done(e ?? undefined))),
  unlink: cb((p: string, done: (e: unknown) => void) => fs.unlink(p, (e) => done(e ?? undefined))),
  rmdir: cb((p: string, done: (e: unknown) => void) => fs.rmdir(p, (e) => done(e ?? undefined))),
  chmod: cb((p: string, m: number, done: (e: unknown) => void) => fs.chmod(p, m, (e) => done(e ?? undefined))),
  fastGet: cb((a: string, b: string, o: { step?: (n: number) => void }, done: (e: unknown) => void) =>
    fs.copyFile(a, b, (e) => { if (!e) o.step?.(fs.statSync(b).size); done(e ?? undefined) })),
  fastPut: cb((a: string, b: string, o: { step?: (n: number) => void }, done: (e: unknown) => void) =>
    fs.copyFile(a, b, (e) => { if (!e) o.step?.(fs.statSync(b).size); done(e ?? undefined) })),
  createReadStream: cb((p: string) => fs.createReadStream(p)),
  createWriteStream: cb((p: string) => fs.createWriteStream(p))
}

async function tree(): Promise<{ srv: string; pc: string }> {
  const base = await mkdtemp(join(tmpdir(), 'clientssh-files-'))
  const srv = join(base, 'srv')
  const pc = join(base, 'pc')
  await mkdir(join(srv, 'proj', 'src'), { recursive: true })
  await mkdir(pc)
  await writeFile(join(srv, 'proj', 'a.txt'), 'aaaa')
  await writeFile(join(srv, 'proj', 'src', 'b.txt'), 'bb')
  await writeFile(join(srv, 'solo.txt'), 'x')
  await symlink(join(srv, 'proj'), join(srv, 'proj', 'loop'))
  return { srv, pc }
}

test('remote.list: pastas primeiro, link p/ pasta marcado isDir, sem . e ..', async () => {
  const { srv } = await tree()
  const l = await remote.list(fake, join(srv, 'proj'))
  assert.deepEqual(l.entries.map((e) => [e.name, e.type, e.isDir]), [
    ['loop', 'link', true],
    ['src', 'dir', true],
    ['a.txt', 'file', false]
  ])
})

function queue() {
  const events: Transfer[] = []
  const q = new TransferQueue({ getSftp: async () => fake, getExec: () => () => Promise.reject(new Error()), emit: (t) => events.push(t) })
  const done = () =>
    new Promise<void>((r) => {
      const t = setInterval(() => {
        if (q.list().every((x) => x.status === 'done' || x.status === 'error')) {
          clearInterval(t)
          r()
        }
      }, 10)
    })
  return { q, events, done }
}

test('download recursivo de pasta + arquivo, progresso total, link p/ pasta ignorado', async () => {
  const { srv, pc } = await tree()
  const { q, events, done } = queue()
  q.enqueue('s1', 'download', srv, pc, ['proj', 'solo.txt'])
  await done()
  assert.equal(await readFile(join(pc, 'proj', 'a.txt'), 'utf8'), 'aaaa')
  assert.equal(await readFile(join(pc, 'proj', 'src', 'b.txt'), 'utf8'), 'bb')
  assert.equal(fs.existsSync(join(pc, 'proj', 'loop')), false)
  const proj = q.list().find((t) => t.name === 'proj')!
  assert.deepEqual([proj.status, proj.total, proj.transferred], ['done', 6, 6])
  assert.ok(events.some((e) => e.status === 'running'))
})

test('upload recursivo p/ pasta existente no servidor', async () => {
  const { srv, pc } = await tree()
  await mkdir(join(pc, 'site', 'css'), { recursive: true })
  await writeFile(join(pc, 'site', 'index.html'), '<h1>')
  await writeFile(join(pc, 'site', 'css', 'a.css'), 'b{}')
  await mkdir(join(srv, 'site'))
  const { q, done } = queue()
  q.enqueue('s1', 'upload', pc, srv, ['site'])
  await done()
  assert.equal(q.list()[0].status, 'done')
  assert.equal(await readFile(join(srv, 'site', 'css', 'a.css'), 'utf8'), 'b{}')
})

test('erro de origem inexistente vira mensagem pt-BR; fila segue', async () => {
  const { srv, pc } = await tree()
  const { q, done } = queue()
  q.enqueue('s1', 'download', srv, pc, ['nao-existe', 'solo.txt'])
  await done()
  const [a, b] = q.list()
  assert.deepEqual([a.status, a.error], ['error', 'Arquivo não encontrado.'])
  assert.equal(b.status, 'done')
  assert.equal(transferError({ code: 'EACCES' }), 'Sem permissão.')
})

test('failSession falha só itens na fila daquela sessão', () => {
  const q = new TransferQueue({ getSftp: () => new Promise(() => {}), getExec: () => () => Promise.reject(new Error()), emit: () => {} })
  q.enqueue('s1', 'download', '/a', '/tmp', ['1', '2', '3'])
  q.enqueue('s2', 'download', '/a', '/tmp', ['4'])
  q.failSession('s1')
  assert.deepEqual(q.list().map((t) => t.status), ['running', 'running', 'error', 'queued'])
})

test('remote.rm apaga pasta recursiva sem seguir link', async () => {
  const { srv } = await tree()
  await remote.rm(fake, join(srv, 'proj'))
  assert.equal(fs.existsSync(join(srv, 'proj')), false)
  assert.equal(fs.existsSync(join(srv, 'solo.txt')), true)
})

test('local.list lista pasta real', async () => {
  const { srv } = await tree()
  const l = await local.list(srv)
  assert.deepEqual(l.entries.map((e) => e.name), ['proj', 'solo.txt'])
})

test('copy servidor → servidor: pasta recursiva em fluxo, progresso total, link p/ pasta ignorado', async () => {
  const { srv, pc } = await tree() // "pc" faz o papel do 2º servidor aqui
  const { q, done } = queue()
  q.enqueue('A', 'copy', srv, pc, ['proj', 'solo.txt'], 'sftp', 'B')
  await done()
  assert.equal(await readFile(join(pc, 'proj', 'a.txt'), 'utf8'), 'aaaa')
  assert.equal(await readFile(join(pc, 'proj', 'src', 'b.txt'), 'utf8'), 'bb')
  assert.equal(await readFile(join(pc, 'solo.txt'), 'utf8'), 'x')
  assert.equal(fs.existsSync(join(pc, 'proj', 'loop')), false)
  const proj = q.list().find((t) => t.name === 'proj')!
  assert.deepEqual([proj.status, proj.total, proj.transferred, proj.toSessionId], ['done', 6, 6, 'B'])
})

test('failSession derruba cópia na fila quando o destino cai', () => {
  const q = new TransferQueue({ getSftp: () => new Promise(() => {}), getExec: () => () => Promise.reject(new Error()), emit: () => {} })
  q.enqueue('A', 'copy', '/a', '/b', ['1', '2', '3'], 'sftp', 'B')
  q.failSession('B')
  assert.ok(q.list().some((t) => t.status === 'error' && t.error === 'Conexão encerrada.'))
})
