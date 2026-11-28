/**
 * Syntax-check every runtime, script, and test module in the package. The
 * package ships plain ESM with no compile step, so this is the build gate
 * `prepack` runs before npm packs the tarball.
 */

import { execFileSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { extname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const skip = new Set(['.git', 'node_modules', 'dist', 'coverage', '.audit', '.dsh-test'])
const files = []

function walk(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (skip.has(entry.name)) continue
    const path = join(directory, entry.name)
    if (entry.isDirectory()) {
      walk(path)
      continue
    }
    if (extname(entry.name) === '.js' || extname(entry.name) === '.mjs') files.push(path)
  }
}

walk(root)
files.sort()
for (const file of files) {
  try {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' })
  } catch (error) {
    process.stderr.write(String(error.stderr ?? error.message))
    process.exit(1)
  }
}
console.log(`typecheck: ${files.length} files`)
