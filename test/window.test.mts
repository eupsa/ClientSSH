import { test } from 'node:test'
import assert from 'node:assert/strict'
import { windowOptions } from '../src/main/window.ts'

for (const platform of ['darwin', 'win32', 'linux'] as const) {
  test(`V2: webPreferences seguras em ${platform}`, () => {
    const wp = windowOptions(platform, '/p.js').webPreferences!
    assert.equal(wp.contextIsolation, true)
    assert.equal(wp.nodeIntegration, false)
    assert.equal(wp.sandbox, true)
    assert.equal(wp.webSecurity, true)
    assert.equal(wp.allowRunningInsecureContent, false)
  })
}

test('C10: material nativo por plataforma', () => {
  assert.equal(windowOptions('darwin', '').vibrancy, 'under-window')
  assert.equal(windowOptions('darwin', '').titleBarStyle, 'hiddenInset')
  assert.equal(windowOptions('win32', '').backgroundMaterial, 'mica')
  const linux = windowOptions('linux', '')
  assert.equal(linux.vibrancy, undefined)
  assert.equal(linux.backgroundMaterial, undefined)
  assert.equal(linux.backgroundColor, '#09090b')
})

test('V21: X e início minimizado por plataforma', async () => {
  const { closeAction, startAction, traySize } = await import('../src/main/window.ts')
  assert.equal(closeAction('win32', false, false), 'close')
  assert.equal(closeAction('win32', true, false), 'hide')
  assert.equal(closeAction('darwin', true, false), 'hide')
  assert.equal(closeAction('win32', true, true), 'close') // sair de verdade
  assert.equal(closeAction('linux', true, false), 'minimize') // sem bandeja garantida
  assert.equal(startAction('win32', false, true), 'show')
  assert.equal(startAction('win32', true, true), 'tray')
  assert.equal(startAction('win32', true, false), 'minimize')
  assert.equal(startAction('linux', true, true), 'minimize')
  assert.equal(traySize('linux'), 22)
  assert.equal(traySize('darwin'), 16)
})
