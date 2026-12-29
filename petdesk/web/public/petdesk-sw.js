/* PetDesk Standalone PWA Push & App-Shell Cache Service Worker (FCM Web Push compatible) */

const STATIC_CACHE = 'petdesk-static-v1'
const SHELL_CACHE = 'petdesk-shell-v1'
const ACTIVE_CACHES = new Set([STATIC_CACHE, SHELL_CACHE])
const SHELL_CACHE_KEY = '/'

const PENDING_NAV_TTL_MS = 10_000
let pendingNavigation = null
let bypassShellCacheUntil = 0

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting())
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const keys = await caches.keys()
        await Promise.all(
          keys.filter((key) => !ACTIVE_CACHES.has(key)).map((key) => caches.delete(key)),
        )
      } catch {
        // Ignore cache cleanup errors in restricted storage modes
      }
      await self.clients.claim()
    })(),
  )
})

function isNetworkOnlyPath(pathname) {
  return (
    pathname.startsWith('/api/') ||
    pathname.startsWith('/__/') ||
    pathname.startsWith('/uploads/') ||
    pathname === '/version.json' ||
    pathname === '/petdesk-sw.js' ||
    pathname.startsWith('/manifest.webmanifest')
  )
}

function isImmutableStaticAsset(pathname) {
  return (
    pathname.startsWith('/assets/') ||
    pathname.startsWith('/icons/') ||
    pathname.startsWith('/rewards/') ||
    pathname === '/duitnow-plus-qr.png'
  )
}

function isReferralDocumentUrl(url) {
  return url.pathname.startsWith('/r/') || url.searchParams.has('ref')
}

async function handleCacheFirstStatic(request) {
  try {
    const cache = await caches.open(STATIC_CACHE)
    const cached = await cache.match(request)
    if (cached) return cached

    const response = await fetch(request)
    if (response && response.ok && response.type === 'basic') {
      void cache.put(request, response.clone()).catch(() => {})
    }
    return response
  } catch {
    return fetch(request)
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  let url
  try {
    url = new URL(request.url)
  } catch {
    return
  }

  if (url.origin !== self.location.origin) return
  if (isNetworkOnlyPath(url.pathname)) return

  if (isImmutableStaticAsset(url.pathname)) {
    event.respondWith(handleCacheFirstStatic(request))
    return
  }

  if (request.mode === 'navigate' && !isReferralDocumentUrl(url)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(SHELL_CACHE).catch(() => null)
        const shouldBypass = Date.now() < bypassShellCacheUntil
        const cached = !shouldBypass && cache ? await cache.match(SHELL_CACHE_KEY) : null

        const networkFetch = fetch(request)
          .then((response) => {
            if (cache && response && response.ok && response.type === 'basic') {
              void cache.put(SHELL_CACHE_KEY, response.clone()).catch(() => {})
            }
            return response
          })
          .catch(() => null)

        if (cached) {
          event.waitUntil(networkFetch)
          return cached
        }

        const fresh = await networkFetch
        if (fresh) return fresh
        if (cache) {
          const fallback = await cache.match(SHELL_CACHE_KEY)
          if (fallback) return fallback
        }
        return fetch(request)
      })(),
    )
  }
})

self.addEventListener('message', (event) => {
  const data = event.data
  if (!data || typeof data !== 'object') return

  if (data.type === 'PETDESK_CLEAR_SHELL_CACHE') {
    bypassShellCacheUntil = Date.now() + 10_000
    event.waitUntil(caches.delete(SHELL_CACHE).catch(() => {}))
    return
  }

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
