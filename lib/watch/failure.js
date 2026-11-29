/**
 * Failure classification for Task Watch. The browser gets one stable category
 * per failed repository plus a retryable flag; the raw gh or git error stays in
 * the Host log for diagnosis.
 */

export const FAILURE_CATEGORIES = Object.freeze([
  'host-disconnected',
  'no-remote',
  'repo-not-found',
  'gh-permission',
  'gh-auth',
  'gh-missing',
  'timeout',
  'rate-limited',
  'unknown',
])

/** Map an internal failure code to one UI category. */
export function classifyFailure(code) {
  switch (code) {
    case 'host-disconnected':
    case 'path-missing':
      return { category: 'host-disconnected', retryable: true }
    case 'no-remote':
    case 'remote-mismatch':
      return { category: 'no-remote', retryable: true }
    case 'repo-not-found':
    case 'not-found':
      return { category: 'repo-not-found', retryable: true }
    case 'gh-permission':
    case 'forbidden':
      return { category: 'gh-permission', retryable: true }
    case 'gh-auth':
      return { category: 'gh-auth', retryable: true }
    case 'gh-not-found':
    case 'gh-missing':
      return { category: 'gh-missing', retryable: true }
    case 'timeout':
      return { category: 'timeout', retryable: true }
    case 'rate-limited':
      return { category: 'rate-limited', retryable: true }
    default:
      return { category: 'unknown', retryable: true }
  }
}
