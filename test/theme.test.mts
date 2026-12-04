import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loadUi, saveUi } from '../src/main/theme.ts'

const DEF = { theme: 'system', closeToTray: false, startMinimized: false }

test('ui.json: padrões; salva e relê; valor inválido vira padrão', async () => {
  const d = await mkdtemp(join(tmpdir(), 'cssh-theme-'))
  assert.deepEqual(await loadUi(d), DEF)
  await saveUi(d, { theme: 'light', closeToTray: true, startMinimized: true })
  assert.deepEqual(await loadUi(d), { theme: 'light', closeToTray: true, startMinimized: true })
  await writeFile(join(d, 'ui.json'), '{"theme":"neon","closeToTray":"sim"}')
  assert.deepEqual(await loadUi(d), DEF)
  await writeFile(join(d, 'ui.json'), 'null')
  assert.deepEqual(await loadUi(d), DEF)
  await writeFile(join(d, 'ui.json'), 'lixo')
  assert.deepEqual(await loadUi(d), DEF)
})
