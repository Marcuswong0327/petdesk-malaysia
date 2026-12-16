import { describe, expect, it } from 'vitest'
import {
  buildFeedbackStatusPatch,
  normalizeClientEnv,
  normalizeFeedbackLocale,
  normalizePagePath,
  validateFeedbackScreenshotKey,
} from './feedbackRules.js'

describe('feedbackRules', () => {
  describe('normalizePagePath', () => {
    it('strips query params and hashes from internal routes', () => {
      expect(normalizePagePath('/feed?tab=following#top')).toBe('/feed')
      expect(normalizePagePath('  /calendar?date=2026-12-15  ')).toBe('/calendar')
    })

    it('rejects non-leading-slash or empty values', () => {
      expect(normalizePagePath(null)).toBeNull()
      expect(normalizePagePath('')).toBeNull()
      expect(normalizePagePath('https://evil.example/path')).toBeNull()
    })

    it('caps excessively long paths at 120 characters', () => {
      const longPath = `/${'a'.repeat(160)}`
      expect(normalizePagePath(longPath)).toHaveLength(120)
    })
  })

  describe('normalizeFeedbackLocale', () => {
    it('accepts supported locales and rejects unknown values', () => {
      expect(normalizeFeedbackLocale('EN')).toBe('en')
      expect(normalizeFeedbackLocale('zh')).toBe('zh')
      expect(normalizeFeedbackLocale(' ms ')).toBe('ms')
      expect(normalizeFeedbackLocale('ja')).toBeNull()
      expect(normalizeFeedbackLocale(null)).toBeNull()
    })
  })

  describe('normalizeClientEnv', () => {
    it('trims and caps clientEnv strings', () => {
      expect(normalizeClientEnv('  mobile-pwa  ')).toBe('mobile-pwa')
      expect(normalizeClientEnv('   ')).toBeNull()
      expect(normalizeClientEnv('x'.repeat(120))).toHaveLength(80)
    })
  })

  describe('validateFeedbackScreenshotKey', () => {
    it('accepts keys scoped to the authenticated user feedback prefix', () => {
      expect(
        validateFeedbackScreenshotKey('user-1', 'feedback/user-1/2026-12-16/abc.png'),
      ).toBe(true)
    })

    it('rejects keys from other scopes, other users, or with path traversal', () => {
      expect(
        validateFeedbackScreenshotKey('user-1', 'feedback/user-2/2026-12-16/abc.png'),
      ).toBe(false)
      expect(
        validateFeedbackScreenshotKey('user-1', 'posts/user-1/2026-12-16/abc.png'),
      ).toBe(false)
      expect(
        validateFeedbackScreenshotKey('user-1', 'feedback/user-1/../user-2/abc.png'),
      ).toBe(false)
      expect(validateFeedbackScreenshotKey('user-1', '')).toBe(false)
    })
  })

  describe('buildFeedbackStatusPatch', () => {
    const now = new Date('2026-12-16T08:00:00.000Z')
    const earlier = new Date('2026-12-15T12:00:00.000Z')

    it('clears readAt and archivedAt when marking UNREAD', () => {
      expect(buildFeedbackStatusPatch('UNREAD', earlier, now)).toEqual({
        status: 'UNREAD',
        readAt: null,
        archivedAt: null,
      })
    })

    it('sets readAt when marking READ and preserves existing readAt', () => {
      expect(buildFeedbackStatusPatch('READ', null, now)).toEqual({
        status: 'READ',
        readAt: now,
        archivedAt: null,
      })
      expect(buildFeedbackStatusPatch('READ', earlier, now)).toEqual({
        status: 'READ',
        readAt: earlier,
        archivedAt: null,
      })
    })

    it('sets archivedAt and preserves or fills readAt when marking ARCHIVED', () => {
      expect(buildFeedbackStatusPatch('ARCHIVED', null, now)).toEqual({
        status: 'ARCHIVED',
        readAt: now,
        archivedAt: now,
      })
      expect(buildFeedbackStatusPatch('ARCHIVED', earlier, now)).toEqual({
        status: 'ARCHIVED',
        readAt: earlier,
        archivedAt: now,
      })
    })
  })
})
