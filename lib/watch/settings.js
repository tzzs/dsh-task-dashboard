/** Project-root validation for Task Watch clone destinations. */

import { constants } from 'node:fs'
import { accessSync, closeSync, mkdirSync, openSync, statSync, unlinkSync } from 'node:fs'
import { join, win32, posix } from 'node:path'

function absolute(path, platform) {
  if (platform === 'win32') return win32.isAbsolute(path) && !path.startsWith('\\') || win32.isAbsolute(path) && path.startsWith('\\\\')
  return posix.isAbsolute(path)
}

/**
 * Prove that the directory accepts a new file. Node's `access(..., W_OK)` is
 * a no-op on Windows, so a real write is the only honest check there; the
 * probe file is unique, hidden, and removed immediately.
 */
export function probeProjectRootWrite(path) {
  const file = join(path, `.dsh-task-dashboard-write-probe-${process.pid}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`)
  let descriptor
  try {
    descriptor = openSync(file, 'wx', 0o600)
  } finally {
    if (descriptor !== undefined) {
      try {
        closeSync(descriptor)
      } catch {
        // The write already proved the directory is writable.
      }
      try {
        unlinkSync(file)
      } catch {
        // A leftover probe file must not turn a writable root into an error.
      }
    }
  }
}

/**
 * Validate, and optionally create, the parent directory used for clones.
 * Returns only stable error codes for the browser; details stay in Host logs.
 */
export function validateProjectRoot(input, {
  platform = process.platform,
  stat = (path) => statSync(path),
  access = (path, mode) => accessSync(path, mode),
  mkdir = (path) => mkdirSync(path, { recursive: true }),
  probe = (path) => probeProjectRootWrite(path),
  create = false,
} = {}) {
  if (input === null || input === undefined || String(input).trim().length === 0) {
    return { ok: true, path: null }
  }
  const path = String(input).trim()
  if (path.length > 500 || /[\u0000-\u001f]/.test(path) || !absolute(path, platform)) {
    return { ok: false, error: 'invalid-path' }
  }
  let exists = true
  try {
    stat(path)
  } catch (error) {
    if (error?.code !== 'ENOENT') return { ok: false, error: 'invalid-path' }
    exists = false
  }
  if (!exists) {
    if (create !== true) return { ok: false, error: 'path-missing', path }
    try {
      mkdir(path)
    } catch {
      return { ok: false, error: 'create-failed', path }
    }
  }
  let entry
  try {
    entry = stat(path)
  } catch {
    return { ok: false, error: 'path-missing', path }
  }
  if (typeof entry?.isDirectory !== 'function' || entry.isDirectory() !== true) {
    return { ok: false, error: 'not-a-directory', path }
  }
  try {
    access(path, constants.W_OK)
    probe(path)
  } catch (error) {
    // The directory can disappear between stat and probe; that is not a
    // permission problem, so it keeps the missing-directory answer.
    return { ok: false, error: error?.code === 'ENOENT' ? 'path-missing' : 'not-writable', path }
  }
  return { ok: true, path }
}

/** True when an absolute path ends at DSH's default workspace leaf. */
export function isDefaultWorkspacePath(path) {
  return typeof path === 'string' && /(?:^|[\\/])default-workspace[\\/]?$/i.test(path)
}
