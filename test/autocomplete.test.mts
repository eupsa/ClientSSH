import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  HISTORY_MAX,
  LineTracker,
  addHistory,
  cleanLine,
  cleanSnippet,
  looksSecret,
  nextWord,
  parseCommands,
  pathQuery,
  suggest
} from '../src/shared/autocomplete.ts'

test('LineTracker: digitação, apagar, Enter, Ctrl+C/U/W', () => {
  const t = new LineTracker()
  assert.deepEqual(t.feed('ls -la'), [])
  assert.equal(t.line, 'ls -la')
  t.feed('\x7f\x7f')
  assert.equal(t.line, 'ls -')
  assert.deepEqual(t.feed('\r'), ['ls -'])
  assert.equal(t.line, '')
  t.feed('git status')
  t.feed('\x17')
  assert.equal(t.line, 'git ')
  t.feed('x\x03')
  assert.equal(t.line, '')
  t.feed('abc\x15')
  assert.equal(t.line, '')
  assert.deepEqual(t.feed('a\rb\r'), ['a', 'b'])
})

test('LineTracker: seta, Tab e Ctrl+R pausam até o Enter, sem gravar', () => {
  const t = new LineTracker()
  t.feed('ls\x1b[A') // ↑ do histórico do shell
  assert.equal(t.paused, true)
  t.feed('xyz')
  assert.equal(t.line, 'ls')
  assert.deepEqual(t.feed('\r'), [])
  assert.equal(t.paused, false)
  t.feed('cd /et\t')
  assert.equal(t.paused, true)
  t.feed('\r')
  t.feed('\x12')
  assert.equal(t.paused, true)
  t.feed('\x03')
  assert.equal(t.paused, false)
})

test('LineTracker: colagem protegida conta como digitado; Ctrl+L não pausa', () => {
  const t = new LineTracker()
  t.feed('\x1b[200~echo oi\x1b[201~')
  assert.equal(t.paused, false)
  assert.equal(t.line, 'echo oi')
  t.feed('\x0c')
  assert.equal(t.paused, false)
  assert.deepEqual(t.feed('\r'), ['echo oi'])
})

test('V22: linhas com cara de segredo não vão p/ o histórico', () => {
  for (const s of [
    ' ls', // espaço na frente
    'mysql -uroot -pSuperSenha db',
    'sshpass -p x ssh host',
    'curl -H "Authorization: Bearer abc" x',
    'export API_KEY=abc',
    'PASSWORD=abc ./run',
    'gh auth login --token ghp_abcdefghijk1234',
    'git clone https://user:pass@host/repo',
    'aws configure set aws_access_key_id AKIAABCDEFGHIJKLMNOP',
    'docker login --password abc',
    'echo sk-proj-abcdefghij123'
  ]) assert.equal(looksSecret(s), true, s)
  for (const s of ['ls -la', 'mkdir -p /tmp/x', 'cp -pr a b', 'ssh -p 2222 host', 'git push', 'docker compose logs -f']) {
    assert.equal(looksSecret(s), false, s)
  }
})

test('histórico: mais recente na frente, sem repetidas, limite', () => {
  assert.deepEqual(addHistory(['b', 'a'], 'a'), ['a', 'b'])
  assert.deepEqual(addHistory([], '  ls  '), ['ls'])
  const big = Array.from({ length: HISTORY_MAX }, (_, i) => `c${i}`)
  const out = addHistory(big, 'novo')
  assert.equal(out.length, HISTORY_MAX)
  assert.equal(out[0], 'novo')
  assert.equal(cleanLine('a\nb'), null)
  assert.equal(cleanLine('   '), null)
  assert.equal(cleanLine('x'.repeat(3000)), null)
  assert.equal(cleanLine('ok'), 'ok')
})

test('suggest: snippets > histórico > comandos; comando só na 1ª palavra c/ 2+ letras', () => {
  const src = { snippets: ['docker compose logs -f'], history: ['docker ps', 'git status'], commands: ['git', 'gitk', 'grep'] }
  assert.equal(suggest('docker', src), ' compose logs -f')
  assert.equal(suggest('git s', src), 'tatus')
  assert.equal(suggest('gr', src), 'ep')
  assert.equal(suggest('g', { ...src, history: [] }), '')
  assert.equal(suggest('ls gr', src), '')
  assert.equal(suggest('git status', src), '') // já completo
  assert.equal(suggest('', src), '')
})

test('nextWord e pathQuery', () => {
  assert.equal(nextWord(' compose logs'), ' compose')
  assert.equal(nextWord('tatus'), 'tatus')
  assert.equal(nextWord('etc/nginx/'), 'etc/')
  assert.deepEqual(pathQuery('cat /etc/ngi'), { dir: '/etc/', partial: 'ngi' })
  assert.deepEqual(pathQuery('ls ~/pro'), { dir: '~/', partial: 'pro' })
  assert.deepEqual(pathQuery('/'), { dir: '/', partial: '' })
  assert.equal(pathQuery('cat ./x'), null)
  assert.equal(pathQuery('cat "/etc'), null)
  assert.equal(pathQuery('ls'), null)
})

test('parseCommands: nomes válidos, sem repetidos, curtos primeiro, com builtins', () => {
  const c = parseCommands('ls\nls\ngit\nrm -rf\n\x1b[31mx\n../a\npython3.12\n')
  assert.ok(c.includes('cd'))
  assert.ok(c.includes('python3.12'))
  assert.ok(!c.includes('rm -rf'))
  assert.ok(!c.includes('../a'))
  assert.equal(c.filter((x) => x === 'ls').length, 1)
  assert.ok(c.indexOf('ls') < c.indexOf('git'))
})

test('V10: snippet do renderer é validado', () => {
  assert.deepEqual(cleanSnippet({ name: ' Logs ', command: 'docker logs -f' }, []), { id: undefined, name: 'Logs', command: 'docker logs -f' })
  assert.deepEqual(cleanSnippet({ name: 'a', command: 'b', connIds: ['x', 'fora'] }, ['x']).connIds, ['x'])
  for (const bad of [{ name: '', command: 'x' }, { name: 'a', command: 'x\ny' }, { name: 'a', command: 'b', connIds: ['fora'] }, null]) {
    assert.throws(() => cleanSnippet(bad, ['x']))
  }
})
