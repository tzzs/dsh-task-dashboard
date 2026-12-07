import assert from 'node:assert/strict'
import test from 'node:test'
import { cleanText, redactSecrets, truncateCodePoints } from '../lib/redact.js'

const SK = 'sk-' + 'abcdefghijklmnop'
const GH = 'ghp_' + 'abcdefghijklmnopqrstuvwxyz'
const BASIC = 'Basic ' + 'BasicSecretValue123'
const AUTH = '{"authorization":"' + BASIC + '"}'
const API_JSON = '{"api_key": "' + SK + '"}'
const PASSWORD_JSON = '{"password":"' + 'hunter2' + '"}'
const AWS_VALUE = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMN'
const AWS = 'AWS_SECRET_ACCESS_KEY=' + AWS_VALUE
const CLI = '--' + 'password ' + 'hunter2'
const CLI_EQ = '--' + 'password=' + 'hunter2'
const CLI_API = '--' + 'api-key "' + SK + '"'
const URL_PASSWORD = 'URLPasswordValue123'
const URL = 'https://user:' + URL_PASSWORD + '@example.com/x'
const JWT = 'eyJ' + 'abcdefghijklmnop' + '.' + 'qrstuvwxyzABCDEFGH' + '.' + 'abcdefghijklmnop'
const PRIVATE = '-----BEGIN ' + 'PRIVATE KEY-----\nMIIBVgIBADAN\n-----END ' + 'PRIVATE KEY-----'
const TOKEN = 'token=' + 'pw12345'

const SECRETS = [
  [PASSWORD_JSON, 'hunter2'],
  [AUTH, 'BasicSecretValue123'],
  [API_JSON, SK],
  ['Authorization: Bearer ' + 'abcdefghijklmnop', 'abcdefghijklmnop'],
  [BASIC, 'BasicSecretValue123'],
  [CLI, 'hunter2'],
  [CLI_EQ, 'hunter2'],
  [CLI_API, SK],
  [AWS, AWS_VALUE],
  [TOKEN, 'pw12345'],
  [URL, URL_PASSWORD],
  [SK, SK],
  [GH, GH],
  [JWT, JWT],
  [PRIVATE, 'MIIBVgIBADAN'],
]

test('common credential forms are redacted before display or prompting', () => {
  for (const [text, secret] of SECRETS) {
    const redacted = redactSecrets(text)
    assert.equal(redacted.includes(secret), false, text)
  }
})

test('ordinary text and commit hashes survive redaction', () => {
  assert.equal(redactSecrets('run the tests'), 'run the tests')
  assert.equal(redactSecrets('commit 0123456789abcdef0123456789abcdef01234567'), 'commit 0123456789abcdef0123456789abcdef01234567')
})

test('nested JSON strings are redacted and bounded', () => {
  const text = redactSecrets(JSON.stringify({
    command: 'curl -H "Authorization: Bearer ' + 'abcdefghijklmnop' + '"',
    output: { password: 'hunter2', lines: ['ok', TOKEN] },
  }))
  assert.equal(text.includes('abcdefghijklmnop'), false)
  assert.equal(text.includes('hunter2'), false)
  assert.equal(text.includes('pw12345'), false)
  assert.equal(text.includes('ok'), true)
})

test('truncation is Unicode aware and one-line cleaning collapses whitespace', () => {
  assert.equal(Array.from(truncateCodePoints('你好世界', 3)).length, 3)
  assert.equal(truncateCodePoints('你好世界', 3).endsWith('…'), true)
  assert.equal(cleanText('a\n\n\nb', 20, { oneLine: true }), 'a b')
  assert.equal(cleanText('  hello  ', 20), 'hello')
})

test('every credential family the contract names is redacted, not only the common one', () => {
  const SLACK = 'xoxb-' + '1234567890abcdef'
  const AWS_ACCESS = 'AKIA' + 'EXAMPLEKEY123456'
  const families = [
    ['pk-' + 'abcdefghijklmnop', 'pk-abcdefghijklmnop'],
    ['rk-' + 'abcdefghijklmnop', 'rk-abcdefghijklmnop'],
    ['gho_' + 'abcdefghijklmnopqrstuvwxyz', 'gho_abcdefghijklmnopqrstuvwxyz'],
    ['ghu_' + 'abcdefghijklmnopqrstuvwxyz', 'ghu_abcdefghijklmnopqrstuvwxyz'],
    ['ghs_' + 'abcdefghijklmnopqrstuvwxyz', 'ghs_abcdefghijklmnopqrstuvwxyz'],
    ['ghr_' + 'abcdefghijklmnopqrstuvwxyz', 'ghr_abcdefghijklmnopqrstuvwxyz'],
    [SLACK, SLACK],
    [AWS_ACCESS, AWS_ACCESS],
    ['secret=' + 'hunter2', 'hunter2'],
    ['client_secret: ' + 'hunter2', 'hunter2'],
  ]
  for (const [text, secret] of families) {
    assert.equal(redactSecrets(text).includes(secret), false, text)
  }
})

test('control characters never reach a prompt or a card', () => {
  assert.equal(redactSecrets('a' + '\u0000' + 'b' + '\u0007' + 'c'), 'abc')
})
