import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Duplex } from 'node:stream'
import type { AddressInfo } from 'node:net'
import ssh2 from 'ssh2'
import { quote, scpDownload, ScpError, scpErrorText, scpHome, scpUpload, type Exec } from '../src/main/scp.ts'

const { Client, Server, utils } = ssh2
const hostKey = utils.generateKeyPairSync('ed25519')
const haveScp = existsSync('/usr/bin/scp')

// Servidor ssh2 cujo exec roda o comando no sh local: o lado remoto é o scp real do sistema.
async function withServer(fn: (exec: Exec) => Promise<void>): Promise<void> {
  const srv = new Server({ hostKeys: [hostKey.private] }, (client) => {
    client
      .on('authentication', (ctx) => ctx.accept())
      .on('ready', () => {
        client.on('session', (accept) => {
          accept().on('exec', (a, _r, info) => {
            const ch = a()
            const p = spawn('sh', ['-c', info.command], { cwd: tmpdir() })
            ch.pipe(p.stdin)
            p.stdout.pipe(ch, { end: false })
            p.stderr.pipe(ch.stderr, { end: false })
            p.on('close', (code) => {
              ch.exit(code ?? 1)
              ch.end()
            })
          })
        })
      })
      .on('error', () => {})
  })
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', () => r()))
  const c = new Client()
  await new Promise<void>((res, rej) => {
    c.on('ready', () => res()).on('error', rej)
    c.connect({ host: '127.0.0.1', port: (srv.address() as AddressInfo).port, username: 'u', password: 'x' })
  })
  const exec: Exec = (cmd) => new Promise((res, rej) => c.exec(cmd, (err, ch) => (err ? rej(err) : res(ch))))
  try {
    await fn(exec)
  } finally {
    c.end()
    srv.close()
  }
}

test('quote escapa aspas simples p/ o shell remoto', () => {
  assert.equal(quote("/a/it's x"), `'/a/it'\\''s x'`)
})

test('SCP: envia pasta e baixa de volta idêntica (scp real)', { skip: !haveScp }, async () => {
  const root = await mkdtemp(join(tmpdir(), 'cssh-scp-'))
  try {
    const src = join(root, 'src', "pasta d'teste")
    await mkdir(join(src, 'sub'), { recursive: true })
    const big = randomBytes(600_000)
    await writeFile(join(src, 'big.bin'), big)
    await writeFile(join(src, 'sub', "it's.txt"), 'olá')
    await writeFile(join(src, 'vazio'), '')
    const remoteDir = join(root, 'remote')
    const back = join(root, 'back')
    await mkdir(remoteDir)
    await mkdir(back)

    await withServer(async (exec) => {
      assert.equal(await scpHome(exec), await import('node:fs/promises').then((f) => f.realpath(tmpdir())))
      let last = [0, 0]
      await scpUpload(exec, src, remoteDir, (d, t) => (last = [d, t]))
      assert.deepEqual(last, [big.length + 4, big.length + 4])
      await scpDownload(exec, join(remoteDir, "pasta d'teste"), back, (d, t) => (last = [d, t]))
      assert.deepEqual(last, [big.length + 4, big.length + 4])
    })

    const got = join(back, "pasta d'teste")
    assert.deepEqual((await readdir(got)).sort(), ['big.bin', 'sub', 'vazio'])
    assert.ok((await readFile(join(got, 'big.bin'))).equals(big))
    assert.equal(await readFile(join(got, 'sub', "it's.txt"), 'utf8'), 'olá')
    assert.equal((await readFile(join(got, 'vazio'))).length, 0)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('SCP: caminho inexistente vira erro claro', { skip: !haveScp }, async () => {
  const root = await mkdtemp(join(tmpdir(), 'cssh-scp-'))
  try {
    await withServer(async (exec) => {
      const e = await scpDownload(exec, '/nao/existe/x', root, () => {}).catch((x) => x)
      assert.ok(e instanceof ScpError)
      assert.equal(scpErrorText(e), 'Arquivo não encontrado.')
    })
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

// Servidor malicioso: tenta escrever fora da pasta escolhida.
function fakeExec(reply: string): Exec {
  return async () => {
    const d = new Duplex({
      read() {},
      write(_c, _e, cb) {
        cb()
      }
    })
    queueMicrotask(() => d.push(reply))
    return d as Awaited<ReturnType<Exec>>
  }
}

test('SCP: nome com ".." ou "/" vindo do servidor é recusado', async () => {
  const root = await mkdtemp(join(tmpdir(), 'cssh-scp-'))
  try {
    for (const name of ['../fora', 'a/b', '..']) {
      const e = await scpDownload(fakeExec(`C0644 3 ${name}\n`), '/x', join(root, 'in'), () => {}).catch((x) => x)
      assert.ok(e instanceof ScpError, name)
    }
    assert.equal(existsSync(join(root, 'fora')), false)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
