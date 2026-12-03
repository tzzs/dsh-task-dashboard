/**
 * One LM summary call per invocation. The service owns route selection,
 * input/output bounds, timeout, cancellation, stream assembly, and strict
 * parsing. It never writes a session event and never logs a prompt.
 */

import { LIMITS } from '../constants.js'
import { SummaryError, parseSummaryOutput, sanitizeSummary } from './parse.js'
import { SYSTEM_PROMPT, buildSummaryInput, buildUserPrompt } from './prompt.js'

function routeKey(route) {
  return `${route.provider}\u0000${route.model}`
}

/** Candidate routes in preference order: the session's own route, the default, then any live route. */
export function resolveRouteCandidates(ctx, facts) {
  const candidates = []
  const seen = new Set()
  const add = (value) => {
    if (value === null || typeof value !== 'object') return
    if (typeof value.provider !== 'string' || typeof value.model !== 'string') return
    if (value.provider.length === 0 || value.model.length === 0) return
    const key = routeKey(value)
    if (seen.has(key)) return
    seen.add(key)
    candidates.push({ provider: value.provider, model: value.model })
  }
  add(facts?.modelRoute)
  try {
    add(ctx.get?.('agentDefaultModel')?.currentSelection?.())
  } catch {
    // A deployment without the default-model service still has live routes.
  }
  try {
    for (const session of ctx.sessions?.list?.() ?? []) {
      const config = session.requestHeader?.()?.config
      add(config)
    }
  } catch {
    // Route discovery is best effort; the prepared call reports the real failure.
  }
  return candidates
}

/** Auxiliary summaries do not need the conversation's highest reasoning effort. */
function chooseSummaryControls(controls, model) {
  const effort = model?.reasoning?.efforts?.[0]?.id
  return effort === undefined ? controls : { ...controls, reasoningEffort: effort }
}

async function prepareCall(ctx, candidates, signal, maxTokens) {
  let lastError
  for (const route of candidates) {
    if (signal.aborted) throw signal.reason
    try {
      return await ctx.llm.prepareCall(
        { ...route, maxTokens },
        signal,
        chooseSummaryControls,
      )
    } catch (error) {
      lastError = error
    }
  }
  throw new SummaryError('route_missing', lastError === undefined ? 'no model route' : 'no preparable model route')
}

function normalizeFailure(error, timedOut, outerSignal) {
  if (timedOut) return new SummaryError('timeout')
  if (outerSignal.aborted) return new SummaryError('aborted')
  if (error instanceof SummaryError) return error
  return new SummaryError('provider_error')
}

/**
 * Build the summary service.
 * @param options.ctx - Host context carrying `llm`, `sessions`, and optional services.
 * @param options.now - clock, injectable for tests.
 * @param options.logger - object with a `warn` method.
 * @param options.limits - override bounds in tests.
 */
export function createSummaryService({ ctx, now = Date.now, logger = console, limits = LIMITS }) {
  return async function summarize({ sessionId, snapshot, facts }, outerSignal = new AbortController().signal) {
    const startedAt = now()
    const controller = new AbortController()
    let timedOut = false
    const abortFromOuter = () => controller.abort(outerSignal.reason)
    if (outerSignal.aborted) abortFromOuter()
    else outerSignal.addEventListener('abort', abortFromOuter, { once: true })
    const timer = setTimeout(() => {
      timedOut = true
      controller.abort(new SummaryError('timeout'))
    }, limits.summaryTimeoutMs)
    timer.unref?.()

    try {
      if (snapshot === null || typeof snapshot !== 'object' || facts === null || typeof facts !== 'object') {
        throw new SummaryError('no_session')
      }
      const input = buildSummaryInput(snapshot, facts, snapshot.semanticSummary)
      const prompt = buildUserPrompt(input)
      if (prompt.length > limits.summaryInputChars + 2000) throw new SummaryError('input_too_large')
      const candidates = resolveRouteCandidates(ctx, facts)
      if (candidates.length === 0) throw new SummaryError('route_missing')
      const call = await prepareCall(ctx, candidates, controller.signal, limits.summaryMaxOutputTokens)
      const messages = [{ role: 'user', content: [{ type: 'text', text: prompt }] }]
      const options = {
        ...call.config,
        messages,
        system: SYSTEM_PROMPT,
        sessionId: facts.sessionId,
        purpose: 'task-dashboard-summary',
        signal: controller.signal,
      }

      let deltaText = ''
      let blockText = ''
      let finish = null
      for await (const chunk of call.stream(options)) {
        if (controller.signal.aborted) throw controller.signal.reason
        if (chunk?.type === 'text-delta' && typeof chunk.text === 'string') deltaText += chunk.text
        else if (chunk?.type === 'block-end' && chunk.block?.type === 'text' && typeof chunk.block.text === 'string') {
          blockText += chunk.block.text
        } else if (chunk?.type === 'finish') {
          finish = chunk.reason
        }
      }
      if (controller.signal.aborted) throw controller.signal.reason
      if (finish === null) throw new SummaryError('stream_incomplete')
      if (finish.kind === 'error') throw new SummaryError('provider_error')
      if (finish.kind === 'aborted') throw new SummaryError('aborted')

      const output = deltaText.length > 0 ? deltaText : blockText
      const parsed = parseSummaryOutput(output)
      const summary = sanitizeSummary({
        ...parsed,
        generatedAt: now(),
        basedOnEventSeq: snapshot.freshness?.lastEventSeq ?? 0,
      })
      if (summary === null) throw new SummaryError('invalid_shape')
      return summary
    } catch (error) {
      const failure = normalizeFailure(error, timedOut, outerSignal)
      logger.warn?.(`task-dashboard: summary failed for ${sessionId} (${failure.code}) after ${now() - startedAt}ms`)
      throw failure
    } finally {
      clearTimeout(timer)
      outerSignal.removeEventListener?.('abort', abortFromOuter)
    }
  }
}
