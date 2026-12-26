import { useEffect, useRef } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  api,
  API_BASE,
  getAuthHeaders,
  type DmMessageItem,
  type DmParticipantStatus,
} from '../lib/api'
import { useAuth } from '../contexts/AuthContext'

export interface DmStreamMessageEvent {
  conversationId: string
  message: DmMessageItem
  peerStatus: DmParticipantStatus
}

export interface DmStreamReadEvent {
  conversationId: string
  readerId: string
  readAt: string
}

export interface DmStreamTypingEvent {
  conversationId: string
  userId: string
  isTyping: boolean
}

export interface DmStreamRequestEvent {
  conversationId: string
  action: 'ACCEPTED' | 'DECLINED' | 'BLOCKED'
}

export interface UseDmStreamOptions {
  enabled: boolean
  conversationId?: string | null
  onMessageNew?: (event: DmStreamMessageEvent) => void
  onMessageRead?: (event: DmStreamReadEvent) => void
  onTyping?: (event: DmStreamTypingEvent) => void
  onRequestUpdated?: (event: DmStreamRequestEvent) => void
}

/**
 * Authenticated Server-Sent Events (SSE) subscription using fetch() + ReadableStream
 * so Firebase Bearer tokens / dev auth headers stay in HTTP headers (never in URL query strings).
 */
export function useDmStream({
  enabled,
  conversationId,
  onMessageNew,
  onMessageRead,
  onTyping,
  onRequestUpdated,
}: UseDmStreamOptions) {
  const callbacksRef = useRef({
    onMessageNew,
    onMessageRead,
    onTyping,
    onRequestUpdated,
  })
  callbacksRef.current = {
    onMessageNew,
    onMessageRead,
    onTyping,
    onRequestUpdated,
  }

  // External streaming network subscription (AGENTS.md Section 4.6)
  useEffect(() => {
    if (!enabled) return

    let disposed = false
    let activeController: AbortController | null = null
    let reconnectTimer: number | null = null
    let retryDelayMs = 1500

    const dispatchFrame = (rawFrame: string) => {
      if (!rawFrame.trim()) return
      let eventName = 'message'
      const dataLines: string[] = []
      for (const line of rawFrame.split('\n')) {
        if (line.startsWith(':')) continue
        if (line.startsWith('event:')) {
          eventName = line.slice(6).trim()
        } else if (line.startsWith('data:')) {
          dataLines.push(line.slice(5).trim())
        }
      }
      if (dataLines.length === 0) return
      let parsed: unknown
      try {
        parsed = JSON.parse(dataLines.join('\n'))
      } catch {
        return
      }
      const cbs = callbacksRef.current
      if (eventName === 'message:new') {
        cbs.onMessageNew?.(parsed as DmStreamMessageEvent)
      } else if (eventName === 'message:read') {
        cbs.onMessageRead?.(parsed as DmStreamReadEvent)
      } else if (eventName === 'typing') {
        cbs.onTyping?.(parsed as DmStreamTypingEvent)
      } else if (eventName === 'request:updated') {
        cbs.onRequestUpdated?.(parsed as DmStreamRequestEvent)
      }
    }

    const connect = async () => {
      if (disposed) return
      const controller = new AbortController()
      activeController = controller

      try {
        const authHeaders = await getAuthHeaders()
        if (disposed) return

        const qs = conversationId
          ? `?conversationId=${encodeURIComponent(conversationId)}`
          : ''
        const res = await fetch(`${API_BASE}/api/messages/stream${qs}`, {
          method: 'GET',
          headers: {
            ...authHeaders,
            Accept: 'text/event-stream',
          },
          cache: 'no-store',
          signal: controller.signal,
        })

        if (!res.ok || !res.body) {
          throw new Error(`SSE HTTP ${res.status}`)
        }

        retryDelayMs = 1500
        const reader = res.body.getReader()
        const decoder = new TextDecoder()
        let buffer = ''

        while (!disposed) {
          const { value, done } = await reader.read()
          if (done) break
          buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n')
          let splitIndex = buffer.indexOf('\n\n')
          while (splitIndex !== -1) {
            const frame = buffer.slice(0, splitIndex)
            buffer = buffer.slice(splitIndex + 2)
            dispatchFrame(frame)
            splitIndex = buffer.indexOf('\n\n')
          }
        }
      } catch {
        // Reconnect cleanly on transient network drops
      } finally {
        if (!disposed) {
          reconnectTimer = window.setTimeout(() => {
            void connect()
          }, retryDelayMs)
          retryDelayMs = Math.min(retryDelayMs * 2, 15_000)
        }
      }
    }

    void connect()

    return () => {
      disposed = true
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer)
      }
      activeController?.abort()
    }
  }, [enabled, conversationId])
}

export function useDmUnreadCount() {
  const { isAuthenticated } = useAuth()
  const query = useQuery({
    queryKey: ['dm', 'unread-count'],
    queryFn: () => api.getDmUnreadCount(),
    enabled: isAuthenticated,
    staleTime: 15_000,
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  })

  return {
    unreadCount: query.data?.unreadCount ?? 0,
    requestCount: query.data?.requestCount ?? 0,
    totalBadgeCount: query.data?.totalBadgeCount ?? 0,
  }
}
