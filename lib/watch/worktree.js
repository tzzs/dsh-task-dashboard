/**
 * Prepare a repository checkout and a deterministic worktree for a Task Watch
 * claim. Clone uses `gh repo clone`, so private-repository credentials stay in
 * gh's credential helper and never enter a URL or a log.
 */

import { execFile } from 'node:child_process'
import { constants } from 'node:fs'
import { accessSync, existsSync, mkdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { parseGithubRemote } from './local.js'
import { validateProjectRoot } from './settings.js'

function command(exec, file, args, timeoutMs, maxBuffer) {
  return new Promise((resolve) => {
    let settled = false
    const finish = (result) => {
      if (settled) return
      settled = true
      resolve(result)
    }
    try {
      exec(file, args, { timeout: timeoutMs, maxBuffer, windowsHide: true }, (error, stdout, stderr) => {
        if (error !== null && error !== undefined) {
          finish({ ok: false, error, stdout: String(stdout ?? ''), stderr: String(stderr ?? '') })
          return
        }
        finish({ ok: true, stdout: String(stdout ?? ''), stderr: String(stderr ?? '') })
      })
    } catch (error) {
      finish({ ok: false, error, stdout: '', stderr: '' })
    }
  })
}

function targetNames(kind, number, mode) {
  if (kind === 'issue') {
    return { taskId: `issue-${number}`, branch: `feat/issue-${number}` }
  }
  if (mode === 'review') return { taskId: `pr-${number}-review`, branch: `review/pr-${number}` }
  if (mode === 'fix') return { taskId: `pr-${number}-fix`, branch: `fix/pr-${number}` }
  return { taskId: `pr-${number}`, branch: `feat/pr-${number}` }
}

function pathExists(path) {
  return existsSync(path)
}

function parseWorktrees(text) {
  const output = []
  let current = null
  for (const line of String(text ?? '').split(/\r?\n/)) {
    if (line.startsWith('worktree ')) {
      current = { path: line.slice(9).trim(), branch: null }
      output.push(current)
    } else if (line.startsWith('branch ') && current !== null) {
      current.branch = line.slice(7).trim().replace(/^refs\/heads\//, '')
    }
  }
  return output
}

/** Create the checkout/worktree preparation boundary. */
export function createWorktreePreparer({
  exec = execFile,
  gitPath = 'git',
  ghPath = 'gh',
  timeoutMs = 60_000,
  maxBuffer = 8 * 1024 * 1024,
  stat = (path) => statSync(path),
  exists = pathExists,
  access = (path, mode) => accessSync(path, mode),
  mkdir = (path) => mkdirSync(path, { recursive: true }),
  probe = undefined,
  platform = process.platform,
} = {}) {
  const git = (args) => command(exec, gitPath, args, timeoutMs, maxBuffer)
  const ghClone = (repoId, path) => command(exec, ghPath, ['repo', 'clone', repoId, path], timeoutMs, maxBuffer)

  async function isGitRepo(path) {
    if (!exists(path)) return false
    const result = await git(['-C', path, 'rev-parse', '--is-inside-work-tree'])
    return result.ok === true && result.stdout.trim() === 'true'
  }

  async function originOf(path) {
    const result = await git(['-C', path, 'remote', 'get-url', 'origin'])
    return result.ok === true ? parseGithubRemote(result.stdout) : null
  }

  async function fetchRepo(path) {
    const result = await git(['-C', path, 'fetch', '--prune', 'origin'])
    return result.ok === true ? { ok: true } : { ok: false, error: 'fetch-failed', detail: result.stderr }
  }

  async function cloneInto(repo, path) {
    const result = await ghClone(repo.id, path)
    if (result.ok === true) return { ok: true, cloned: true }
    // Another caller may have completed the same clone while we waited.
    if (await isGitRepo(path) && (await originOf(path)) === repo.id) {
      return { ok: true, cloned: false }
    }
    return { ok: false, error: 'clone-failed', detail: result.stderr }
  }

  async function checkout(repo, projectRoot) {
    const configured = typeof repo.path === 'string' ? repo.path : ''
    const configuredExists = configured.length > 0 && exists(configured)
    if (!configuredExists && (typeof projectRoot !== 'string' || projectRoot.length === 0)) {
      return { ok: false, error: 'project-root-missing' }
    }
    const preferred = configuredExists ? configured : join(projectRoot, repo.name)
    if (exists(preferred)) {
      let entry
      try {
        entry = stat(preferred)
      } catch {
        return { ok: false, error: 'checkout-conflict' }
      }
      if (entry === null || entry === undefined || typeof entry.isDirectory !== 'function' || entry.isDirectory() !== true) {
        return { ok: false, error: 'checkout-conflict' }
      }
      if (!(await isGitRepo(preferred))) {
        return { ok: false, error: 'checkout-conflict' }
      }
      if ((await originOf(preferred)) !== repo.id) {
        return { ok: false, error: 'checkout-conflict' }
      }
      const fetched = await fetchRepo(preferred)
      if (fetched.ok !== true) return fetched
      return { ok: true, path: preferred, cloned: false }
    }

    const root = validateProjectRoot(projectRoot, {
      platform,
      stat,
      access,
      mkdir,
      ...(probe === undefined ? {} : { probe }),
      create: false,
    })
    if (root.ok !== true) return root
    const cloned = await cloneInto(repo, preferred)
    if (cloned.ok !== true) return cloned
    if (!(await isGitRepo(preferred))) return { ok: false, error: 'clone-failed' }
    if ((await originOf(preferred)) !== repo.id) return { ok: false, error: 'checkout-conflict' }
    return { ok: true, path: preferred, cloned: cloned.cloned }
  }

  async function ensureWorktree(repoPath, kind, number, mode) {
    const { taskId, branch } = targetNames(kind, number, mode)
    const worktreePath = join(repoPath, '.agents', 'worktrees', taskId)
    if (exists(worktreePath)) {
      const listed = await git(['-C', repoPath, 'worktree', 'list', '--porcelain'])
      if (listed.ok !== true) return { ok: false, error: 'worktree-failed', detail: listed.stderr }
      const found = parseWorktrees(listed.stdout).find((entry) => entry.path === worktreePath)
      if (found === undefined) return { ok: false, error: 'worktree-conflict' }
      if (found.branch !== branch) return { ok: false, error: 'worktree-conflict' }
      return { ok: true, worktreePath, branch, taskId, reused: true }
    }
    try {
      mkdir(join(repoPath, '.agents', 'worktrees'), { recursive: true })
    } catch {
      return { ok: false, error: 'worktree-failed' }
    }
    const branchExists = await git(['-C', repoPath, 'show-ref', '--verify', '--quiet', `refs/heads/${branch}`])
    const base = await git(['-C', repoPath, 'rev-parse', '--verify', 'origin/HEAD'])
    const start = base.ok === true ? base.stdout.trim() : 'HEAD'
    const args = branchExists.ok === true
      ? ['-C', repoPath, 'worktree', 'add', worktreePath, branch]
      : ['-C', repoPath, 'worktree', 'add', '-b', branch, worktreePath, start]
    const added = await git(args)
    if (added.ok !== true) return { ok: false, error: 'worktree-failed', detail: added.stderr }
    return { ok: true, worktreePath, branch, taskId, reused: false }
  }

  async function prepare(repo, { kind, number, mode = 'work', projectRoot = '' } = {}) {
    const checkedOut = await checkout(repo, projectRoot)
    if (checkedOut.ok !== true) return checkedOut
    const worktree = await ensureWorktree(checkedOut.path, kind, number, mode)
    if (worktree.ok !== true) return worktree
    return {
      ok: true,
      repoPath: checkedOut.path,
      cloned: checkedOut.cloned === true,
      ...worktree,
    }
  }

  return { prepare, targetNames }
}
