import { test } from 'node:test'
import assert from 'node:assert/strict'
import { expandPath, loadCandidates, matches, parseSshConfig } from '../src/main/sshconfig.ts'
import { importHosts } from '../src/main/connections.ts'
import { emptyVault } from '../src/main/vault.ts'

const CFG = `
# global
IdentityFile ~/.ssh/global_key

Host web prod-web
  HostName 10.0.0.5
  User deploy
  Port 2200

Host db
  hostname=db.example.com
  IdentityFile "~/.ssh/db key"

Host *.internal !skip.internal
  User ops
  Port 2222

Host app.internal skip.internal
  HostName %h.corp

Host * ?wild !neg
  User fallback
  Port 22

Match host foo
  User nunca

Include ~/.ssh/conf.d/*
Host bad
  Port 99999
`

test('I.sshcfg: aliases concretos, wildcard ignorado, primeiro valor vence', () => {
  const { hosts, skipped } = parseSshConfig(CFG)
  assert.deepEqual(
    hosts.map((h) => h.alias),
    ['web', 'prod-web', 'db', 'app.internal', 'skip.internal', 'bad']
  )
  const by = Object.fromEntries(hosts.map((h) => [h.alias, h]))
  assert.deepEqual(by.web, { alias: 'web', hostName: '10.0.0.5', user: 'deploy', port: 2200, identityFiles: ['~/.ssh/global_key'] })
  assert.equal(by['prod-web'].hostName, '10.0.0.5')
  assert.equal(by.db.hostName, 'db.example.com')
  assert.equal(by.db.user, 'fallback')
  assert.deepEqual(by.db.identityFiles, ['~/.ssh/global_key', '~/.ssh/db key'])
  // *.internal casa app.internal mas não skip.internal (negado)
  assert.deepEqual([by['app.internal'].user, by['app.internal'].port, by['app.internal'].hostName], ['ops', 2222, 'app.internal.corp'])
  assert.deepEqual([by['skip.internal'].user, by['skip.internal'].port], ['fallback', 22])
  assert.equal(by.bad.port, 22) // porta inválida ignorada; cai no Host *
  assert.deepEqual(skipped, { include: true, match: true })
})

test('Match não vaza opções p/ hosts', () => {
  const { hosts } = parseSshConfig('Host a\n  HostName x\nMatch all\n  User nunca\n')
  assert.equal(hosts[0].user, undefined)
})

test('matches: glob e negação', () => {
  assert.ok(matches(['*.ex.com'], 'a.ex.com'))
  assert.ok(!matches(['*.ex.com'], 'exxcom'))
  assert.ok(matches(['h?'], 'h1'))
  assert.ok(!matches(['*', '!h1'], 'h1'))
})

test('expandPath: ~, tokens e token desconhecido', () => {
  const ctx = { home: '/home/eu', localUser: 'eu', user: 'root', host: 'srv' }
  assert.equal(expandPath('~/.ssh/k', ctx), '/home/eu/.ssh/k')
  assert.equal(expandPath('%d/.ssh/%r@%h-%u%%', ctx), '/home/eu/.ssh/root@srv-eu%')
  assert.equal(expandPath('~/.ssh/%C', ctx), undefined)
})

const KEY = '-----BEGIN OPENSSH PRIVATE KEY-----\nabc\n-----END OPENSSH PRIVATE KEY-----\n'

test('loadCandidates: chave achada, chave c/ senha, padrão do OpenSSH, duplicata', async () => {
  const files: Record<string, string> = {
    '/h/.ssh/web': KEY,
    '/h/.ssh/locked': KEY + 'locked',
    '/h/.ssh/id_ecdsa': KEY,
    '/h/.ssh/notakey': 'oi'
  }
  const text = `Host web\n HostName w\n IdentityFile ~/.ssh/missing\n IdentityFile ~/.ssh/web\n` +
    `Host lk\n IdentityFile ~/.ssh/locked\nHost def\nHost pw\n IdentityFile ~/.ssh/notakey\n User root\n`
  const { hosts } = await loadCandidates(text, {
    home: '/h',
    localUser: 'eu',
    readText: async (p) => files[p],
    isPrivateKey: (s) => s.includes('PRIVATE KEY'),
    needsPassphrase: (k) => k.endsWith('locked'),
    existing: [{ host: 'W', port: 22, username: 'eu' }]
  })
  const by = Object.fromEntries(hosts.map((h) => [h.alias, h]))
  assert.deepEqual([by.web.auth, by.web.exists, by.web.privateKey], ['key', true, KEY])
  assert.equal(by.lk.auth, 'key-locked')
  assert.equal(by.def.auth, 'key') // id_ecdsa padrão
  assert.deepEqual([by.pw.auth, by.pw.username, by.pw.privateKey], ['password', 'root', undefined])
})

test('importHosts: grava válidos, pula host inválido', () => {
  const d = emptyVault()
  const n = importHosts(d, [
    { alias: 'a', host: 'a.com', port: 22, username: 'u', privateKey: KEY },
    { alias: 'b', host: 'b.com', port: 2200, username: 'u' },
    { alias: 'ruim', host: 'tem espaço', port: 22, username: 'u' }
  ])
  assert.equal(n, 2)
  assert.deepEqual(
    d.connections.map((c) => [c.name, c.authType, !!c.privateKey, c.port]),
    [['a', 'key', true, 22], ['b', 'password', false, 2200]]
  )
})
