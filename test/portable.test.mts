import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applyImport, exportFile, readExport, summarize } from '../src/main/portable.ts'
import { EXPORT_MAGIC, encryptWithPassword } from '../src/main/crypto.ts'
import { SCHEMA_VERSION, VaultError, emptyVault, type VaultData } from '../src/main/vault.ts'

const FAST = { N: 2 ** 10, r: 8, p: 1 }
const PW = 'exportar-1234'

function source(): VaultData {
  const d = emptyVault()
  d.groups.push({ id: 'g1', name: 'Prod' })
  d.connections.push(
    { id: 'c1', name: 'web', host: 'web.ex', port: 22, username: 'root', groupId: 'g1', authType: 'password', password: 's3cr3t' },
    { id: 'c2', name: 'db', host: 'db.ex', port: 2200, username: 'pg', authType: 'key', privateKey: 'KEY', passphrase: 'pp' }
  )
  d.knownHosts['web.ex:22'] = 'SHA256:novo'
  d.prefs.autoLockMinutes = 5
  return d
}

async function sealed(body: unknown): Promise<Buffer> {
  return (await encryptWithPassword(EXPORT_MAGIC, PW, Buffer.from(JSON.stringify(body)), FAST)).sealed
}

test('I.export: ida e volta leva conexões c/ segredos, grupos e host keys; prefs ficam', async () => {
  const file = await exportFile(source(), PW, FAST)
  assert.equal(file.subarray(0, 6).toString(), 'CSSHX1')
  assert.ok(!file.includes(Buffer.from('s3cr3t')))
  const { data, exportedAt } = await readExport(file, PW)
  assert.ok(exportedAt)
  assert.deepEqual(data.connections, source().connections)
  assert.deepEqual(data.groups, [{ id: 'g1', name: 'Prod' }])
  assert.deepEqual(data.knownHosts, { 'web.ex:22': 'SHA256:novo' })
  assert.equal('prefs' in data, false)
})

test('V8: senha errada e arquivo adulterado → erro claro', async () => {
  const file = await exportFile(source(), PW, FAST)
  await assert.rejects(readExport(file, 'errada-123'), (e: VaultError) => e.code === 'auth-failed')
  const bad = Buffer.from(file)
  bad[bad.length - 1] ^= 1
  await assert.rejects(readExport(bad, PW), (e: VaultError) => e.code === 'auth-failed')
  await assert.rejects(readExport(Buffer.from('lixo'), PW), (e: VaultError) => e.code === 'bad-file')
  // cofre (magic CSSHV1) não passa como export
  const vaultLike = Buffer.from(file)
  vaultLike.write('CSSHV1', 0)
  await assert.rejects(readExport(vaultLike, PW), (e: VaultError) => e.code === 'bad-file')
})

test('V9: schemaVersion maior recusado', async () => {
  const f = await sealed({ schemaVersion: SCHEMA_VERSION + 1, data: {} })
  await assert.rejects(readExport(f, PW), (e: VaultError) => e.code === 'newer-file')
})

test('arquivo c/ campo inválido é recusado inteiro', async () => {
  const f = await sealed({ schemaVersion: 1, data: { connections: [{ id: 'x', name: 'n', host: 'h', port: 99999, username: 'u', authType: 'password' }] } })
  await assert.rejects(readExport(f, PW), (e: VaultError) => e.code === 'bad-file')
})

test('V8: merge mantém os dois, replace substitui; host key confiada só muda no replace', async () => {
  const { data } = await readExport(await exportFile(source(), PW, FAST), PW)

  const local = (): VaultData => {
    const d = emptyVault()
    d.groups.push({ id: 'g1', name: 'Meu grupo' })
    d.connections.push({ id: 'c1', name: 'web antigo', host: 'old', port: 22, username: 'u', groupId: 'g1', authType: 'password', password: 'x' })
    d.knownHosts['web.ex:22'] = 'SHA256:confiada'
    return d
  }
  assert.equal(summarize(local(), data, '').conflicts, 2)

  const m = local()
  applyImport(m, data, 'merge')
  assert.equal(m.connections.length, 3)
  assert.equal(m.groups.length, 2)
  assert.equal(m.connections[0].name, 'web antigo')
  const imported = m.connections.find((c) => c.name === 'web')!
  assert.notEqual(imported.id, 'c1')
  // grupo importado ganhou id novo e a conexão aponta p/ ele, não p/ o grupo local
  assert.equal(m.groups.find((g) => g.id === imported.groupId)?.name, 'Prod')
  assert.equal(m.knownHosts['web.ex:22'], 'SHA256:confiada')
  assert.equal(new Set(m.connections.map((c) => c.id)).size, 3)

  const r = local()
  applyImport(r, data, 'replace')
  assert.equal(r.connections.length, 2)
  assert.deepEqual(r.connections.find((c) => c.id === 'c1'), data.connections[0])
  assert.equal(r.groups.find((g) => g.id === 'g1')?.name, 'Prod')
  assert.equal(r.knownHosts['web.ex:22'], 'SHA256:novo')
})
