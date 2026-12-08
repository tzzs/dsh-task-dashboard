/**
 * Host half of the Task Dashboard bundle.
 *
 * The session event feed is reduced per session, the summary scheduler owns
 * one in-flight LM request per session, and the exact Web routes in
 * `ROUTES` expose the board. The plugin never appends to a session log: `session/event` is read
 * only, so a plugin record can never make another reader's log invalid.
 */

import { ROUTES, VERSION } from './lib/constants.js'
import { createRoutes } from './lib/http/routes.js'
import { createSummaryPersistence, migrateLegacyDataDir } from './lib/persistence.js'
import { createTaskStore } from './lib/store.js'
import { restorePersistedSessions } from './lib/restore.js'
import { createSummaryScheduler } from './lib/summary/scheduler.js'
import { createSummaryService } from './lib/summary/service.js'
import { createClaimer } from './lib/watch/claim.js'
import { createGhRunner } from './lib/watch/gh.js'
import { createLocalProbe } from './lib/watch/local.js'
import { createWatchService } from './lib/watch/service.js'
import { createWatchStore } from './lib/watch/store.js'
import { createWorktreePreparer } from './lib/watch/worktree.js'
import { isDefaultWorkspacePath } from './lib/watch/settings.js'

export const name = 'task-dashboard'
export const inject = ['webServer', 'sessions', 'llm', 'connection']

function loggerOf(ctx) {
  const logger = ctx.logger
  return {
    warn: (message) => {
      try {
        logger?.warn?.(message)
      } catch {
        // Logging must never break event delivery.
      }
    },
  }
}

function safeGet(ctx, key) {
  try {
    return ctx.get(key)
  } catch {
    return undefined
  }
}

