import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const root = new URL('../', import.meta.url)
const read = (path) => readFile(new URL(path, root), 'utf8')

test('the npm scope stays @tanzz across the manifest, lockfile, bundle patch, and client id', async () => {
  const pkg = JSON.parse(await read('package.json'))
  const lock = JSON.parse(await read('package-lock.json'))
  const patch = await read('cordis.patch.yml')
  const client = await read('client.js')
  const readme = await read('README.md')

  assert.equal(pkg.name, '@tanzz/dsh-task-dashboard')
  assert.equal(lock.name, '@tanzz/dsh-task-dashboard')
  assert.equal(lock.packages[''].name, '@tanzz/dsh-task-dashboard')
  assert.match(patch, /@tanzz\/dsh-task-dashboard/)
  assert.match(client, /id: '@tanzz\/dsh-task-dashboard'/)
  assert.match(readme, /@tanzz\/dsh-task-dashboard/)
  assert.equal(JSON.stringify(pkg).includes('@tzzs/dsh-task-dashboard'), false)
  assert.equal(pkg.repository.url, 'git+https://github.com/tzzs/dsh-task-dashboard.git')
})
