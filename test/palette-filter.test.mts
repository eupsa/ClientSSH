import { test } from 'node:test'
import assert from 'node:assert/strict'
import { paletteFilter as f } from '../src/renderer/src/palette-filter.ts'

test('paleta: palavras inteiras, sem acento e sem caixa', () => {
  assert.equal(f('Tour guiado', 'tour'), 1)
  assert.equal(f('conn 1 Porta morta user@127.0.0.1', 'tour'), 0)
  assert.equal(f('Configurações', 'configuracoes'), 1)
  assert.equal(f('conn 2 work deploy@work.example.com', 'deploy work'), 1)
  assert.equal(f('Tema escuro', 'tema claro'), 0)
  assert.equal(f('x', ''), 1)
  assert.equal(f('Trancar cofre', 'lock', ['lock']), 1)
})
