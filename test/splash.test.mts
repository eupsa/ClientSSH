import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { SPLASH_FADE_MS, SPLASH_MAX_MS, SPLASH_MIN_MS, splashHold } from '../src/main/splash-timing.ts'

test('splash: segura até o mínimo e nunca passa do teto', () => {
  assert.equal(splashHold(0), SPLASH_MIN_MS)
  assert.equal(splashHold(150), SPLASH_MIN_MS - 150)
  assert.equal(splashHold(SPLASH_MIN_MS), 0)
  assert.equal(splashHold(5000), 0)
  assert.ok(SPLASH_MIN_MS + SPLASH_FADE_MS <= SPLASH_MAX_MS)
})

const html = readFileSync(new URL('../build/splash/splash.html', import.meta.url), 'utf8')
const csp = html.match(/Content-Security-Policy"\s+content="([^"]+)"/)?.[1] ?? ''

test('V2: CSP da splash fechada', () => {
  assert.match(csp, /default-src 'none'/)
  assert.match(csp, /script-src 'self'(;|$)/)
  assert.doesNotMatch(csp, /unsafe-/)
})

test('V11: splash sem origem remota', () => {
  assert.doesNotMatch(csp, /https?:|wss?:|data:|\*/)
  assert.doesNotMatch(html, /https?:/)
})

test('V2: splash sem script nem estilo inline', () => {
  assert.doesNotMatch(html, /<script(?![^>]*\ssrc=)[^>]*>/)
  assert.doesNotMatch(html, /<style|\sstyle=|\son\w+=/)
})
