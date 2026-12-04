import { test } from 'node:test'
import assert from 'node:assert/strict'
import { emptyVault, VaultError } from '../src/main/vault.ts'
import * as conn from '../src/main/connections.ts'
import ssh2 from 'ssh2'

// chave real c/ passphrase 'pp' (o save abre a chave p/ validar)
const KEY = ssh2.utils.generateKeyPairSync('ed25519', { passphrase: 'pp', cipher: 'aes256-ctr', rounds: 4 }).private
const PLAIN = ssh2.utils.generateKeyPairSync('ed25519').private
const base = { name: 'Prod', host: 'example.com', port: 22, username: 'root' }
const code = (c: string) => (e: unknown) => e instanceof VaultError && e.code === c

test('V1: list não expõe segredos, só flags', () => {
  const d = emptyVault()
  conn.saveConnection(d, { ...base, authType: 'key', privateKey: KEY, passphrase: 'pp' })
  conn.saveConnection(d, { ...base, authType: 'password', password: 'segredo' })
  const json = JSON.stringify(conn.list(d))
  for (const s of ['segredo', 'pp', 'PRIVATE KEY']) assert.equal(json.includes(s), false, s)
  const [k, p] = conn.list(d).connections
  assert.deepEqual([k.hasKey, k.hasPassphrase, k.hasPassword], [true, true, false])
  assert.deepEqual([p.hasKey, p.hasPassword], [false, true])
})

test('editar: segredo undefined mantém, vazio apaga', () => {
  const d = emptyVault()
  const id = conn.saveConnection(d, { ...base, authType: 'key', privateKey: PLAIN, passphrase: 'pp' })
  conn.saveConnection(d, { ...base, id, name: 'Novo', authType: 'key' })
  assert.equal(d.connections[0].privateKey, PLAIN)
  assert.equal(d.connections[0].passphrase, 'pp')
  assert.equal(d.connections[0].name, 'Novo')
  conn.saveConnection(d, { ...base, id, authType: 'key', passphrase: '' })
  assert.equal(d.connections[0].passphrase, undefined)
})

test('V10: entrada inválida rejeitada e cofre não muda', () => {
  const d = emptyVault()
  const bad: unknown[] = [
    null,
    { ...base, port: 0, authType: 'password', password: 'x' },
    { ...base, port: 70000, authType: 'password', password: 'x' },
    { ...base, port: 22.5, authType: 'password', password: 'x' },
    { ...base, host: 'a b', authType: 'password', password: 'x' },
    { ...base, name: '  ', authType: 'password', password: 'x' },
    { ...base, username: 'r\noot', authType: 'password', password: 'x' },
    { ...base, authType: 'agent' },
    { ...base, authType: 'password', groupId: 'nao-existe', password: 'x' },
    { ...base, authType: 'password' }
  ]
  for (const b of bad) assert.throws(() => conn.saveConnection(d, b), code('invalid-input'), JSON.stringify(b))
  assert.equal(d.connections.length, 0)
})

test('chave inválida → invalid-key, sem gravar', () => {
  const d = emptyVault()
  assert.throws(() => conn.saveConnection(d, { ...base, authType: 'key', privateKey: 'oi' }), code('invalid-key'))
  assert.throws(() => conn.saveConnection(d, { ...base, authType: 'key' }), code('invalid-key'))
  assert.equal(d.connections.length, 0)
})

test('editar com erro não altera a conexão existente', () => {
  const d = emptyVault()
  const id = conn.saveConnection(d, { ...base, authType: 'password', password: 'x' })
  assert.throws(() => conn.saveConnection(d, { ...base, id, name: 'Mudou', authType: 'key' }), code('invalid-key'))
  assert.equal(d.connections[0].name, 'Prod')
  assert.equal(d.connections[0].authType, 'password')
  assert.throws(() => conn.saveConnection(d, { ...base, id: 'x', authType: 'password', password: 'x' }), code('not-found'))
})

