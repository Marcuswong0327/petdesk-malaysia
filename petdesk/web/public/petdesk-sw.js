/* PetDesk Standalone PWA Push Service Worker (FCM Web Push compatible) */

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting())
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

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
      url: data.url || fcmLink || '/feed',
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
      await self.registration.showNotification(payload.title, options)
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
  const rawUrl = (event.notification.data && event.notification.data.url) || '/feed'
  const isExternal = /^https:\/\//i.test(rawUrl)
  const targetHref = isExternal ? rawUrl : new URL(rawUrl, self.location.origin).href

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

      for (const client of clientList) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          if ('navigate' in client) {
            try {
              await client.navigate(targetHref)
            } catch {
              // Fallback to focus only
            }
          }
          await client.focus()
          return
        }
      }

      await self.clients.openWindow(targetHref)
    })(),
  )
})
