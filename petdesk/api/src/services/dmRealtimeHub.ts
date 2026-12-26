import type { Response } from 'express'

export type DmSseEventName =
  | 'ready'
  | 'message:new'
  | 'message:read'
  | 'typing'
  | 'request:updated'

interface SseClient {
  res: Response
  conversationId: string | null
  heartbeat: ReturnType<typeof setInterval>
}

const HEARTBEAT_INTERVAL_MS = 20_000

class DmRealtimeHub {
  private readonly clientsByUser = new Map<string, Set<SseClient>>()

  subscribe(userId: string, res: Response, conversationId: string | null = null): () => void {
    res.status(200)
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8')
    res.setHeader('Cache-Control', 'no-cache, no-transform')
    res.setHeader('Connection', 'keep-alive')
    res.setHeader('X-Accel-Buffering', 'no')
    res.flushHeaders?.()

    const writeSafe = (chunk: string) => {
      if (res.writableEnded || res.destroyed) return false
      try {
        res.write(chunk)
        return true
      } catch {
        return false
      }
    }

    const heartbeat = setInterval(() => {
      if (!writeSafe(': ping\n\n')) {
        cleanup()
      }
    }, HEARTBEAT_INTERVAL_MS)
    heartbeat.unref?.()

    const client: SseClient = { res, conversationId, heartbeat }
    let bucket = this.clientsByUser.get(userId)
    if (!bucket) {
      bucket = new Set<SseClient>()
      this.clientsByUser.set(userId, bucket)
    }
    bucket.add(client)

    writeSafe(`event: ready\ndata: ${JSON.stringify({ ok: true, ts: new Date().toISOString() })}\n\n`)

    let cleaned = false
    const cleanup = () => {
      if (cleaned) return
      cleaned = true
      clearInterval(heartbeat)
      const current = this.clientsByUser.get(userId)
      if (current) {
        current.delete(client)
        if (current.size === 0) {
          this.clientsByUser.delete(userId)
        }
      }
    }

    return cleanup
  }

  emitToUser(userId: string, event: DmSseEventName, payload: unknown): number {
    const bucket = this.clientsByUser.get(userId)
    if (!bucket || bucket.size === 0) return 0

    const frame = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`
    let delivered = 0
    for (const client of Array.from(bucket)) {
      if (client.res.writableEnded || client.res.destroyed) {
        clearInterval(client.heartbeat)
        bucket.delete(client)
        continue
      }
      try {
        client.res.write(frame)
        delivered += 1
      } catch {
        clearInterval(client.heartbeat)
        bucket.delete(client)
      }
    }
    if (bucket.size === 0) {
      this.clientsByUser.delete(userId)
    }
    return delivered
  }

  isViewingConversation(userId: string, conversationId: string): boolean {
    const bucket = this.clientsByUser.get(userId)
    if (!bucket) return false
    for (const client of bucket) {
      if (!client.res.writableEnded && !client.res.destroyed && client.conversationId === conversationId) {
        return true
      }
    }
    return false
  }
}

export const dmRealtimeHub = new DmRealtimeHub()
