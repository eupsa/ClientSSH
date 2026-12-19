import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const html = readFileSync(new URL('../src/renderer/index.html', import.meta.url), 'utf8')
const csp = html.match(/Content-Security-Policy"\s+content="([^"]+)"/)?.[1] ?? ''

test('V2: CSP presente e sem unsafe-eval', () => {
  assert.match(csp, /default-src 'self'/)
  assert.match(csp, /script-src 'self'(;|$)/)
  assert.doesNotMatch(csp, /unsafe-eval/)
})

test('V11: CSP não libera origem remota', () => {
  assert.doesNotMatch(csp, /https?:|wss?:|\*/)
})

test('V2: CSP bloqueia rede, plugins e troca de base/formulário', () => {
  for (const d of ["connect-src 'none'", "object-src 'none'", "base-uri 'none'", "form-action 'none'"]) assert.ok(csp.includes(d), d)
})
