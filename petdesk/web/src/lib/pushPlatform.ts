export type PushEnvironment =
  | 'ios-safari-browser'
  | 'ios-pwa'
  | 'android-browser'
  | 'android-pwa'
  | 'desktop'
  | 'unsupported'

export type PushPlatformTag = 'web-ios' | 'web-android' | 'web-desktop' | 'web'

export interface PlatformProbeInput {
  userAgent: string
  maxTouchPoints?: number
  isStandalone: boolean
  hasServiceWorker: boolean
  hasNotificationApi: boolean
  hasPushManager: boolean
}

export function isIOSUserAgent(userAgent: string, maxTouchPoints = 0): boolean {
  const ua = userAgent || ''
  if (/iPhone|iPad|iPod/i.test(ua)) return true
  // iPadOS 13+ reports Macintosh with touch points
  if (/Macintosh/i.test(ua) && maxTouchPoints > 1) return true
  return false
}

export function isAndroidUserAgent(userAgent: string): boolean {
  return /Android/i.test(userAgent || '')
}

export function detectPushEnvironment(probe: PlatformProbeInput): PushEnvironment {
  const isIOS = isIOSUserAgent(probe.userAgent, probe.maxTouchPoints ?? 0)
  const isAndroid = isAndroidUserAgent(probe.userAgent)

  if (isIOS) {
    if (!probe.isStandalone) {
      // iOS Safari requires Add to Home Screen before Web Push becomes available
      return 'ios-safari-browser'
    }
    if (!probe.hasServiceWorker || !probe.hasNotificationApi || !probe.hasPushManager) {
      return 'unsupported'
    }
    return 'ios-pwa'
  }

  if (!probe.hasServiceWorker || !probe.hasNotificationApi || !probe.hasPushManager) {
    return 'unsupported'
  }

  if (isAndroid) {
    return probe.isStandalone ? 'android-pwa' : 'android-browser'
  }

  return 'desktop'
}

export function mapEnvironmentToPlatformTag(env: PushEnvironment): PushPlatformTag {
  switch (env) {
    case 'ios-pwa':
    case 'ios-safari-browser':
      return 'web-ios'
    case 'android-pwa':
    case 'android-browser':
      return 'web-android'
    case 'desktop':
      return 'web-desktop'
    default:
      return 'web'
  }
}

export function probeCurrentBrowserEnvironment(): PushEnvironment {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return 'unsupported'
  }
  const nav = navigator as Navigator & { standalone?: boolean }
  const isStandalone =
    Boolean(nav.standalone) ||
    Boolean(window.matchMedia?.('(display-mode: standalone)').matches)

  return detectPushEnvironment({
    userAgent: navigator.userAgent || '',
    maxTouchPoints: navigator.maxTouchPoints ?? 0,
    isStandalone,
    hasServiceWorker: 'serviceWorker' in navigator,
    hasNotificationApi: typeof Notification !== 'undefined',
    hasPushManager: 'PushManager' in window,
  })
}
