/**
 * Verify the exact tarball contents npm would publish. The `files` whitelist
 * is the first fence; this script proves the packed list stays limited to the
 * runtime assets and never carries tests, docs, workflows, or local state.
 */

import assert from 'node:assert/strict'
import { execSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))
const output = execSync('npm pack --dry-run --json --ignore-scripts', {
  cwd: root,
  encoding: 'utf8',
  stdio: ['ignore', 'pipe', 'pipe'],
  maxBuffer: 16 * 1024 * 1024,
})
const [result] = JSON.parse(output)
assert.equal(result.name, pkg.name)
assert.equal(result.version, pkg.version)
const paths = new Set(result.files.map((file) => file.path))

for (const path of [
  'package.json',
  'index.js',
  'client.js',
  'lib/reducer.js',
  'lib/summary/service.js',
  'locale/zh.json',
  'locale/en.json',
  'icon.svg',
  'cordis.patch.yml',
  'README.md',
  'README.zh.md',
  'LICENSE',
  'CHANGELOG.md',
]) {
  assert.ok(paths.has(path), `npm pack must include ${path}`)
}
for (const path of paths) {
  for (const prefix of ['test/', 'docs/', 'scripts/', '.github/', 'node_modules/', '.audit/', '.dsh-test/']) {
    assert.equal(path.startsWith(prefix), false, `npm pack must not include ${path}`)
  }
  assert.equal(path === 'decisions.tsv', false, 'npm pack must not include the decision log')
  assert.equal(path.endsWith('.tgz'), false, `npm pack must not include ${path}`)
  assert.equal(path.endsWith('.log'), false, `npm pack must not include ${path}`)
}
console.log(`Package contents are clean: ${pkg.name}@${pkg.version} (${paths.size} files)`)
