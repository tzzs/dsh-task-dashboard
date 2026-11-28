/** Strict interpretation of one LM summary response. */

import { LIMITS } from '../constants.js'
import { cleanText } from '../redact.js'

export class SummaryError extends Error {
  constructor(code, message = code) {
    super(message)
    this.name = 'SummaryError'
    this.code = code
  }
}

const CONFIDENCE = new Set(['high', 'medium', 'low'])

function required(value, maximum, field) {
  const text = cleanText(value, maximum, { oneLine: true })
  if (text.length === 0) throw new SummaryError('invalid_shape', `${field} is required`)
  return text
}

function optional(value, maximum, field) {
  if (value === null || value === undefined) return null
  if (typeof value !== 'string') throw new SummaryError('invalid_shape', `${field} must be a string or null`)
  const text = cleanText(value, maximum, { oneLine: true })
  return text.length === 0 ? null : text
}

/**
 * Parse the model's exact JSON object. Markdown fences, prose around the
 * object, arrays, and missing required fields are failures rather than
 * best-effort guesses: a board must never present invented progress.
 */
export function parseSummaryOutput(text) {
  if (typeof text !== 'string' || text.trim().length === 0) {
    throw new SummaryError('empty_output')
  }
  if (text.length > 20000) throw new SummaryError('output_too_large')
  let value
  try {
    value = JSON.parse(text.trim())
  } catch {
    throw new SummaryError('invalid_json')
  }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new SummaryError('invalid_shape')
  }
  const headline = required(value.headline, LIMITS.summaryHeadlineChars, 'headline')
  const progress = required(value.progress, LIMITS.summaryProgressChars, 'progress')
  const currentAction = required(value.currentAction, LIMITS.summaryActionChars, 'currentAction')
  const risk = optional(value.risk, LIMITS.summaryRiskChars, 'risk')
  const nextStep = optional(value.nextStep, LIMITS.summaryNextChars, 'nextStep')
  const confidence = CONFIDENCE.has(value.confidence) ? value.confidence : 'low'
  return { headline, progress, currentAction, risk, nextStep, confidence }
}

/**
 * Validate a summary already stored or received, preserving its generation
 * metadata. Invalid values become null so corrupted state cannot reach the UI.
 */
export function sanitizeSummary(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null
  let parsed
  try {
    parsed = {
      headline: required(value.headline, LIMITS.summaryHeadlineChars, 'headline'),
      progress: required(value.progress, LIMITS.summaryProgressChars, 'progress'),
      currentAction: required(value.currentAction, LIMITS.summaryActionChars, 'currentAction'),
      risk: optional(value.risk, LIMITS.summaryRiskChars, 'risk'),
      nextStep: optional(value.nextStep, LIMITS.summaryNextChars, 'nextStep'),
      confidence: CONFIDENCE.has(value.confidence) ? value.confidence : 'low',
    }
  } catch {
    return null
  }
  const generatedAt = Number(value.generatedAt)
  const basedOnEventSeq = Number(value.basedOnEventSeq)
  return {
    ...parsed,
    generatedAt: Number.isFinite(generatedAt) && generatedAt >= 0 ? generatedAt : 0,
    basedOnEventSeq: Number.isInteger(basedOnEventSeq) && basedOnEventSeq >= 0 ? basedOnEventSeq : 0,
  }
}
