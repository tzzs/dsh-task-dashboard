/** Server-sent events hub with heartbeats, a client cap, and synchronous teardown. */

import { LIMITS } from '../constants.js'

/** Serialize one event as a named SSE frame. */
export function formatSse(event) {
  return `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`
}

export function createSseHub({
  heartbeatMs = LIMITS.sseHeartbeatMs,
  maxClients = LIMITS.sseMaxClients,
  maxBufferedBytes = LIMITS.sseMaxBufferedBytes,
  logger = console,
  setInterval: startInterval = globalThis.setInterval,
  clearInterval: stopInterval = globalThis.clearInterval,
} = {}) {
  const clients = new Set()

  function close(client) {
    if (!clients.delete(client)) return
    if (client.heartbeat !== null) stopInterval(client.heartbeat)
    try {
      if (!client.res.writableEnded) client.res.end()
    } catch {
      // The peer may already be gone.
    }
  }

  function send(client, event) {
    if (client.res.writableEnded === true) {
      close(client)
      return false
    }
    if (Number(client.res.writableLength) > maxBufferedBytes) {
      close(client)
      return false
    }
    try {
      client.res.write(formatSse(event))
      return true
    } catch (error) {
      logger.warn?.(`task-dashboard: SSE write failed (${error?.code ?? 'unknown'})`)
      close(client)
      return false
    }
  }

  function connect(req, res, initialEvent) {
    if (clients.size >= maxClients) {
      res.writeHead(503, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
      res.end(JSON.stringify({ ok: false, error: { code: 'too-many-streams' } }))
      return null
    }
    res.writeHead(200, {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-store',
      connection: 'keep-alive',
      'x-accel-buffering': 'no',
    })
    res.flushHeaders?.()
    res.write(': connected\n\n')
    const client = { res, heartbeat: null }
    clients.add(client)
    client.heartbeat = startInterval(() => {
      if (res.writableEnded === true) {
        close(client)
        return
      }
      try {
        res.write(': ping\n\n')
      } catch {
        close(client)
      }
    }, heartbeatMs)
    client.heartbeat?.unref?.()
    const onClose = () => close(client)
    req.once('aborted', onClose)
    res.once('close', onClose)
    if (initialEvent !== undefined) send(client, initialEvent)
    return client
  }

  function broadcast(event) {
    for (const client of [...clients]) send(client, event)
  }

  function dispose() {
    for (const client of [...clients]) close(client)
  }

  return {
    connect,
    broadcast,
    dispose,
    size: () => clients.size,
  }
}
