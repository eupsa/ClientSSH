import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  CryptoError,
  DEFAULT_KDF,
  EXPORT_MAGIC,
  VAULT_MAGIC,
  decryptWithPassword,
  encryptWithPassword,
  openWithKey,
  parse,
  seal
} from '../src/main/crypto.ts'

const FAST = { N: 2 ** 10, r: 8, p: 1 }
const data = Buffer.from(JSON.stringify({ schemaVersion: 1, conns: ['a'] }))

const code = (c: string) => (e: unknown) => e instanceof CryptoError && e.code === c

test('round-trip com senha', async () => {
  const { sealed } = await encryptWithPassword(VAULT_MAGIC, 'senha ✓', data, FAST)
  const { plaintext } = await decryptWithPassword(sealed, VAULT_MAGIC, 'senha ✓')
  assert.deepEqual(plaintext, data)
})

test('round-trip c/ parâmetros padrão (N=2^17, maxmem)', async () => {
  const { sealed } = await encryptWithPassword(EXPORT_MAGIC, 'x', data, DEFAULT_KDF)
  assert.deepEqual(parse(sealed, EXPORT_MAGIC).params, DEFAULT_KDF)
  assert.deepEqual((await decryptWithPassword(sealed, EXPORT_MAGIC, 'x')).plaintext, data)
})

test('V3: IV novo a cada seal com a mesma chave', async () => {
  const { key, salt, params } = await encryptWithPassword(VAULT_MAGIC, 'k', data, FAST)
  const a = seal(VAULT_MAGIC, key, salt, params, data)
  const b = seal(VAULT_MAGIC, key, salt, params, data)
  assert.notDeepEqual(parse(a, VAULT_MAGIC).header, parse(b, VAULT_MAGIC).header)
  assert.deepEqual(openWithKey(parse(b, VAULT_MAGIC), key), data)
})

test('senha errada → auth-failed', async () => {
  const { sealed } = await encryptWithPassword(VAULT_MAGIC, 'certa', data, FAST)
  await assert.rejects(decryptWithPassword(sealed, VAULT_MAGIC, 'errada'), code('auth-failed'))
})

for (const [nome, pos] of [
  ['tag', 47],
  ['ciphertext', -1],
  ['iv (AAD)', 40],
  ['salt (AAD)', 20]
] as const) {
  test(`adulterar ${nome} → auth-failed`, async () => {
    const { sealed, key } = await encryptWithPassword(VAULT_MAGIC, 'k', data, FAST)
    const bad = Buffer.from(sealed)
    bad[pos < 0 ? bad.length + pos : pos] ^= 1
    assert.throws(() => openWithKey(parse(bad, VAULT_MAGIC), key), code('auth-failed'))
  })
}

test('magic errado / truncado → bad-format', async () => {
  const { sealed } = await encryptWithPassword(VAULT_MAGIC, 'k', data, FAST)
  assert.throws(() => parse(sealed, EXPORT_MAGIC), code('bad-format'))
  assert.throws(() => parse(sealed.subarray(0, 30), VAULT_MAGIC), code('bad-format'))
})

test('versão desconhecida → bad-version', async () => {
  const { sealed } = await encryptWithPassword(VAULT_MAGIC, 'k', data, FAST)
  const bad = Buffer.from(sealed)
  bad[6] = 2
  assert.throws(() => parse(bad, VAULT_MAGIC), code('bad-version'))
})

test('parâmetros scrypt abusivos → bad-params (sem rodar KDF)', async () => {
  const { sealed } = await encryptWithPassword(VAULT_MAGIC, 'k', data, FAST)
  const bad = Buffer.from(sealed)
  bad.writeUInt32BE(2 ** 30, 7)
  assert.throws(() => parse(bad, VAULT_MAGIC), code('bad-params'))
  bad.writeUInt32BE(1000, 7)
  assert.throws(() => parse(bad, VAULT_MAGIC), code('bad-params'))
})

test('I.recovery: normaliza entrada tolerante, recusa inválida', async () => {
  const { newRecoveryCode, normalizeRecoveryCode } = await import('../src/main/crypto.ts')
  const c = newRecoveryCode()
  assert.equal(normalizeRecoveryCode(c), c)
  assert.equal(normalizeRecoveryCode(` ${c.toLowerCase().replace(/-/g, '')} `), c)
  assert.equal(normalizeRecoveryCode('O1IL-0000-0000-0000-0000-0000'), '0111-0000-0000-0000-0000-0000')
  assert.equal(normalizeRecoveryCode('UUUU-0000-0000-0000-0000-0000'), null) // U fora do Crockford
  assert.equal(normalizeRecoveryCode('0000'), null)
  assert.notEqual(newRecoveryCode(), c)
})

test('I.vaultfmt2: adulterar header (slots) invalida o corpo', async () => {
  const { makeSlot, newDataKey, seal2, parse2, open2 } = await import('../src/main/crypto.ts')
  const dk = newDataKey()
  const sealed = seal2({ v: 2, slots: { password: await makeSlot('k', dk, FAST) } }, dk, data)
  assert.deepEqual(open2(parse2(sealed), dk), data)
  const bad = Buffer.from(sealed)
  const i = bad.indexOf('"salt":"') + 8
  bad[i] = bad[i] === 65 ? 66 : 65 // troca 1 letra do sal
  assert.throws(() => open2(parse2(bad), dk), code('auth-failed'))
})
