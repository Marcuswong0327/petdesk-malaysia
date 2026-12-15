/* PetDesk Standalone PWA Push Service Worker (FCM Web Push compatible) */

const PENDING_NAV_TTL_MS = 10_000
let pendingNavigation = null

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting())
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

self.addEventListener('message', (event) => {
  const data = event.data
  if (!data || typeof data !== 'object') return

  if (data.type === 'PETDESK_NAV_ACK') {
    if (pendingNavigation && (!data.navId || pendingNavigation.id === data.navId)) {
      pendingNavigation = null
    }
    return
  }

  if (data.type === 'PETDESK_SW_READY') {
    if (
      pendingNavigation &&
      Date.now() - pendingNavigation.createdAt <= PENDING_NAV_TTL_MS &&
      event.source &&
      typeof event.source.postMessage === 'function'
    ) {
      try {
        event.source.postMessage({
          type: 'PETDESK_NAVIGATE',
          url: pendingNavigation.url,
          navId: pendingNavigation.id,
        })
      } catch {
        // Ignore postMessage failures on closing windows
      }
    } else if (pendingNavigation && Date.now() - pendingNavigation.createdAt > PENDING_NAV_TTL_MS) {
      pendingNavigation = null
    }
  }
})

function sanitizeInternalUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return '/feed'
  const trimmed = rawUrl.trim()
  if (!trimmed) return '/feed'
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed
  }
  try {
    const parsed = new URL(trimmed)
    if (parsed.origin === self.location.origin) {
      return `${parsed.pathname}${parsed.search}${parsed.hash}` || '/feed'
    }
    if (parsed.protocol === 'https:') {
      return parsed.href
    }
  } catch {
    // Fall back to /feed
  }
  return '/feed'
}

function parsePushPayload(event) {
  if (!event.data) {
    return {
      title: 'PetDesk',
      body: 'You have a new update on PetDesk.',
      url: '/feed',
      type: 'NEWS',
    }
  }

  try {
    const raw = event.data.json()
    const notif = raw.notification || {}
    const data = raw.data || {}
    const fcmLink = raw.fcmOptions && raw.fcmOptions.link
    return {
      title: notif.title || data.title || 'PetDesk',
      body: notif.body || data.body || 'Tap to open PetDesk.',
      url: sanitizeInternalUrl(data.url || fcmLink || '/feed'),
      type: data.type || 'NEWS',
      notificationId: data.notificationId || undefined,
      image: notif.image || data.imageUrl || undefined,
      unreadCount: data.unreadCount ? Number(data.unreadCount) : undefined,
    }
  } catch {
    const text = event.data.text()
    return {
      title: 'PetDesk',
      body: text || 'You have a new update on PetDesk.',
      url: '/feed',
      type: 'NEWS',
    }
  }
}

self.addEventListener('push', (event) => {
  const payload = parsePushPayload(event)

  const options = {
    body: payload.body,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    tag: payload.notificationId || `petdesk-${String(payload.type).toLowerCase()}`,
    renotify: true,
    data: {
      url: payload.url,
      notificationId: payload.notificationId,
      type: payload.type,
    },
  }

  if (payload.image) {
    options.image = payload.image
  }

  event.waitUntil(
    (async () => {
      const clientList = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      })

      const sameOriginClients = clientList.filter((client) =>
        client.url.startsWith(self.location.origin),
      )
      const focusedClients = sameOriginClients.filter(
        (client) => client.visibilityState === 'visible' && client.focused,
      )

      // Forward push payload to active in-app windows so foreground toast & badge update immediately
      for (const client of sameOriginClients) {
        if (client.visibilityState === 'visible') {
          try {
            client.postMessage({
              type: 'PETDESK_PUSH_RECEIVED',
              payload: {
                title: payload.title,
                body: payload.body,
                url: payload.url,
                type: payload.type,
                notificationId: payload.notificationId,
              },
            })
          } catch {
            // Ignore postMessage failures on closing windows
          }
        }
      }

      // Show OS/lock-screen notification when no PetDesk window is actively focused
      if (focusedClients.length === 0) {
        await self.registration.showNotification(payload.title, options)
      }

      if (
        typeof self.navigator !== 'undefined' &&
        typeof self.navigator.setAppBadge === 'function' &&
        typeof payload.unreadCount === 'number' &&
        Number.isFinite(payload.unreadCount)
      ) {
        try {
          await self.navigator.setAppBadge(payload.unreadCount)
        } catch {
          // Ignore unsupported badge API errors
        }
      }
    })(),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const safeUrl = sanitizeInternalUrl(event.notification.data && event.notification.data.url)
  const isExternal = /^https:\/\//i.test(safeUrl)
  const targetHref = isExternal ? safeUrl : new URL(safeUrl, self.location.origin).href

  event.waitUntil(
    (async () => {
      if (isExternal) {
        await self.clients.openWindow(targetHref)
        return
      }

      const clientList = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      })

      const sameOriginClients = clientList.filter(
        (client) => client.url.startsWith(self.location.origin) && 'focus' in client,
      )

      if (sameOriginClients.length > 0) {
        // Prefer an already visible/focused window; focus FIRST before messaging to avoid
        // iOS/Android standalone PWA WebView black-screen freezes caused by client.navigate()
        const targetClient =
          sameOriginClients.find((c) => c.focused) ||
          sameOriginClients.find((c) => c.visibilityState === 'visible') ||
          sameOriginClients[0]

        const navId = `nav-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
        pendingNavigation = {
          id: navId,
          url: safeUrl,
          createdAt: Date.now(),
        }

        try {
          await targetClient.focus()
        } catch {
          // Ignore focus errors if OS already foregrounded the window
        }

        try {
          targetClient.postMessage({
            type: 'PETDESK_NAVIGATE',
            url: safeUrl,
            navId,
          })
          return
        } catch {
          // Fallback to client.navigate only if postMessage fails and URL actually differs
          if ('navigate' in targetClient && targetClient.url !== targetHref) {
            try {
              pendingNavigation = null
              await targetClient.navigate(targetHref)
            } catch {
              // Keep focused window alive
            }
          }
          return
        }
      }

      await self.clients.openWindow(targetHref)
    })(),
  )
})
