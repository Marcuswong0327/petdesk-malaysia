import { getMessaging, getToken, isSupported, onMessage, type MessagePayload } from 'firebase/messaging'
import { getFirebaseAppInstance, isFirebaseConfigured } from './firebase'
import {
  mapEnvironmentToPlatformTag,
  probeCurrentBrowserEnvironment,
  type PushEnvironment,
} from './pushPlatform'

const STORED_FCM_TOKEN_KEY = 'petdesk_fcm_token_v1'
const FIREBASE_VAPID_KEY = (import.meta.env.VITE_FIREBASE_VAPID_KEY as string | undefined)?.trim() || ''

export interface ForegroundPushMessage {
  title: string
  body: string
  url: string
  type: string
}

export interface EnableWebPushResult {
  ok: boolean
  status:
    | 'enabled'
    | 'permission-denied'
    | 'ios-install-required'
    | 'unsupported'
    | 'vapid-missing'
    | 'error'
  token?: string
  platform?: 'web-ios' | 'web-android' | 'web-desktop' | 'web'
  message: string
}

export function isWebPushConfigReady(): boolean {
  return Boolean(isFirebaseConfigured && FIREBASE_VAPID_KEY)
}

export function getBrowserNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported'
  }
  return Notification.permission
}

export function readStoredPushToken(): string | null {
  try {
    return localStorage.getItem(STORED_FCM_TOKEN_KEY)
  } catch {
    return null
  }
}

export function clearStoredPushToken(): void {
  try {
    localStorage.removeItem(STORED_FCM_TOKEN_KEY)
  } catch {
    // Ignore storage errors
  }
}

export function syncAppBadge(unreadCount: number): void {
  if (typeof navigator === 'undefined') return
  const nav = navigator as Navigator & {
    setAppBadge?: (count?: number) => Promise<void>
    clearAppBadge?: () => Promise<void>
  }
  if (unreadCount > 0 && typeof nav.setAppBadge === 'function') {
    void nav.setAppBadge(unreadCount).catch(() => {})
  } else if (unreadCount <= 0 && typeof nav.clearAppBadge === 'function') {
    void nav.clearAppBadge().catch(() => {})
  }
}

export async function registerPetDeskServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null
  }
  const existing = await navigator.serviceWorker.getRegistration('/petdesk-sw.js')
  if (existing) return existing
  return navigator.serviceWorker.register('/petdesk-sw.js', { scope: '/' })
}

export async function enableWebPushNotifications(): Promise<EnableWebPushResult> {
  const env: PushEnvironment = probeCurrentBrowserEnvironment()

  if (env === 'ios-safari-browser') {
    return {
      ok: false,
      status: 'ios-install-required',
      message: 'First tap Share → Add to Home Screen on iPhone, then open PetDesk from your Home Screen.',
    }
  }

  if (env === 'unsupported') {
    return {
      ok: false,
      status: 'unsupported',
      message: 'This browser does not support phone push notifications. You will still receive all in-app alerts.',
    }
  }

  const permission = await Notification.requestPermission()
  if (permission !== 'granted') {
    return {
      ok: false,
      status: 'permission-denied',
      message:
        permission === 'denied'
          ? 'Notifications are blocked in your browser settings. Enable them for PetDesk in site settings to receive phone alerts.'
          : 'Notification prompt was dismissed. You can turn alerts on anytime from your Profile.',
    }
  }

  const swReg = await registerPetDeskServiceWorker()
  if (!swReg) {
    return {
      ok: false,
      status: 'unsupported',
      message: 'Could not register the PetDesk notification worker in this browser.',
    }
  }

  if (!isWebPushConfigReady()) {
    return {
      ok: false,
      status: 'vapid-missing',
      message:
        'Browser permission granted! Add VITE_FIREBASE_VAPID_KEY from Firebase Console → Cloud Messaging to finish activating lock-screen push tokens.',
    }
  }

  try {
    const supported = await isSupported()
    const app = getFirebaseAppInstance()
    if (!supported || !app) {
      return {
        ok: false,
        status: 'unsupported',
        message: 'Firebase Cloud Messaging is not supported in this browser context.',
      }
    }

    const messaging = getMessaging(app)
    const token = await getToken(messaging, {
      vapidKey: FIREBASE_VAPID_KEY,
      serviceWorkerRegistration: swReg,
    })

    if (!token) {
      return {
        ok: false,
        status: 'error',
        message: 'Could not obtain a push token. Please try again.',
      }
    }

    try {
      localStorage.setItem(STORED_FCM_TOKEN_KEY, token)
    } catch {
      // Ignore storage errors
    }

    return {
      ok: true,
      status: 'enabled',
      token,
      platform: mapEnvironmentToPlatformTag(env),
      message: 'Phone alerts are active! You will now get lock-screen notifications from PetDesk.',
    }
  } catch (err) {
    return {
      ok: false,
      status: 'error',
      message: err instanceof Error ? err.message : 'Failed to activate phone push alerts.',
    }
  }
}

export async function syncExistingPushToken(): Promise<{
  token: string
  platform: 'web-ios' | 'web-android' | 'web-desktop' | 'web'
} | null> {
  if (getBrowserNotificationPermission() !== 'granted' || !isWebPushConfigReady()) {
    return null
  }
  const env = probeCurrentBrowserEnvironment()
  if (env === 'ios-safari-browser' || env === 'unsupported') {
    return null
  }
  try {
    const swReg = await registerPetDeskServiceWorker()
    if (!swReg) return null
    const supported = await isSupported()
    const app = getFirebaseAppInstance()
    if (!supported || !app) return null
    const messaging = getMessaging(app)
    const token = await getToken(messaging, {
      vapidKey: FIREBASE_VAPID_KEY,
      serviceWorkerRegistration: swReg,
    })
    if (!token) return null
    try {
      localStorage.setItem(STORED_FCM_TOKEN_KEY, token)
    } catch {
      // Ignore storage errors
    }
    return { token, platform: mapEnvironmentToPlatformTag(env) }
  } catch {
    return null
  }
}

export async function subscribeForegroundPush(
  onReceive: (msg: ForegroundPushMessage) => void,
): Promise<() => void> {
  if (!isWebPushConfigReady()) return () => {}
  try {
    const supported = await isSupported()
    const app = getFirebaseAppInstance()
    if (!supported || !app) return () => {}
    const messaging = getMessaging(app)
    return onMessage(messaging, (payload: MessagePayload) => {
      const title = payload.notification?.title || payload.data?.title || 'PetDesk'
      const body = payload.notification?.body || payload.data?.body || ''
      const url = payload.data?.url || payload.fcmOptions?.link || '/feed'
      const type = payload.data?.type || 'NEWS'
      onReceive({ title, body, url, type })
    })
  } catch {
    return () => {}
  }
}
