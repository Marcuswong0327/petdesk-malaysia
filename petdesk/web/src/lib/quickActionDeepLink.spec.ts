import { describe, expect, it } from 'vitest'
import {
  normalizeNotificationTargetUrl,
  parseQuickActionFromSearch,
  sanitizeInternalRedirectPath,
  stripQuickActionFromSearch,
} from './quickActionDeepLink'

describe('quickActionDeepLink', () => {
  it('parses quick-log and reminder deep-link query params accurately', () => {
    expect(parseQuickActionFromSearch('?action=quick-log')).toBe('quick-logs')
    expect(parseQuickActionFromSearch('?action=quick-logs')).toBe('quick-logs')
    expect(parseQuickActionFromSearch('?action=QUICK-LOG&ref=push')).toBe('quick-logs')
    expect(parseQuickActionFromSearch('?action=reminder')).toBe('reminder-category')
    expect(parseQuickActionFromSearch('?action=reminders')).toBe('reminder-category')
    expect(parseQuickActionFromSearch('?action=compose')).toBeNull()
    expect(parseQuickActionFromSearch('?tab=following')).toBeNull()
    expect(parseQuickActionFromSearch('')).toBeNull()
  })

  it('strips only the action query param while preserving other params', () => {
    expect(stripQuickActionFromSearch('?action=quick-log')).toBe('')
    expect(stripQuickActionFromSearch('?tab=following&action=reminder&ref=push')).toBe(
      '?tab=following&ref=push',
    )
    expect(stripQuickActionFromSearch('?tab=following')).toBe('?tab=following')
    expect(stripQuickActionFromSearch('')).toBe('')
  })

  it('normalizes relative, same-origin HTTPS, external HTTPS, and unsafe notification URLs', () => {
    expect(normalizeNotificationTargetUrl('/calendar?action=quick-log', 'https://petdesk.my')).toEqual({
      internalPath: '/calendar?action=quick-log',
      externalUrl: null,
    })

    // Same-origin full HTTPS URL (e.g. from FCM fcmOptions.link) stays in-app
    expect(
      normalizeNotificationTargetUrl(
        'https://petdesk.my/calendar?action=reminder#top',
        'https://petdesk.my',
      ),
    ).toEqual({
      internalPath: '/calendar?action=reminder#top',
      externalUrl: null,
    })

    // Third-party HTTPS URL remains external
    expect(
      normalizeNotificationTargetUrl('https://partner.example/deal?id=1', 'https://petdesk.my'),
    ).toEqual({
      internalPath: null,
      externalUrl: 'https://partner.example/deal?id=1',
    })

    // Unsafe or empty URLs fall back safely to /feed
    expect(normalizeNotificationTargetUrl('//evil.example/phish', 'https://petdesk.my')).toEqual({
      internalPath: '/feed',
      externalUrl: null,
    })
    expect(normalizeNotificationTargetUrl('javascript:alert(1)', 'https://petdesk.my')).toEqual({
      internalPath: '/feed',
      externalUrl: null,
    })
    expect(normalizeNotificationTargetUrl('', 'https://petdesk.my')).toEqual({
      internalPath: '/feed',
      externalUrl: null,
    })
  })

  it('sanitizes internal auth redirect paths and rejects login loops or external URLs', () => {
    expect(sanitizeInternalRedirectPath('/calendar?action=quick-log')).toBe(
      '/calendar?action=quick-log',
    )
    expect(sanitizeInternalRedirectPath('/rewards')).toBe('/rewards')
    expect(sanitizeInternalRedirectPath('/login')).toBeNull()
    expect(sanitizeInternalRedirectPath('/login?ref=ABC')).toBeNull()
    expect(sanitizeInternalRedirectPath('//evil.com/calendar')).toBeNull()
    expect(sanitizeInternalRedirectPath('https://evil.com/calendar')).toBeNull()
    expect(sanitizeInternalRedirectPath('')).toBeNull()
  })
})
