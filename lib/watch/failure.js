/**
 * Failure classification for Task Watch. The browser gets one stable category
 * per failed repository plus a retryable flag; the raw gh or git error stays in
 * the Host log for diagnosis.
 */

export const FAILURE_CATEGORIES = Object.freeze([
  'host-disconnected',
  'no-remote',
  'gh-auth',
  'timeout',
  'rate-limited',
  'unknown',
])

/** Map an internal failure code to one UI category. */
export function classifyFailure(code) {
  switch (code) {
    case 'host-disconnected':
    case 'path-missing':
    case 'gh-not-found':
      return { category: 'host-disconnected', retryable: true }
    case 'no-remote':
    case 'remote-mismatch':
      return { category: 'no-remote', retryable: true }
    case 'gh-auth':
    case 'repo-not-found':
      return { category: 'gh-auth', retryable: true }
    case 'timeout':
      return { category: 'timeout', retryable: true }
    case 'rate-limited':
      return { category: 'rate-limited', retryable: true }
    default:
      return { category: 'unknown', retryable: true }
  }
}
