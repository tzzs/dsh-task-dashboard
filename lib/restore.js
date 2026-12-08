/**
 * Best-effort restore of persisted sessions that are not live in this process.
 * Live sessions arrive through `ctx.sessions.list()` and `session/created`;
 * this module only fills the board's history after a restart. A missing query
 * service or an unreadable log leaves the card visible with an incomplete-data
 * marker instead of hiding it.
 */

/** How many persisted sessions one restore pass may bring back. */
export const MAX_COLD_SESSIONS = 50

export async function restorePersistedSessions({ ctx, store, logger = console, signal, limit = MAX_COLD_SESSIONS } = {}) {
  let query
  try {
    query = ctx.get?.('sessionQuery')
  } catch {
    query = undefined
  }
  if (query === undefined || query === null || typeof query.listSessions !== 'function') {
    return { restored: 0, failed: 0, unavailable: true }
  }
  let records
  try {
    records = await query.listSessions(signal)
  } catch (error) {
    logger.warn?.(`task-dashboard: persisted session list failed (${error?.code ?? 'unknown'})`)
    return { restored: 0, failed: 0, unavailable: true }
  }
  const candidates = records
    .filter((record) => record?.header?.cwd !== undefined && record.header.origin !== 'subagent')
    .filter((record) => {
      const facts = store.getFacts(record.header.id)
      return facts === undefined || facts.live !== true
    })
    .sort((left, right) => (right.header.createdAt ?? 0) - (left.header.createdAt ?? 0))
    .slice(0, limit)

  let restored = 0
  let failed = 0
  for (const record of candidates) {
    if (signal?.aborted) break
    try {
      const snapshot = await query.readSession(record.header.id)
      store.ingestLog(snapshot.session, snapshot.events, { live: false })
      restored += 1
    } catch (error) {
      failed += 1
      logger.warn?.(`task-dashboard: session history unavailable for ${record.header.id} (${error?.code ?? 'unknown'})`)
      store.ingestLog(record.header, [], {
        live: false,
        historyUnavailable: true,
        historyIncomplete: true,
      })
    }
  }
  return { restored, failed, unavailable: false }
}
