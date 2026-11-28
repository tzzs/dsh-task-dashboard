/**
 * Bounded, secret-aware text handling for every value that can reach a prompt,
 * a summary, an HTTP payload, or the browser. The rules are intentionally
 * conservative: a false positive costs a little context, a missed credential
 * leaks one.
 */

const PRIVATE_KEY = /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/gi
const BEARER = /\bBearer\s+[A-Za-z0-9._~+/=-]+/gi
const JWT = /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g
const HEADER_SECRET = /\b(authorization|proxy-authorization|cookie|set-cookie)\b["']?\s*[:=]\s*(?:"[^"]*"|'[^']*'|(?:Basic|Bearer|Digest|Negotiate|NTLM)\s+[^\s"',;}]+|[^\s"',;}]+)/gi
const BASIC = /\b(Basic|Digest|Negotiate|NTLM)\s+[A-Za-z0-9+/=._~-]{8,}/gi
const NAMED_SECRET = /\b(api[_-]?key|access[_-]?token|refresh[_-]?token|id[_-]?token|auth[_-]?token|token|password|passwd|secret|client[_-]?secret)\b["']?\s*[:=]\s*(?:"[^"]*"|'[^']*'|[^\s"',;}]+)/gi
const ENV_SECRET = /\b([A-Z][A-Z0-9_]*(?:SECRET|TOKEN|PASSWORD|PASSWD|API_KEY|ACCESS_KEY|PRIVATE_KEY)[A-Z0-9_]*)\b["']?\s*[:=]\s*(?:"[^"]*"|'[^']*'|[^\s"',;}]+)/g
const CLI_SECRET = /(--?(?:password|passwd|token|api[_-]?key|secret|access[_-]?token|refresh[_-]?token|client[_-]?secret)(?:=|\s+))(?:"[^"]*"|'[^']*'|\S+)/gi
const KNOWN_KEY = /\b(?:sk|pk|rk)-[A-Za-z0-9_-]{10,}\b/g
const GITHUB_TOKEN = /\bgh[pousr]_[A-Za-z0-9]{20,}\b/g
const SLACK_TOKEN = /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g
const AWS_KEY = /\bAKIA[0-9A-Z]{16}\b/g
const URL_CREDENTIAL = /([a-z][a-z0-9+.-]*:\/\/)([^/\s:@]+):([^/\s@]+)@/gi
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g

/** Apply every secret rule to a string. Non-strings become an empty string. */
export function redactSecrets(value) {
  if (typeof value !== 'string') return ''
  return value
    .replace(PRIVATE_KEY, '[redacted-private-key]')
    .replace(HEADER_SECRET, (_match, name) => `${name}=[redacted]`)
    .replace(BASIC, (_match, scheme) => `${scheme} [redacted]`)
    .replace(NAMED_SECRET, (_match, name) => `${name}=[redacted]`)
    .replace(ENV_SECRET, (_match, name) => `${name}=[redacted]`)
    .replace(CLI_SECRET, (_match, flag) => `${flag}[redacted]`)
    .replace(BEARER, 'Bearer [redacted]')
    .replace(JWT, '[redacted-token]')
    .replace(KNOWN_KEY, '[redacted-key]')
    .replace(GITHUB_TOKEN, '[redacted-token]')
    .replace(SLACK_TOKEN, '[redacted-token]')
    .replace(AWS_KEY, '[redacted-key]')
    .replace(URL_CREDENTIAL, '$1[redacted]@')
    .replace(CONTROL, '')
}

/** Truncate by Unicode code point, appending one ellipsis when shortened. */
export function truncateCodePoints(value, maximum) {
  if (typeof value !== 'string' || maximum <= 0) return ''
  const points = Array.from(value)
  if (points.length <= maximum) return value
  return `${points.slice(0, Math.max(0, maximum - 1)).join('')}…`
}

/**
 * Normalize, redact, and bound a text value.
 * @param value - untrusted text.
 * @param maximum - code-point cap including the ellipsis.
 * @param options.oneLine - collapse every whitespace run into one space.
 * @returns safe text, or an empty string.
 */
export function cleanText(value, maximum, options = {}) {
  if (typeof value !== 'string') return ''
  let text = redactSecrets(value).replace(/\r\n?/g, '\n')
  if (options.oneLine === true) text = text.replace(/\s+/g, ' ')
  else {
    text = text.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n')
  }
  return truncateCodePoints(text.trim(), maximum)
}

/** Clean an arbitrary JSON value for display: strings are redacted, depth and size are bounded. */
export function cleanJson(value, maximumChars = 800, depth = 0) {
  if (depth > 4) return '[truncated]'
  if (typeof value === 'string') return cleanText(value, maximumChars, { oneLine: true })
  if (typeof value === 'number' || typeof value === 'boolean' || value === null) {
    return typeof value === 'string' ? cleanText(value, maximumChars, { oneLine: true }) : value
  }
  if (Array.isArray(value)) {
    return value.slice(0, 12).map((item) => cleanJson(item, Math.max(40, Math.floor(maximumChars / 4)), depth + 1))
  }
  if (typeof value === 'object') {
    const output = {}
    let used = 0
    for (const [key, item] of Object.entries(value).slice(0, 24)) {
      if (used >= maximumChars) break
      const cleanedKey = cleanText(key, 80, { oneLine: true })
      const cleaned = cleanJson(item, Math.max(40, Math.floor(maximumChars / 4)), depth + 1)
      output[cleanedKey] = cleaned
      used += JSON.stringify(cleaned).length
    }
    return output
  }
  return ''
}
