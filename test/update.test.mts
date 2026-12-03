import { test } from 'node:test'
import assert from 'node:assert/strict'
import { classifyUpdateError, manualDownloadUrl, updateMode } from '../src/main/update-core.ts'

test('updater: modo por plataforma e formato', () => {
  assert.equal(updateMode('darwin', {}, false, false), 'off')
  assert.equal(updateMode('darwin', {}, true, false), 'manual')
  assert.equal(updateMode('win32', {}, true, false), 'auto')
  assert.equal(updateMode('win32', { PORTABLE_EXECUTABLE_DIR: 'C:\\x' }, true, false), 'manual')
  assert.equal(updateMode('linux', { APPIMAGE: '/a.AppImage' }, true, false), 'auto')
  assert.equal(updateMode('linux', {}, true, true), 'auto')
  assert.equal(updateMode('linux', {}, true, false), 'manual')
})

test('updater: sem versão publicada não é erro; offline separado', () => {
  assert.equal(classifyUpdateError({ code: 'ERR_UPDATER_NO_PUBLISHED_VERSIONS' }), 'none')
  assert.equal(classifyUpdateError({ code: 'ERR_UPDATER_CHANNEL_FILE_NOT_FOUND' }), 'none')
  assert.equal(classifyUpdateError(new Error('No published versions on GitHub')), 'none')
  assert.equal(classifyUpdateError(new Error('net::ERR_INTERNET_DISCONNECTED')), 'offline')
  assert.equal(classifyUpdateError({ code: 'ENOTFOUND', message: 'getaddrinfo ENOTFOUND github.com' }), 'offline')
  assert.equal(classifyUpdateError(new Error('sha512 checksum mismatch')), 'failed')
})

test('updater: link de download manual aponta pro arquivo certo da tag', () => {
  assert.equal(manualDownloadUrl('darwin', {}, '1.2.0'), 'https://github.com/eupsa/ClientSSH/releases/download/v1.2.0/ClientSSH.dmg')
  assert.equal(manualDownloadUrl('win32', { PORTABLE_EXECUTABLE_DIR: 'x' }, 'v1.2.0'), 'https://github.com/eupsa/ClientSSH/releases/download/v1.2.0/ClientSSH-Portable.exe')
  assert.equal(manualDownloadUrl('linux', {}, '1.2.0'), 'https://github.com/eupsa/ClientSSH/releases/tag/v1.2.0')
})
