import { describe, expect, it } from 'vitest'
import {
  isEmbeddedInAppBrowser,
  isSameOriginAuthDomain,
  resolveFirebaseAuthProxyTarget,
  shouldFallbackToRedirectOnPopupError,
  shouldPreferRedirectAuth,
} from './authFlow'

const ANDROID_CHROME_UA =
  'Mozilla/5.0 (Linux; Android 14; CPH2581) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
const IOS_SAFARI_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
const DESKTOP_CHROME_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

describe('authFlow', () => {
  it('checks same-origin authDomain case-insensitively', () => {
    expect(isSameOriginAuthDomain('petdesk.my', 'petdesk.my')).toBe(true)
    expect(isSameOriginAuthDomain('petdesk.my', 'PETDESK.MY')).toBe(true)
    expect(isSameOriginAuthDomain('petdesk.my', 'petdesk-86cc2.firebaseapp.com')).toBe(false)
    expect(isSameOriginAuthDomain('localhost', 'petdesk-86cc2.firebaseapp.com')).toBe(false)
    expect(isSameOriginAuthDomain('petdesk.my', undefined)).toBe(false)
  })

  it('prefers redirect auth on mobile and standalone PWAs when same-origin authDomain is active', () => {
    expect(
      shouldPreferRedirectAuth({
        userAgent: ANDROID_CHROME_UA,
        isStandalone: true,
        hostname: 'petdesk.my',
        authDomain: 'petdesk.my',
      }),
    ).toBe(true)

    expect(
      shouldPreferRedirectAuth({
        userAgent: ANDROID_CHROME_UA,
        isStandalone: false,
        hostname: 'petdesk.my',
        authDomain: 'petdesk.my',
      }),
    ).toBe(true)

    expect(
      shouldPreferRedirectAuth({
        userAgent: IOS_SAFARI_UA,
        isStandalone: true,
        hostname: 'petdesk.my',
        authDomain: 'petdesk.my',
      }),
    ).toBe(true)

    // Keep fast popup UX on desktop browsers
    expect(
      shouldPreferRedirectAuth({
        userAgent: DESKTOP_CHROME_UA,
        isStandalone: false,
        hostname: 'petdesk.my',
        authDomain: 'petdesk.my',
      }),
    ).toBe(false)

    // Avoid auto-redirect before same-origin authDomain is configured (3rd-party cookie partitioning)
    expect(
      shouldPreferRedirectAuth({
        userAgent: ANDROID_CHROME_UA,
        isStandalone: true,
        hostname: 'petdesk.my',
        authDomain: 'petdesk-86cc2.firebaseapp.com',
      }),
    ).toBe(false)
  })

  it('falls back to redirect when popup is blocked or severed on Android/standalone PWA', () => {
    expect(
      shouldFallbackToRedirectOnPopupError({
        code: 'auth/popup-blocked',
        isStandalone: false,
        isMobile: false,
        elapsedMs: 100,
      }),
    ).toBe(true)

    expect(
      shouldFallbackToRedirectOnPopupError({
        code: 'auth/popup-closed-by-user',
        isStandalone: true,
        isMobile: true,
        elapsedMs: 6000,
      }),
    ).toBe(true)

    expect(
      shouldFallbackToRedirectOnPopupError({
        code: 'auth/popup-closed-by-user',
        isStandalone: false,
        isMobile: true,
        elapsedMs: 800,
      }),
    ).toBe(true)

    // Intentional user cancel on desktop should not trigger an unexpected redirect
    expect(
      shouldFallbackToRedirectOnPopupError({
        code: 'auth/popup-closed-by-user',
        isStandalone: false,
        isMobile: false,
        elapsedMs: 4000,
      }),
    ).toBe(false)

    expect(
      shouldFallbackToRedirectOnPopupError({
        code: 'auth/network-request-failed',
        isStandalone: true,
        isMobile: true,
        elapsedMs: 500,
      }),
    ).toBe(false)
  })

  it('detects embedded in-app WebViews while ignoring normal browsers', () => {
    expect(
      isEmbeddedInAppBrowser(
        'Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP1A; wv) AppleWebKit/537.36 Chrome/130.0.0.0 Mobile Safari/537.36',
      ),
    ).toBe(true)
    expect(isEmbeddedInAppBrowser('Mozilla/5.0 (iPhone) Instagram 350.0.0.0')).toBe(true)
    expect(isEmbeddedInAppBrowser('Mozilla/5.0 (Linux; Android 14) FBAN/FB4A;FBAV/480.0')).toBe(true)
    expect(isEmbeddedInAppBrowser('Mozilla/5.0 (Linux; Android 14) MicroMessenger/8.0')).toBe(true)
    expect(isEmbeddedInAppBrowser('Mozilla/5.0 (iPhone) Line/14.0')).toBe(true)
    expect(isEmbeddedInAppBrowser('Mozilla/5.0 (Linux; Android 14) BytedanceWebview')).toBe(true)

    expect(isEmbeddedInAppBrowser(ANDROID_CHROME_UA)).toBe(false)
    expect(isEmbeddedInAppBrowser(IOS_SAFARI_UA)).toBe(false)
    expect(isEmbeddedInAppBrowser(DESKTOP_CHROME_UA)).toBe(false)
  })

  it('resolves the Firebase Hosting proxy target from projectId or firebaseapp authDomain', () => {
    expect(resolveFirebaseAuthProxyTarget('petdesk-86cc2', 'petdesk.my')).toBe(
      'https://petdesk-86cc2.firebaseapp.com',
    )
    expect(resolveFirebaseAuthProxyTarget(undefined, 'petdesk-86cc2.firebaseapp.com')).toBe(
      'https://petdesk-86cc2.firebaseapp.com',
    )
    expect(resolveFirebaseAuthProxyTarget(undefined, 'petdesk.my')).toBeNull()
  })
})
