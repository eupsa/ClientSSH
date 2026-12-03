import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loadTheme, saveTheme } from '../src/main/theme.ts'

test('tema do app: padrão sistema; salva e relê; valor inválido vira sistema', async () => {
  const d = await mkdtemp(join(tmpdir(), 'cssh-theme-'))
  assert.equal(await loadTheme(d), 'system')
  await saveTheme(d, 'light')
  assert.equal(await loadTheme(d), 'light')
  await writeFile(join(d, 'ui.json'), '{"theme":"neon"}')
  assert.equal(await loadTheme(d), 'system')
  await writeFile(join(d, 'ui.json'), 'lixo')
  assert.equal(await loadTheme(d), 'system')
})
