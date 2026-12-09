import { describe, expect, it } from 'vitest'
import {
  detectPushEnvironment,
  isAndroidUserAgent,
  isIOSUserAgent,
  mapEnvironmentToPlatformTag,
} from './pushPlatform'

describe('pushPlatform', () => {
  it('identifies iOS Safari browser vs installed iOS PWA', () => {
    const iphoneUa =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1'

    expect(isIOSUserAgent(iphoneUa)).toBe(true)
    expect(
      detectPushEnvironment({
        userAgent: iphoneUa,
        isStandalone: false,
        hasServiceWorker: true,
        hasNotificationApi: false,
        hasPushManager: false,
      }),
    ).toBe('ios-safari-browser')

    expect(
      detectPushEnvironment({
        userAgent: iphoneUa,
        isStandalone: true,
        hasServiceWorker: true,
        hasNotificationApi: true,
        hasPushManager: true,
      }),
    ).toBe('ios-pwa')
  })

  it('identifies Android Chrome browser vs installed Android PWA', () => {
    const androidUa =
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36'

    expect(isAndroidUserAgent(androidUa)).toBe(true)
    expect(
      detectPushEnvironment({
        userAgent: androidUa,
        isStandalone: false,
        hasServiceWorker: true,
        hasNotificationApi: true,
        hasPushManager: true,
      }),
    ).toBe('android-browser')

    expect(
      detectPushEnvironment({
        userAgent: androidUa,
        isStandalone: true,
        hasServiceWorker: true,
        hasNotificationApi: true,
        hasPushManager: true,
      }),
    ).toBe('android-pwa')
  })

  it('identifies desktop browsers and unsupported browsers', () => {
    const macChromeUa =
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'

    expect(
      detectPushEnvironment({
        userAgent: macChromeUa,
        isStandalone: false,
        hasServiceWorker: true,
        hasNotificationApi: true,
        hasPushManager: true,
      }),
    ).toBe('desktop')

    expect(
      detectPushEnvironment({
        userAgent: macChromeUa,
        isStandalone: false,
        hasServiceWorker: false,
        hasNotificationApi: false,
        hasPushManager: false,
      }),
    ).toBe('unsupported')

    expect(mapEnvironmentToPlatformTag('ios-pwa')).toBe('web-ios')
    expect(mapEnvironmentToPlatformTag('android-browser')).toBe('web-android')
    expect(mapEnvironmentToPlatformTag('desktop')).toBe('web-desktop')
  })
})
