/**
 * Local checkout validation for Task Watch. A watched project is only usable
 * when its directory exists and its origin points at the watched GitHub
 * repository. The check uses git directly and never echoes a remote URL into
 * the browser.
 */

import { execFile } from 'node:child_process'
import { statSync } from 'node:fs'
import { LIMITS } from '../constants.js'

/** Parse a GitHub origin URL into `owner/name`, or null. */
export function parseGithubRemote(url) {
  if (typeof url !== 'string') return null
  const value = url.trim().replace(/\.git$/i, '')
  if (value.length === 0) return null
  const https = /^https?:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/i.exec(value)
  if (https !== null) return `${https[1]}/${https[2]}`.toLowerCase()
  const ssh = /^(?:ssh:\/\/)?git@github\.com[:/]([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/i.exec(value)
  if (ssh !== null) return `${ssh[1]}/${ssh[2]}`.toLowerCase()
  return null
}

function runGit(exec, gitPath, args, timeoutMs) {
  return new Promise((resolve) => {
    let settled = false
    const finish = (value) => {
      if (settled) return
      settled = true
      resolve(value)
    }
    try {
      exec(gitPath, args, { timeout: timeoutMs, windowsHide: true }, (error, stdout) => {
        if (error !== null && error !== undefined) {
          finish({
            ok: false,
            error,
            missing: error.code === 'ENOENT' || error.name === 'ENOENT',
          })
          return
        }
        finish({ ok: true, text: String(stdout ?? '') })
      })
    } catch (error) {
      finish({ ok: false, error, missing: false })
    }
  })
}

/**
 * @param options.exec - execFile-compatible function (injected in tests).
 * @param options.gitPath - git executable.
 * @param options.stat - directory probe (injected in tests).
 */
export function createLocalProbe({
  exec = execFile,
  gitPath = 'git',
  timeoutMs = LIMITS.watchGhTimeoutMs,
  stat = (path) => statSync(path),
} = {}) {
  /** @returns {Promise<{ ok: boolean, error?: string, detail?: string }>} */
  async function probe(repo) {
    if (typeof repo.path !== 'string' || repo.path.length === 0) return { ok: true }
    let entry
    try {
      entry = stat(repo.path)
    } catch (error) {
      return { ok: false, error: 'host-disconnected', detail: `stat ${error?.code ?? 'failed'}` }
    }
    if (entry === null || entry === undefined || typeof entry.isDirectory !== 'function' || entry.isDirectory() !== true) {
      return { ok: false, error: 'host-disconnected', detail: 'path is not a directory' }
    }
    const result = await runGit(exec, gitPath, ['-C', repo.path, 'remote', 'get-url', 'origin'], timeoutMs)
    if (result.ok !== true) {
      const code = result.missing ? 'host-disconnected' : 'no-remote'
      return { ok: false, error: code, detail: result.missing ? 'git not found' : 'git remote get-url failed' }
    }
    const origin = parseGithubRemote(result.text)
    if (origin === null) return { ok: false, error: 'no-remote', detail: 'origin is not a GitHub remote' }
    if (origin !== String(repo.id).toLowerCase()) {
      return { ok: false, error: 'remote-mismatch', detail: `origin is ${origin}` }
    }
    return { ok: true }
  }

  return { probe }
}
