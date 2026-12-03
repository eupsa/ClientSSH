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