test('grupos: criar, renomear, apagar devolve conexões p/ raiz', () => {
  const d = emptyVault()
  const g = conn.saveGroup(d, { name: 'Prod' })
  conn.saveGroup(d, { id: g, name: 'Produção' })
  assert.equal(d.groups[0].name, 'Produção')
  conn.saveConnection(d, { ...base, groupId: g, authType: 'password', password: 'x' })
  conn.deleteGroup(d, g)
  assert.equal(d.groups.length, 0)
  assert.equal(d.connections[0].groupId, undefined)
  assert.throws(() => conn.saveGroup(d, { name: '' }), code('invalid-input'))
  assert.throws(() => conn.deleteGroup(d, g), code('not-found'))
})

test('apagar conexão', () => {
  const d = emptyVault()
  const id = conn.saveConnection(d, { ...base, authType: 'password', password: 'x' })
  conn.deleteConnection(d, id)
  assert.equal(d.connections.length, 0)
  assert.throws(() => conn.deleteConnection(d, id), code('not-found'))
})

test('B2: chave c/ passphrase validada ao salvar', () => {
  const d = emptyVault()
  assert.throws(() => conn.saveConnection(d, { ...base, authType: 'key', privateKey: KEY }), code('key-needs-passphrase'))
  assert.throws(() => conn.saveConnection(d, { ...base, authType: 'key', privateKey: KEY, passphrase: 'errada' }), code('bad-passphrase'))
  assert.equal(d.connections.length, 0)
  conn.saveConnection(d, { ...base, authType: 'key', privateKey: PLAIN })
  const id = conn.saveConnection(d, { ...base, authType: 'key', privateKey: KEY, passphrase: 'pp' })
  // editar sem mexer na passphrase mantém a salva e continua válido
  conn.saveConnection(d, { ...base, id, name: 'Renomeada', authType: 'key' })
  assert.equal(d.connections.find((c) => c.id === id)?.passphrase, 'pp')
})

test('B3: chave PEM sem quebras de linha (CR solto, CRLF, uma linha só) é refeita e aceita', async () => {
  const { generateKeyPairSync } = await import('node:crypto')
  const rsa = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs1', format: 'pem' }) as string
  for (const broken of [rsa.replace(/\n/g, '\r'), rsa.replace(/\n/g, '\r\n'), rsa.replace(/\n/g, '')]) {
    assert.ok(ssh2.utils.parseKey(broken) instanceof Error || broken.includes('\r\n'))
    const fixed = conn.normalizeKey(broken)
    assert.equal(fixed, rsa)
    const d = emptyVault()
    const id = conn.saveConnection(d, { ...base, authType: 'key', privateKey: broken })
    assert.equal(d.connections.find((c) => c.id === id)!.privateKey, rsa)
  }
  // chave já certa não muda
  assert.equal(conn.normalizeKey(PLAIN), PLAIN)
})

test('I.autocomplete: liga/desliga por conexão; excluir leva histórico e snippets só dela', () => {
  const d = emptyVault()
  const a = conn.saveConnection(d, { ...base, authType: 'password', password: 'x' })
  const b = conn.saveConnection(d, { ...base, authType: 'password', password: 'x' })
  assert.equal(conn.list(d).connections[0].autocomplete, true)
  conn.saveConnection(d, { ...base, id: a, authType: 'password', autocomplete: false })
  assert.equal(conn.list(d).connections[0].autocomplete, false)
  conn.saveConnection(d, { ...base, id: a, authType: 'password' }) // undefined mantém
  assert.equal(conn.list(d).connections[0].autocomplete, false)
  conn.saveConnection(d, { ...base, id: a, authType: 'password', autocomplete: true })
  assert.equal(d.connections[0].autocomplete, undefined)

  d.history = { [a]: ['ls'], [b]: ['pwd'] }
  d.snippets = [
    { id: '1', name: 'todos', command: 'uptime' },
    { id: '2', name: 'só a', command: 'df -h', connIds: [a] },
    { id: '3', name: 'a e b', command: 'free', connIds: [a, b] }
  ]
  conn.deleteConnection(d, a)
  assert.deepEqual(d.history, { [b]: ['pwd'] })
  assert.deepEqual(d.snippets, [
    { id: '1', name: 'todos', command: 'uptime' },
    { id: '3', name: 'a e b', command: 'free', connIds: [b] }
  ])
})
