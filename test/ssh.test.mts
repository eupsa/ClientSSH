import { test } from 'node:test'
import { DEFAULT_PREFS } from '../src/shared/prefs.ts'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import ssh2 from 'ssh2'
import type { AddressInfo } from 'node:net'
import { checkHostKey, fingerprint, hostId, keyType } from '../src/main/hostkey.ts'
import { SshManager, errorText, type SshDeps } from '../src/main/ssh.ts'
import type { Connection } from '../src/main/vault.ts'

const { Server, utils } = ssh2
const hostKey = utils.generateKeyPairSync('ed25519')
const userKey = utils.generateKeyPairSync('ed25519', { passphrase: 'pp', cipher: 'aes256-ctr', rounds: 4 })

test('fingerprint no formato OpenSSH e tipo da chave', () => {
  const pub = utils.parseKey(hostKey.public)
  assert.ok(!(pub instanceof Error))
  const blob = (pub as { getPublicSSH(): Buffer }).getPublicSSH()
  const expected = 'SHA256:' + createHash('sha256').update(blob).digest('base64').replace(/=+$/, '')
  assert.equal(fingerprint(blob), expected)
  assert.equal(keyType(blob), 'ssh-ed25519')
  assert.equal(keyType(Buffer.from([0, 0])), 'desconhecido')
})

test('V7: status da chave conhecida / nova / mudou', () => {
  const k = { [hostId('Ex.com', 22)]: 'SHA256:a' }
  assert.equal(checkHostKey(k, 'ex.com:22', 'SHA256:a'), 'known')
  assert.equal(checkHostKey(k, 'ex.com:22', 'SHA256:b'), 'changed')
  assert.equal(checkHostKey(k, 'ex.com:2222', 'SHA256:a'), 'new')
})

test('errorText não vaza mensagem crua', () => {
  assert.equal(errorText({ level: 'client-authentication' }), 'Autenticação falhou. Confira usuário, senha ou chave.')
  assert.equal(errorText(new Error('segredo do servidor')), 'Falha na conexão SSH.')
})

// Servidor SSH local de verdade (ssh2 Server) c/ shell que ecoa.
async function startServer(): Promise<{ port: number; close: () => void }> {
  const srv = new Server({ hostKeys: [hostKey.private] }, (client) => {
    client
      .on('authentication', (ctx) => {
        if (ctx.username !== 'user') return ctx.reject()
        if (ctx.method === 'password' && ctx.password === 'certa') return ctx.accept()
        if (ctx.method === 'publickey') {
          const pk = utils.parseKey(userKey.public) as { getPublicSSH(): Buffer }
          if (ctx.key.data.equals(pk.getPublicSSH())) return ctx.accept()
        }
        ctx.reject(['password', 'publickey'])
      })
      .on('ready', () => {
        client.on('session', (accept) => {
          const session = accept()
          session.on('pty', (a) => a?.())
          session.on('window-change', (a) => a?.())
          session.on('shell', (a) => {
            const ch = a()
            ch.write('bem-vindo\r\n')
            ch.on('data', (d: Buffer) => ch.write('eco:' + d.toString()))
          })
        })
      })
      .on('error', () => {})
  })
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', () => r()))
  return { port: (srv.address() as AddressInfo).port, close: () => srv.close() }
}

function harness(conn: Connection, answer: boolean | ((n: number) => boolean)) {
  const known: Record<string, string> = {}
  const statuses: string[] = []
  let out = ''
  let asks = 0
  const prompts: unknown[] = []
  const waiters: Array<() => void> = []
  const deps: SshDeps = {
    getConnection: () => conn,
    sshPrefs: () => DEFAULT_PREFS.ssh,
    knownHosts: () => known,
    saveHostKey: async (id, fp) => void (known[id] = fp),
    askHostKey: async (p) => {
      prompts.push(p)
      asks++
      return typeof answer === 'function' ? answer(asks) : answer
    },
    onData: (_id, d) => {
      out += Buffer.from(d).toString()
      waiters.splice(0).forEach((w) => w())
    },
    onStatus: (_id, s) => {
      statuses.push(s)
      waiters.splice(0).forEach((w) => w())
    }
  }
  const until = async (cond: () => boolean, ms = 5000) => {
    const end = Date.now() + ms
    while (!cond()) {
      if (Date.now() > end) throw new Error(`timeout; status=${statuses.join(',')} out=${out}`)
      await new Promise<void>((r) => {
        waiters.push(r)
        setTimeout(r, 50)
      })
    }
  }
  return { known, statuses, prompts, deps, until, get out() { return out } }
}

