import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Vault, VaultError, SCHEMA_VERSION } from '../src/main/vault.ts'
import { VAULT_MAGIC, encryptWithPassword } from '../src/main/crypto.ts'

const FAST = { N: 2 ** 10, r: 8, p: 1 }
const dir = () => mkdtemp(join(tmpdir(), 'clientssh-vault-'))
const code = (c: string) => (e: unknown) => e instanceof VaultError && e.code === c

test('criar, salvar, trancar e desbloquear preserva dados', async () => {
  const v = new Vault(await dir(), FAST)
  assert.equal(await v.exists(), false)
  await v.create('senha-mestra')
  await v.update((d) => d.groups.push({ id: 'g1', name: 'Prod' }))
  v.lock()
  assert.equal(v.unlocked, false)
  assert.throws(() => v.data, code('locked'))
  await v.unlock('senha-mestra')
  assert.deepEqual(v.data.groups, [{ id: 'g1', name: 'Prod' }])
})

test('criar sobre cofre existente → exists', async () => {
  const v = new Vault(await dir(), FAST)
  await v.create('senha-mestra')
  await assert.rejects(v.create('outra-senha'), code('exists'))
})

test('senha errada → auth-failed; sem arquivo → missing', async () => {
  const d = await dir()
  await assert.rejects(new Vault(d, FAST).unlock('x'), code('missing'))
  await new Vault(d, FAST).create('senha-mestra')
  await assert.rejects(new Vault(d, FAST).unlock('errada'), code('auth-failed'))
})

test('V4: senha não aparece no arquivo gravado', async () => {
  const d = await dir()
  await new Vault(d, FAST).create('senha-unica-123')
  const raw = await readFile(join(d, 'vault.bin'))
  assert.equal(raw.includes('senha-unica-123'), false)
})

test('V9: cofre com schemaVersion maior → newer-schema', async () => {
  const d = await dir()
  const body = Buffer.from(JSON.stringify({ schemaVersion: SCHEMA_VERSION + 1 }))
  const { sealed } = await encryptWithPassword(VAULT_MAGIC, 'k', body, FAST)
  await writeFile(join(d, 'vault.bin'), sealed)
  await assert.rejects(new Vault(d, FAST).unlock('k'), code('newer-schema'))
})

test('V6: falha na gravação deixa vault.bin anterior intacto', async () => {
  const d = await dir()
  const v = new Vault(d, FAST)
  await v.create('senha-mestra')
  const before = await readFile(join(d, 'vault.bin'))
  await mkdir(join(d, 'vault.bin.tmp')) // .tmp vira diretório → open falha
  await assert.rejects(v.update((x) => x.groups.push({ id: 'g', name: 'n' })))
  assert.deepEqual(await readFile(join(d, 'vault.bin')), before)
  await new Vault(d, FAST).unlock('senha-mestra')
})

test('V6: gravação bem-sucedida não deixa .tmp', async () => {
  const d = await dir()
  const v = new Vault(d, FAST)
  await v.create('senha-mestra')
  await Promise.all([1, 2, 3].map((i) => v.update((x) => x.groups.push({ id: `${i}`, name: 'n' }))))
  assert.deepEqual(await readdir(d), ['vault.bin'])
  const v2 = new Vault(d, FAST)
  await v2.unlock('senha-mestra')
  assert.equal(v2.data.groups.length, 3)
})

test('lock logo após update não corrompe a gravação em fila', async () => {
  const d = await dir()
  const v = new Vault(d, FAST)
  await v.create('senha-mestra')
  const p = v.update((x) => x.groups.push({ id: 'g', name: 'n' }))
  v.lock()
  await p
  const v2 = new Vault(d, FAST)
  await v2.unlock('senha-mestra')
  assert.equal(v2.data.groups.length, 1)
})

test('V5: auto-lock após inatividade, atividade adia, 0 desliga', async (t) => {
  mock.timers.enable({ apis: ['setTimeout'] })
  t.after(() => mock.timers.reset())
  const v = new Vault(await dir(), FAST)
  let locked = 0
  v.onLock = () => locked++
  await v.create('senha-mestra') // padrão 15 min

  mock.timers.tick(14 * 60_000)
  v.touch()
  mock.timers.tick(14 * 60_000)
  assert.equal(v.unlocked, true)
  mock.timers.tick(60_000)
  assert.equal(v.unlocked, false)
  assert.equal(locked, 1)

  await v.unlock('senha-mestra')
  await v.update((x) => (x.prefs.autoLockMinutes = 0))
  mock.timers.tick(24 * 60 * 60_000)
  assert.equal(v.unlocked, true)
})

