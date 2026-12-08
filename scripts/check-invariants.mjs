/**
 * Source-level invariants for the runtime half of the plugin.
 *
 * These rules exist because the documentation used to state them as prose.
 * A rule that a check can enforce must not also live in a markdown file,
 * or the two drift apart.
 *
 * 1. The plugin never merges anything. The claim prompt may forbid merging,
 *    but no merge command may ever be issued.
 * 2. GitHub is read through the `gh` CLI only. No direct API host, no
 *    octokit, no request against github.com.
 * 3. Only the plugin's own stores touch the filesystem. A session log stays
 *    read-only: no other module may write to disk.
 */

import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { extname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const runtimeRoots = ['index.js', 'client.js', 'lib']

/** Modules allowed to write to disk. */
const WRITERS = new Set(['lib/persistence.js', 'lib/watch/store.js', 'lib/watch/settings.js'])

/**
 * Filesystem calls that change a file. `mkdir` is not one of them: a module
 * may create a directory inside the user's own checkout. Writing, renaming,
 * or removing a *file* is what needs a slot in the allowlist.
 */
const MUTATORS = [
  'writeFile', 'writeFileSync', 'appendFile', 'appendFileSync', 'createWriteStream',
  'rm', 'rmSync', 'rmdir', 'rmdirSync', 'unlink', 'unlinkSync',
  'rename', 'renameSync', 'copyFile', 'copyFileSync', 'truncate',
]

/** A merge or force-push command that would change a repository. */
const MERGE = [
  /\bgh\s+pr\s+merge\b/,
  /\bgh\s+api\b[^\n]*\bmerge\b/i,
  /\bgit\s+merge\b/,
  /\bgit\s+push\b/,
  /['"`]\s*--admin\b/,
]

/** A direct GitHub API call that would bypass the `gh` CLI. */
const DIRECT_API = [
  /api\.github\.com/i,
  /uploads\.github\.com/i,
  /github\.com\/graphql/i,
  /\boctokit\b/i,
]

function collect(target, files = []) {
  const path = join(root, target)
  if (statSync(path).isDirectory()) {
    for (const entry of readdirSync(path, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue
      collect(join(target, entry.name), files)
    }
    return files
  }
  if (extname(target) === '.js') files.push(target)
  return files
}

/** Drop comment-only lines so a rule that talks about a command is not a violation. */
function codeLines(text) {
  return text.split('\n').filter((line) => {
    const trimmed = line.trim()
    return trimmed !== '' && !trimmed.startsWith('//') && !trimmed.startsWith('*') && !trimmed.startsWith('/*')
  })
}

const sources = runtimeRoots.flatMap((target) => collect(target))

for (const file of sources) {
  // `path.relative()` uses '\\' on Windows. The allowlist and the diagnostics
  // are POSIX-style on every platform, so normalize only the comparison key.
  const relativePath = relative(root, join(root, file)).split('\\').join('/')
  const text = readFileSync(join(root, file), 'utf8')

  for (const line of codeLines(text)) {
    const where = `${relativePath}`
    for (const pattern of MERGE) {
      assert.equal(pattern.test(line), false, `${where} must not contain a merge or push command: ${line.trim()}`)
    }
    for (const pattern of DIRECT_API) {
      assert.equal(pattern.test(line), false, `${where} must not call the GitHub API directly: ${line.trim()}`)
    }
  }

  if (!WRITERS.has(relativePath)) {
    const imported = new Set()
    for (const match of text.matchAll(/import\s*\{([^}]*)\}\s*from\s*'node:fs(?:\/promises)?'/g)) {
      for (const name of match[1].split(',')) imported.add(name.trim().split(/\s+as\s+/)[0])
    }
    for (const name of imported) {
      assert.equal(MUTATORS.includes(name), false, `${relativePath} imports the mutating fs call ${name}; only ${[...WRITERS].join(', ')} may write to disk`)
    }
  }
}

console.log(`invariants: ${sources.length} runtime files carry no merge path, no direct GitHub API, and no disk writes outside the plugin stores`)
