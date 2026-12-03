/**
 * Keep the release metadata, npm manifest, lockfile, and packed file whitelist
 * consistent. Runs in CI before a release and in the publish workflow after a
 * tag, so a version bump cannot drift between package.json, the lockfile, and
 * the release-please manifest.
 */

import assert from 'node:assert/strict'
import { access, readFile } from 'node:fs/promises'

const root = new URL('..', import.meta.url)
const json = async (path) => JSON.parse(await readFile(new URL(path, root), 'utf8'))

const config = await json('release-please-config.json')
const manifest = await json('.release-please-manifest.json')
const pkg = await json('package.json')
const lock = await json('package-lock.json')

assert.deepEqual(Object.keys(config.packages).sort(), ['.'])
assert.deepEqual(Object.keys(manifest).sort(), ['.'])
const release = config.packages['.']
assert.equal(release['release-type'], 'node')
assert.equal(release['include-component-in-tag'], false)
assert.equal(release['include-v-in-tag'], true)
assert.equal(release['changelog-path'], 'CHANGELOG.md')
assert.equal(typeof config['bootstrap-sha'], 'string', 'the first release needs a bootstrap SHA')

assert.equal(pkg.name, '@tanzz/dsh-task-dashboard')
assert.match(pkg.version, /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/)
assert.equal(manifest['.'], pkg.version, 'manifest version must match package.json')
assert.equal(lock.version, pkg.version, 'lockfile version must match package.json')
assert.equal(lock.packages[''].version, pkg.version, 'lockfile root must match package.json')
assert.equal(lock.name, pkg.name, 'lockfile name must match package.json')
assert.notEqual(pkg.private, true, 'the package must be publishable')
assert.equal(pkg.publishConfig?.access, 'public')
assert.equal(pkg.publishConfig?.provenance, true)
assert.equal(pkg.engines?.node, '>=20')
assert.equal(pkg.license, 'MIT')
assert.equal(pkg.repository?.url, 'git+https://github.com/tzzs/dsh-task-dashboard.git')
assert.equal(pkg.homepage, 'https://github.com/tzzs/dsh-task-dashboard#readme')
assert.equal(pkg.bugs?.url, 'https://github.com/tzzs/dsh-task-dashboard/issues')

const requiredFiles = [
  'index.js',
  'client.js',
  'lib',
  'locale/*.json',
  'icon.svg',
  'cordis.patch.yml',
  'README.md',
  'README.zh.md',
  'LICENSE',
  'CHANGELOG.md',
]
for (const path of requiredFiles) assert.ok(pkg.files.includes(path), `package.json files must include ${path}`)
for (const path of pkg.files) {
  assert.equal(path.startsWith('test'), false, `test files must not be packed: ${path}`)
  assert.equal(path.startsWith('docs'), false, `docs must not be packed: ${path}`)
  assert.equal(path.startsWith('scripts'), false, `scripts must not be packed: ${path}`)
  assert.equal(path.startsWith('.github'), false, `workflows must not be packed: ${path}`)
}

for (const path of ['index.js', 'client.js', 'cordis.patch.yml', 'icon.svg', 'locale/zh.json', 'locale/en.json', 'LICENSE', 'README.md', 'README.zh.md', 'CHANGELOG.md']) {
  await access(new URL(path, root))
}
const license = (await readFile(new URL('LICENSE', root), 'utf8')).replace(/\r\n/g, '\n')
assert.match(license, /^MIT License\n/, 'the repository license must stay MIT')
const patch = await readFile(new URL('cordis.patch.yml', root), 'utf8')
assert.match(patch, /@tanzz\/dsh-task-dashboard/, 'the bundle patch must name the published package')
const client = await readFile(new URL('client.js', root), 'utf8')
assert.match(client, /id: '@tanzz\/dsh-task-dashboard'/, 'the client module id must match the package name')

console.log(`Release metadata is consistent: ${pkg.name}@${pkg.version}`)
