import { describe, expect, it } from 'vitest'
import {
  assertGalleryMonthlyQuota,
  FREE_GALLERY_MONTHLY_LIMIT,
  getGalleryMonthlyLimit,
  parseCalendarDateInput,
  PLUS_GALLERY_MONTHLY_LIMIT,
  toGalleryMonthKey,
} from './galleryRules.js'
import { HttpError } from './errors.js'

describe('Monthly Growth Gallery rules', () => {
  it('computes YYYY-MM month key deterministically', () => {
    expect(toGalleryMonthKey(new Date('2026-12-09T12:00:00.000Z'))).toBe('2026-12')
    expect(toGalleryMonthKey(new Date('2026-01-01T00:00:00.000Z'))).toBe('2026-01')
  })

  it('normalizes YYYY-MM-DD inputs to 12:00 UTC to avoid day shift', () => {
    const d = parseCalendarDateInput('2026-05-15', 'takenAt')
    expect(d.toISOString()).toBe('2026-05-15T12:00:00.000Z')
    expect(toGalleryMonthKey(d)).toBe('2026-05')
  })

  it('enforces 3 free photos per pet per month and allows up to 20 on Plus/Pro', () => {
    expect(getGalleryMonthlyLimit('FREE')).toBe(FREE_GALLERY_MONTHLY_LIMIT)
    expect(getGalleryMonthlyLimit('PLUS')).toBe(PLUS_GALLERY_MONTHLY_LIMIT)
    expect(getGalleryMonthlyLimit('PRO')).toBe(PLUS_GALLERY_MONTHLY_LIMIT)

    expect(() => assertGalleryMonthlyQuota(0, 3, 'FREE')).not.toThrow()
    expect(() => assertGalleryMonthlyQuota(2, 1, 'FREE')).not.toThrow()
    expect(() => assertGalleryMonthlyQuota(3, 1, 'FREE')).toThrow(HttpError)
    expect(() => assertGalleryMonthlyQuota(2, 2, 'FREE')).toThrow(HttpError)

    expect(() => assertGalleryMonthlyQuota(19, 1, 'PLUS')).not.toThrow()
    expect(() => assertGalleryMonthlyQuota(20, 1, 'PLUS')).toThrow(HttpError)
  })
})