export function apply(ctx) {
  const logger = loggerOf(ctx)
  const isArchivedSession = (sessionId) => {
    try {
      return ctx.get('workspaceRegistry')?.archivedSessionIds?.includes(sessionId) === true
    } catch {
      return false
    }
  }
  const defaultProjectRoot = () => {
    const workspaces = safeGet(ctx, 'workspaceRegistry')?.list?.() ?? []
    const found = workspaces.find((workspace) => isDefaultWorkspacePath(workspace.path))
    return typeof found?.path === 'string' ? found.path : ''
  }
  const store = createTaskStore({ isArchived: isArchivedSession })
  const persistence = createSummaryPersistence({ logger })
  const summarize = createSummaryService({ ctx, logger })
  const scheduler = createSummaryScheduler({
    summarize,
    getSnapshot: (sessionId) => store.getSnapshot(sessionId),
    getFacts: (sessionId) => store.getFacts(sessionId),
    onStatus: (sessionId, status) => store.setSummaryStatus(sessionId, status),
    onSummary: (sessionId, summary) => {
      const previous = store.getSummary(sessionId).current
      store.setSummary(sessionId, summary)
      void persistence.record(sessionId, summary, previous).catch(() => {})
    },
    onError: (sessionId, code) => logger.warn(`task-dashboard: summary error for ${sessionId} (${code})`),
  })
  const watchStore = createWatchStore({ logger })
  const watch = createWatchService({
    store: watchStore,
    gh: createGhRunner(),
    probeLocal: createLocalProbe().probe,
    getDefaultProjectRoot: defaultProjectRoot,
    prepareRepo: createWorktreePreparer().prepare,
    claimer: createClaimer({
      getSessionController: () => safeGet(ctx, 'sessionController'),
      getAgents: () => safeGet(ctx, 'agents'),
      getAgentOptions: () => {
        const defaults = safeGet(ctx, 'agentDefaultModel')
        const selection = defaults?.currentSelection?.()
        if (selection === null || selection === undefined) return undefined
        return {
          get provider() { return selection.provider },
          get model() { return selection.model },
          get reasoningEffort() { return selection.reasoningEffort },
        }
      },
      logger,
    }),
    getTask: (sessionId) => store.getSnapshot(sessionId),
    logger,
  })
  const routes = createRoutes({
    store,
    scheduler,
    watch,
    version: VERSION,
    logger,
    getConnection: () => safeGet(ctx, 'connection'),
  })
  const restoreController = new AbortController()
  let disposed = false

  function ingest(session) {
    try {
      store.ingestSession(session)
    } catch (error) {
      logger.warn(`task-dashboard: session ingest failed (${error?.code ?? 'unknown'})`)
    }
  }

  // Runs before the stores read anything: the rename moved the data directory,
  // so an upgraded install must find its summaries and watch settings again.
  void migrateLegacyDataDir(process.env, logger)

  ctx.effect(() => {
    const disposers = []
    try {
      disposers.push(ctx.webServer.register({ kind: 'exact', path: ROUTES.state, handler: routes.state }))
      disposers.push(ctx.webServer.register({ kind: 'exact', path: ROUTES.events, handler: routes.events }))
      disposers.push(ctx.webServer.register({ kind: 'exact', path: ROUTES.summary, handler: routes.summary }))
      disposers.push(ctx.webServer.register({ kind: 'exact', path: ROUTES.watch, handler: routes.watch }))
      disposers.push(ctx.webServer.register({ kind: 'exact', path: ROUTES.watchRefresh, handler: routes.watchRefresh }))
      disposers.push(ctx.webServer.register({ kind: 'exact', path: ROUTES.watchRepos, handler: routes.watchRepos }))
      disposers.push(ctx.webServer.register({ kind: 'exact', path: ROUTES.watchStart, handler: routes.watchStart }))
      disposers.push(ctx.webServer.register({ kind: 'exact', path: ROUTES.watchVerify, handler: routes.watchVerify }))
      disposers.push(ctx.webServer.register({
        kind: 'exact', path: ROUTES.watchSettings,
        handler: (req, res) => (req.method === 'GET' ? routes.watchSettingsGet(req, res) : routes.watchSettings(req, res)),
      }))
    } catch (error) {
      for (const dispose of disposers) dispose()
      routes.dispose()
      throw error
    }
    const offCreated = ctx.on('session/created', (session) => {
      ingest(session)
    })
    const offEvent = ctx.on('session/event', (session, event) => {
      try {
        const classification = store.handleEvent(session, event)
        if (classification !== null && classification !== undefined) {
          scheduler.note(String(session.id), classification)
        }
      } catch (error) {
        logger.warn(`task-dashboard: event handling failed (${error?.code ?? 'unknown'})`)
      }
    })
    const offArchived = safeOn(ctx, 'workspace/session-archived', ({ sessionId }) => {
      store.setArchived(String(sessionId), true)
    }, logger)
    const offUnarchiving = safeOn(ctx, 'workspace/session-unarchiving', ({ sessionId }) => {
      store.setArchived(String(sessionId), false)
    }, logger)
    const offDisposed = ctx.on('session/disposed', (session) => {
      const sessionId = String(session.id)
      try {
        store.handleDisposed(session)
      } catch (error) {
        logger.warn(`task-dashboard: disposal handling failed (${error?.code ?? 'unknown'})`)
      }
      if (store.needsFinalSummary(sessionId)) {
        scheduler.request(sessionId, { manual: true })
      } else {
        const status = scheduler.statusOf(sessionId)
        if (status !== 'generating' && status !== 'queued') scheduler.cancel(sessionId)
      }
    })

    for (const session of safeList(ctx)) ingest(session)

    void (async () => {
      try {
        const records = await persistence.init()
        if (disposed) return
        store.seedSummaries(records)
        await restorePersistedSessions({
          ctx,
          store,
          logger,
          signal: restoreController.signal,
        })
      } catch (error) {
        logger.warn(`task-dashboard: restore failed (${error?.code ?? 'unknown'})`)
      }
      if (disposed) return
      try {
        await watch.init()
      } catch (error) {
        logger.warn(`task-dashboard: watch init failed (${error?.code ?? 'unknown'})`)
      }
    })()

    return () => {
      disposed = true
      restoreController.abort()
      scheduler.dispose()
      watch.dispose()
      for (const dispose of disposers) {
        try {
          dispose()
        } catch {
          // A carrier may have already removed its route.
        }
      }
      routes.dispose()
      store.clear()
      offCreated?.()
      offEvent?.()
      offDisposed?.()
      offArchived?.()
      offUnarchiving?.()
      void persistence.dispose().catch(() => {})
    }
  }, 'task-dashboard: lifecycle')
}

function safeOn(ctx, event, listener, logger) {
  try {
    return ctx.on(event, listener)
  } catch (error) {
    logger.warn(`task-dashboard: ${event} listener unavailable (${error?.code ?? 'unknown'})`)
    return undefined
  }
}

function safeList(ctx) {
  try {
    return ctx.sessions.list()
  } catch (error) {
    return []
  }
}
