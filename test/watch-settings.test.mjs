import assert from 'node:assert/strict'
import test from 'node:test'
import { tmpdir } from 'node:os'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { isDefaultWorkspacePath, probeProjectRootWrite, validateProjectRoot } from '../lib/watch/settings.js'

const dir = { isDirectory: () => true }
const file = { isDirectory: () => false }
const writable = () => {}

test('an empty project root means the DSH default', () => {
  assert.deepEqual(validateProjectRoot(''), { ok: true, path: null })
  assert.deepEqual(validateProjectRoot(null), { ok: true, path: null })
  assert.deepEqual(validateProjectRoot('   '), { ok: true, path: null })
})

test('relative, NUL, and overlong paths are illegal', () => {
  const base = {
    platform: 'win32',
    stat: () => dir,
    access: () => {},
    mkdir: () => {},
    probe: writable,
  }
  assert.equal(validateProjectRoot('relative/path', base).error, 'invalid-path')
  assert.equal(validateProjectRoot('E:\\bad\u0000path', base).error, 'invalid-path')
  assert.equal(validateProjectRoot(`E:\\${'x'.repeat(520)}`, base).error, 'invalid-path')
  assert.equal(validateProjectRoot('C:\\ok', base).ok, true)
  assert.equal(validateProjectRoot('\\\\server\\share', base).ok, true)
  assert.equal(validateProjectRoot('/srv/work', { ...base, platform: 'linux' }).ok, true)
  assert.equal(validateProjectRoot('relative', { ...base, platform: 'linux' }).error, 'invalid-path')
})

test('a missing directory is reported, and can be created explicitly', () => {
  let exists = false
  const stubs = {
    platform: 'win32',
    stat: () => {
      if (!exists) throw Object.assign(new Error('missing'), { code: 'ENOENT' })
      return dir
    },
    access: () => {},
    mkdir: () => { exists = true },
    probe: writable,
  }
  assert.deepEqual(validateProjectRoot('E:\\projects', stubs), { ok: false, error: 'path-missing', path: 'E:\\projects' })
  assert.deepEqual(validateProjectRoot('E:\\projects', { ...stubs, create: true }), { ok: true, path: 'E:\\projects' })
})

test('a failed mkdir is an explicit create failure', () => {
  const result = validateProjectRoot('E:\\projects', {
    platform: 'win32',
    stat: () => { throw Object.assign(new Error('missing'), { code: 'ENOENT' }) },
    access: () => {},
    mkdir: () => { throw new Error('denied') },
    probe: writable,
    create: true,
  })
  assert.equal(result.error, 'create-failed')
})

test('a file, a non-stat error, and a write denial have separate errors', () => {
  assert.equal(validateProjectRoot('E:\\projects', {
    platform: 'win32', stat: () => file, access: () => {}, mkdir: () => {}, probe: writable,
  }).error, 'not-a-directory')
  assert.equal(validateProjectRoot('E:\\projects', {
    platform: 'win32',
    stat: () => { throw Object.assign(new Error('boom'), { code: 'EACCES' }) },
    access: () => {},
    mkdir: () => {},
    probe: writable,
  }).error, 'invalid-path')
  assert.equal(validateProjectRoot('E:\\projects', {
    platform: 'win32',
    stat: () => dir,
    access: () => { throw new Error('denied') },
    mkdir: () => {},
    probe: writable,
  }).error, 'not-writable')
})

test('a directory that refuses a real write probe is not writable', () => {
  const denied = validateProjectRoot('E:\\projects', {
    platform: 'win32',
    stat: () => dir,
    access: () => {},
    mkdir: () => {},
    probe: () => { throw Object.assign(new Error('denied'), { code: 'EACCES' }) },
  })
  assert.deepEqual(denied, { ok: false, error: 'not-writable', path: 'E:\\projects' })
  // A created directory is probed too: creation alone does not prove it accepts files.
  let exists = false
  const created = validateProjectRoot('E:\\projects', {
    platform: 'win32',
    stat: () => {
      if (!exists) throw Object.assign(new Error('missing'), { code: 'ENOENT' })
      return dir
    },
    access: () => {},
    mkdir: () => { exists = true },
    probe: () => { throw new Error('denied') },
    create: true,
  })
  assert.equal(created.error, 'not-writable')
})

test('the default write probe is wired into validation', () => {
  const missing = join(tmpdir(), `dsh-task-dashboard-probe-${process.pid}-${Date.now()}`)
  const result = validateProjectRoot(missing, {
    platform: process.platform === 'win32' ? 'win32' : 'linux',
    stat: () => dir,
    access: () => {},
    mkdir: () => {},
  })
  assert.equal(result.error, 'path-missing')
})

test('the default write probe leaves no file behind', () => {
  const location = tmpdir()
  const before = readdirSync(location).filter((name) => name.startsWith('.dsh-task-dashboard-write-probe-'))
  probeProjectRootWrite(location)
  const after = readdirSync(location).filter((name) => name.startsWith('.dsh-task-dashboard-write-probe-'))
  assert.deepEqual(after, before)
})

test("the DSH default workspace is recognized by its leaf directory", () => {
  assert.equal(isDefaultWorkspacePath('C:\\Users\\me\\Documents\\deepseek-harness\\default-workspace'), true)
  assert.equal(isDefaultWorkspacePath('/home/me/Documents/deepseek-harness/default-workspace/'), true)
  assert.equal(isDefaultWorkspacePath('E:\\workspaces\\default-workspace-copy'), false)
  assert.equal(isDefaultWorkspacePath(''), false)
})
