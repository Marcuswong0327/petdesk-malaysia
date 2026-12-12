import { isAndroidUserAgent, isIOSUserAgent } from './pushPlatform'

const EMBEDDED_WEBVIEW_REGEX =
  /; wv\)|\bFBAN\b|\bFBAV\b|\bInstagram\b|\bMicroMessenger\b|\bLine\/|\bBytedanceWebview\b|\bmusical_ly\b|\bTikTok\b|\bSnapchat\b|\bTwitter\b/i

export interface RedirectAuthInput {
  userAgent: string
  maxTouchPoints?: number
  isStandalone: boolean
  hostname: string
  authDomain: string | undefined
}

export interface PopupFallbackInput {
  code: string | undefined
  isStandalone: boolean
  isMobile: boolean
  elapsedMs: number
}

export function isSameOriginAuthDomain(
  hostname: string | undefined,
  authDomain: string | undefined,
): boolean {
  const cleanHost = hostname?.trim().toLowerCase()
  const cleanDomain = authDomain?.trim().toLowerCase()
  if (!cleanHost || !cleanDomain) return false
  return cleanHost === cleanDomain
}

export function isMobileAuthDevice(userAgent: string, maxTouchPoints = 0): boolean {
  return isAndroidUserAgent(userAgent) || isIOSUserAgent(userAgent, maxTouchPoints)
}

export function isEmbeddedInAppBrowser(userAgent: string): boolean {
  return EMBEDDED_WEBVIEW_REGEX.test(userAgent || '')
}

/**
 * Prefer Firebase signInWithRedirect on mobile browsers and standalone PWAs
 * once the same-origin /__/auth proxy (Option 1) is active, avoiding Android
 * Custom Tab / COOP popup breakage (auth/popup-closed-by-user) and third-party
 * storage partitioning.
 */
export function shouldPreferRedirectAuth(input: RedirectAuthInput): boolean {
  if (!isSameOriginAuthDomain(input.hostname, input.authDomain)) {
    return false
  }
  return input.isStandalone || isMobileAuthDevice(input.userAgent, input.maxTouchPoints ?? 0)
}

/**
 * Fall back from signInWithPopup to signInWithRedirect when the browser blocks
 * popups or when Android PWA / Custom Tab severs window.opener and triggers a
 * false auth/popup-closed-by-user error.
 */
export function shouldFallbackToRedirectOnPopupError(input: PopupFallbackInput): boolean {
  const { code, isStandalone, isMobile, elapsedMs } = input
  if (
    code === 'auth/popup-blocked' ||
    code === 'auth/operation-not-supported-in-this-environment'
  ) {
    return true
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    if (isStandalone) return true
    if (isMobile && elapsedMs < 2500) return true
  }
  return false
}

export function resolveFirebaseAuthProxyTarget(
  projectId: string | undefined,
  authDomain: string | undefined,
): string | null {
  const cleanProject = projectId?.trim()
  if (cleanProject) {
    return `https://${cleanProject}.firebaseapp.com`
  }
  const cleanDomain = authDomain?.trim().toLowerCase()
  if (cleanDomain && (cleanDomain.endsWith('.firebaseapp.com') || cleanDomain.endsWith('.web.app'))) {
    return `https://${cleanDomain}`
  }
  return null
}