// ---- T20: CSSHV2 + chave de recuperação ----
const CODE = /^([0-9A-HJKMNP-TV-Z]{4}-){5}[0-9A-HJKMNP-TV-Z]{4}$/

test('T20: criar devolve chave de recuperação; ela abre o cofre e define senha nova', async () => {
  const d = await dir()
  const v = new Vault(d, FAST)
  const rc = await v.create('senha-mestra')
  assert.match(rc, CODE)
  await v.update((x) => x.groups.push({ id: 'g1', name: 'Prod' }))
  v.lock()
  const w = new Vault(d, FAST)
  assert.equal(await w.hasRecovery(), true)
  // tolera minúscula, espaço, sem hífen
  await w.recover(rc.toLowerCase().replace(/-/g, ' '), 'senha-nova-123')
  assert.deepEqual(w.data.groups, [{ id: 'g1', name: 'Prod' }])
  w.lock()
  await assert.rejects(w.unlock('senha-mestra'), code('auth-failed'))
  await w.unlock('senha-nova-123')
})

test('V15: DK não muda ao trocar senha, recuperar ou gerar recuperação', async () => {
  const d = await dir()
  const v = new Vault(d, FAST)
  const rc = await v.create('senha-mestra')
  const dk = v.dataKey()
  await v.changePassword('senha-mestra', 'outra-senha-1')
  await v.newRecovery('outra-senha-1')
  v.lock()
  await assert.rejects(v.recover(rc, 'x-senha-nova'), code('auth-failed')) // chave antiga deixou de valer
  await v.unlockWithKey(dk)
  assert.deepEqual(v.dataKey(), dk)
})

test('V15: segredo errado → auth-failed e arquivo intacto', async () => {
  const d = await dir()
  const v = new Vault(d, FAST)
  await v.create('senha-mestra')
  const before = await readFile(join(d, 'vault.bin'))
  await assert.rejects(v.changePassword('errada', 'nova-senha-1'), code('auth-failed'))
  await assert.rejects(v.newRecovery('errada'), code('auth-failed'))
  v.lock()
  await assert.rejects(v.recover('0000-0000-0000-0000-0000-0000', 'nova-senha-1'), code('auth-failed'))
  await assert.rejects(v.recover('curta', 'nova-senha-1'), code('auth-failed'))
  await assert.rejects(v.unlockWithKey(Buffer.alloc(32, 7)), code('auth-failed'))
  assert.deepEqual(await readFile(join(d, 'vault.bin')), before)
})

test('V16: chave de recuperação não aparece no arquivo', async () => {
  const d = await dir()
  const rc = await new Vault(d, FAST).create('senha-mestra')
  const raw = (await readFile(join(d, 'vault.bin'))).toString('latin1')
  assert.equal(raw.includes(rc), false)
  assert.equal(raw.includes(rc.replace(/-/g, '')), false)
})

test('T20: cofre CSSHV1 migra p/ CSSHV2 no desbloqueio, sem chave de recuperação', async () => {
  const d = await dir()
  const data = { schemaVersion: SCHEMA_VERSION, connections: [], groups: [{ id: 'g', name: 'Velho' }], knownHosts: {} }
  const { sealed } = await encryptWithPassword(VAULT_MAGIC, 'senha-antiga', Buffer.from(JSON.stringify(data)), FAST)
  await writeFile(join(d, 'vault.bin'), sealed)
  const v = new Vault(d, FAST)
  await assert.rejects(v.unlock('errada'), code('auth-failed'))
  await v.unlock('senha-antiga')
  assert.deepEqual(v.data.groups, [{ id: 'g', name: 'Velho' }])
  assert.equal((await readFile(join(d, 'vault.bin'))).toString('ascii', 0, 6), 'CSSHV2')
  assert.equal(await v.hasRecovery(), false)
  const rc = await v.newRecovery('senha-antiga')
  v.lock()
  await v.unlock('senha-antiga')
  v.lock()
  await v.recover(rc, 'senha-nova-123')
})

test('T19: começar do zero tira o cofre do caminho sem apagar', async () => {
  const d = await dir()
  const v = new Vault(d, FAST)
  await v.create('senha-mestra')
  await v.reset()
  assert.equal(v.unlocked, false)
  assert.equal(await v.exists(), false)
  const old = (await readdir(d)).filter((f) => /^vault\.bin\.\d+\.old$/.test(f))
  assert.equal(old.length, 1)
  await v.create('outra-senha')
})