const base = (port: number): Connection => ({
  id: 'c1', name: 't', host: '127.0.0.1', port, username: 'user', authType: 'password', password: 'certa'
})

test('senha: pergunta chave nova, salva, abre shell, ecoa, 2ª conexão não pergunta', async () => {
  const srv = await startServer()
  try {
    const h = harness(base(srv.port), true)
    const m = new SshManager(h.deps)
    const id = m.open('c1', 100, 30)
    await h.until(() => h.out.includes('bem-vindo'))
    assert.equal(h.prompts.length, 1)
    assert.equal(Object.keys(h.known)[0], `127.0.0.1:${srv.port}`)
    m.write(id, 'ls')
    await h.until(() => h.out.includes('eco:ls'))
    m.resize(id, 120, 40)
    m.close(id)

    const id2 = m.open('c1', 80, 24)
    await h.until(() => h.statuses.filter((s) => s === 'ready').length === 2)
    assert.equal(h.prompts.length, 1, 'chave conhecida não pergunta de novo')
    m.close(id2)
  } finally {
    srv.close()
  }
})

test('V7: recusar chave nova → erro, nada salvo', async () => {
  const srv = await startServer()
  try {
    const h = harness(base(srv.port), false)
    new SshManager(h.deps).open('c1', 80, 24)
    await h.until(() => h.statuses.includes('error'))
    assert.deepEqual(h.known, {})
    assert.ok(!h.statuses.includes('ready'))
  } finally {
    srv.close()
  }
})

test('V7: chave mudou → pergunta c/ fingerprint anterior; recusar bloqueia', async () => {
  const srv = await startServer()
  try {
    const h = harness(base(srv.port), false)
    h.known[`127.0.0.1:${srv.port}`] = 'SHA256:antiga'
    new SshManager(h.deps).open('c1', 80, 24)
    await h.until(() => h.statuses.includes('error'))
    assert.equal((h.prompts[0] as { previous?: string }).previous, 'SHA256:antiga')
    assert.equal(h.known[`127.0.0.1:${srv.port}`], 'SHA256:antiga')
  } finally {
    srv.close()
  }
})

test('chave privada c/ passphrase conecta; senha errada → erro de autenticação', async () => {
  const srv = await startServer()
  try {
    const hk = harness({ ...base(srv.port), authType: 'key', password: undefined, privateKey: userKey.private, passphrase: 'pp' }, true)
    const mk = new SshManager(hk.deps)
    const id = mk.open('c1', 80, 24)
    await hk.until(() => hk.statuses.includes('ready'))
    mk.close(id)

    const hp = harness({ ...base(srv.port), password: 'errada' }, true)
    new SshManager(hp.deps).open('c1', 80, 24)
    await hp.until(() => hp.statuses.includes('error'))

    const hx = harness({ ...base(srv.port), authType: 'key', password: undefined, privateKey: userKey.private }, true)
    new SshManager(hx.deps).open('c1', 80, 24)
    await hx.until(() => hx.statuses.includes('error'))
  } finally {
    srv.close()
  }
})

test('V26: só queda de rede reconecta sozinha', async () => {
  const { retryable } = await import('../src/main/ssh.ts')
  for (const code of ['ECONNRESET', 'ETIMEDOUT', 'ECONNREFUSED', 'EHOSTUNREACH', 'ENOTFOUND']) assert.equal(retryable({ code }), true, code)
  assert.equal(retryable({ level: 'client-timeout' }), true)
  assert.equal(retryable({ level: 'client-authentication' }), false)
  assert.equal(retryable({ code: 'host-key-rejected' }), false)
  assert.equal(retryable(new Error('Cannot parse privateKey')), false)
  assert.equal(retryable(undefined), false)
})

test('V26: espera dobra até 30 s, com ±20%', async () => {
  const { reconnectDelay, RECONNECT_MAX } = await import('../src/shared/ssh.ts')
  assert.deepEqual([0, 1, 2, 3, 4, 5, 9].map((a) => reconnectDelay(a, 0.5)), [1000, 2000, 4000, 8000, 16000, 30000, 30000])
  assert.equal(reconnectDelay(0, 0), 800)
  assert.equal(reconnectDelay(9, 1), 36000)
  assert.equal(RECONNECT_MAX, 10)
})
