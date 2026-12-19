import { test } from 'node:test'
import assert from 'node:assert/strict'
import { trustedSender } from '../src/main/sender.ts'

const file = 'file:///C:/app/resources/app.asar/out/renderer/index.html'

test('V23: aceita só a página do renderer', () => {
  assert.equal(trustedSender(file, file), true)
  assert.equal(trustedSender(file + '#/x', file), true)
  assert.equal(trustedSender('http://localhost:5173/', 'http://localhost:5173'), true)
})

test('V23: recusa outra página, origem ou ausência de frame', () => {
  assert.equal(trustedSender('file:///C:/app/resources/splash/splash.html', file), false)
  assert.equal(trustedSender('https://evil.example/', file), false)
  assert.equal(trustedSender('http://localhost:5174/', 'http://localhost:5173'), false)
  assert.equal(trustedSender(undefined, file), false)
  assert.equal(trustedSender('lixo', file), false)
})
