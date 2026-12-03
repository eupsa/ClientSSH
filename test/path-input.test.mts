import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resolvePathInput as r } from '../src/renderer/src/path-input.ts'

test('caminho digitado: absoluto, ~, relativo, aspas (posix)', () => {
  assert.equal(r('/etc/nginx', '/home/u', '/home/u', '/'), '/etc/nginx')
  assert.equal(r('  "/var/log"  ', '/home/u', '/home/u', '/'), '/var/log')
  assert.equal(r("'/a b/c'", '/', '/home/u', '/'), '/a b/c')
  assert.equal(r('~', '/', '/home/u', '/'), '/home/u')
  assert.equal(r('~/app', '/', '/home/u', '/'), '/home/u/app')
  assert.equal(r('logs', '/var/', '/home/u', '/'), '/var/logs')
  assert.equal(r('   ', '/', '/home/u', '/'), null)
})

test('caminho digitado: Windows', () => {
  assert.equal(r('C:/Users/x', 'D:\\', 'C:\\Users\\x', '\\'), 'C:\\Users\\x')
  assert.equal(r('d:', 'C:\\', 'C:\\Users\\x', '\\'), 'd:\\')
  assert.equal(r('~\\Desktop', 'C:\\', 'C:\\Users\\x', '\\'), 'C:\\Users\\x\\Desktop')
  assert.equal(r('pasta', 'C:\\temp', 'C:\\Users\\x', '\\'), 'C:\\temp\\pasta')
  assert.equal(r('\\\\srv\\share', 'C:\\', 'C:\\', '\\'), '\\\\srv\\share')
})
