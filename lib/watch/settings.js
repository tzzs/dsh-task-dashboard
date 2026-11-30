/** Project-root validation for Task Watch clone destinations. */

import { constants } from 'node:fs'
import { accessSync, mkdirSync, statSync } from 'node:fs'
import { win32, posix } from 'node:path'

function absolute(path, platform) {
  if (platform === 'win32') return win32.isAbsolute(path) && !path.startsWith('\\') || win32.isAbsolute(path) && path.startsWith('\\\\')
  return posix.isAbsolute(path)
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
  } catch {
    return { ok: false, error: 'not-writable', path }
  }
  return { ok: true, path }
}

/** True when an absolute path ends at DSH's default workspace leaf. */
export function isDefaultWorkspacePath(path) {
  return typeof path === 'string' && /(?:^|[\\/])default-workspace[\\/]?$/i.test(path)
}
