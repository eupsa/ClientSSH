import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DEFAULT_PREFS, sanitizePrefs } from '../src/shared/prefs.ts'
import { Vault, VaultError } from '../src/main/vault.ts'
import { parse2 } from '../src/main/crypto.ts'

const FAST = { N: 2 ** 10, r: 8, p: 1 }
const code = (c: string) => (e: unknown) => e instanceof VaultError && e.code === c

test('sanitizePrefs: valores fora da lista/faixa caem no anterior; números presos na faixa', () => {
  assert.deepEqual(sanitizePrefs(undefined), DEFAULT_PREFS)
  const p = sanitizePrefs({
    autoLockMinutes: 7,
    lockOnSleep: 'sim',
    terminal: { theme: 'hacker', font: 'jetbrains', fontSize: 99, lineHeight: 1.234, cursorStyle: 'bar', cursorBlink: false }
  })
  assert.equal(p.autoLockMinutes, 15)
  assert.equal(p.lockOnSleep, true)
  assert.deepEqual(p.terminal, { theme: 'clientssh', font: 'jetbrains', fontSize: 24, lineHeight: 1.25, cursorStyle: 'bar', cursorBlink: false, ctrlVPaste: true })
  assert.equal(sanitizePrefs({ terminal: { ctrlVPaste: false } }).terminal.ctrlVPaste, false)
  assert.equal(sanitizePrefs({ terminal: { ctrlVPaste: 'não' } }).terminal.ctrlVPaste, true)
  assert.equal(sanitizePrefs({ autoLockMinutes: 0 }).autoLockMinutes, 0)
})

test('cofre antigo (prefs só c/ autoLockMinutes) ganha os padrões novos', async () => {
  const v = new Vault(await mkdtemp(join(tmpdir(), 'cssh-prefs-')), FAST)
  await v.create('senha-mestra')
  await v.update((d) => void (d.prefs = { autoLockMinutes: 5 } as never))
  v.lock()
  await v.unlock('senha-mestra')
  assert.equal(v.data.prefs.autoLockMinutes, 5)
  assert.deepEqual(v.data.prefs.terminal, DEFAULT_PREFS.terminal)
})

test('trocar senha mestra: atual errada recusa; depois só a nova abre', async () => {
  const d = await mkdtemp(join(tmpdir(), 'cssh-pw-'))
  const v = new Vault(d, FAST)
  await v.create('senha-antiga')
  await v.update((x) => x.groups.push({ id: 'g', name: 'G' }))
  await assert.rejects(v.changePassword('errada-123', 'senha-nova-1'), code('auth-failed'))
  const before = await readFile(join(d, 'vault.bin'))
  await v.changePassword('senha-antiga', 'senha-nova-1')
  const after = await readFile(join(d, 'vault.bin'))
  const salt = (b: Buffer) => parse2(b).header.slots.password.salt
  assert.notEqual(salt(before), salt(after), 'sal novo')
  // continua gravando com a chave nova
  await v.update((x) => x.groups.push({ id: 'h', name: 'H' }))
  v.lock()
  await assert.rejects(v.unlock('senha-antiga'), code('auth-failed'))
  await v.unlock('senha-nova-1')
  assert.deepEqual(v.data.groups.map((g) => g.id), ['g', 'h'])
})

test('prefs ssh: padrão, merge parcial e valores fora da lista; timing p/ ssh2', async () => {
  const { mergePrefs } = await import('../src/shared/prefs.ts')
  const { timing } = await import('../src/main/ssh.ts')
  assert.deepEqual(DEFAULT_PREFS.ssh, { connectTimeoutSec: 30, keepaliveSec: 15, keepaliveMax: 10 })
  const p = mergePrefs(DEFAULT_PREFS, { ssh: { keepaliveSec: 30, keepaliveMax: 999 } })
  assert.deepEqual(p.ssh, { connectTimeoutSec: 30, keepaliveSec: 30, keepaliveMax: 10 })
  assert.equal(p.terminal.theme, 'clientssh')
  assert.deepEqual(timing({ connectTimeoutSec: 60, keepaliveSec: 0, keepaliveMax: 5 }), { readyTimeout: 60_000, keepaliveInterval: 0, keepaliveCountMax: 5 })
})

test('I.tour: tourSeen padrão false, só aceita boolean, cofre antigo sem o campo → false', () => {
  assert.equal(DEFAULT_PREFS.tourSeen, false)
  assert.equal(sanitizePrefs({}).tourSeen, false)
  assert.equal(sanitizePrefs({ tourSeen: true }).tourSeen, true)
  assert.equal(sanitizePrefs({ tourSeen: 'sim' }).tourSeen, false)
})
