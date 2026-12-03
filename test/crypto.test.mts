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
