import { describe, expect, it } from 'vitest'
import { HttpError } from './errors.js'
import {
  assertDailyDmRequestLimit,
  assertDmPhotoLimit,
  buildDirectKey,
  buildMessagePreview,
  FREE_DAILY_DM_REQUEST_LIMIT,
  FREE_DM_PHOTO_LIMIT,
  PRO_DAILY_DM_REQUEST_LIMIT,
  PRO_DM_PHOTO_LIMIT,
} from './dmRules.js'

describe('dmRules', () => {
  it('builds deterministic directKey regardless of argument order and rejects self-DM', () => {
    expect(buildDirectKey('user-b', 'user-a')).toBe('user-a:user-b')
    expect(buildDirectKey('user-a', 'user-b')).toBe('user-a:user-b')

    try {
      buildDirectKey('user-a', 'user-a')
      expect.unreachable('should reject self DM')
    } catch (err) {
      expect(err).toBeInstanceOf(HttpError)
      expect((err as HttpError).status).toBe(400)
      expect((err as HttpError).code).toBe('SELF_DM_NOT_ALLOWED')
    }
  })

  it('enforces 1 Free vs 4 Plus photo limit per message', () => {
    expect(() => assertDmPhotoLimit(FREE_DM_PHOTO_LIMIT, 'FREE')).not.toThrow()
    try {
      assertDmPhotoLimit(FREE_DM_PHOTO_LIMIT + 1, 'FREE')
      expect.unreachable('should reject 2 photos on FREE')
    } catch (err) {
      expect(err).toBeInstanceOf(HttpError)
      expect((err as HttpError).status).toBe(403)
      expect((err as HttpError).code).toBe('UPGRADE_REQUIRED')
    }
    expect(() => assertDmPhotoLimit(PRO_DM_PHOTO_LIMIT, 'PRO')).not.toThrow()
    expect(() => assertDmPhotoLimit(PRO_DM_PHOTO_LIMIT + 1, 'PRO')).toThrow(HttpError)
  })

  it('enforces 3/day Free vs 15/day Plus new message request limit', () => {
    expect(() => assertDailyDmRequestLimit(FREE_DAILY_DM_REQUEST_LIMIT - 1, 'FREE')).not.toThrow()
    try {
      assertDailyDmRequestLimit(FREE_DAILY_DM_REQUEST_LIMIT, 'FREE')
      expect.unreachable('should reject 4th daily request on FREE')
    } catch (err) {
      expect(err).toBeInstanceOf(HttpError)
      expect((err as HttpError).status).toBe(403)
      expect((err as HttpError).code).toBe('UPGRADE_REQUIRED')
    }
    expect(() => assertDailyDmRequestLimit(PRO_DAILY_DM_REQUEST_LIMIT - 1, 'PRO')).not.toThrow()
    try {
      assertDailyDmRequestLimit(PRO_DAILY_DM_REQUEST_LIMIT, 'PRO')
      expect.unreachable('should reject 16th daily request on PRO')
    } catch (err) {
      expect(err).toBeInstanceOf(HttpError)
      expect((err as HttpError).status).toBe(429)
      expect((err as HttpError).code).toBe('REQUEST_LIMIT_REACHED')
    }
  })

  it('builds concise message previews for text, photos, and pet cards', () => {
    expect(buildMessagePreview({ kind: 'TEXT', body: '  Hello   Mochi!  ' })).toBe('Hello Mochi!')
    expect(buildMessagePreview({ kind: 'IMAGE', imageCount: 1 })).toBe('Sent a photo')
    expect(buildMessagePreview({ kind: 'IMAGE', imageCount: 3 })).toBe('Sent 3 photos')
    expect(buildMessagePreview({ kind: 'PET_CARD', petName: 'Oyen' })).toBe(
      "Shared Oyen's pet card",
    )
  })
})
