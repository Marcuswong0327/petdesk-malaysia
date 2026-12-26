import { describe, expect, it } from 'vitest'
import { HttpError } from './errors.js'
import {
  assertVetShareLinkCapacity,
  assertVetSummaryRangeAllowed,
  buildCategoryBreakdown,
  computeVetLinkExpiresAt,
  FREE_VET_ACTIVE_LINK_LIMIT,
  FREE_VET_LINK_TTL_DAYS,
  FREE_VET_MAX_RANGE_DAYS,
  generateVetShareToken,
  getVetActiveLinkLimit,
  getVetSummaryMaxRangeDays,
  isSymptomCategory,
  isValidVetShareToken,
  parseVetSummaryRangeDays,
  PRO_VET_ACTIVE_LINK_LIMIT,
  PRO_VET_LINK_TTL_DAYS,
  PRO_VET_MAX_RANGE_DAYS,
} from './vetSummaryRules.js'

describe('vetSummaryRules', () => {
  it('parses allowed range days and defaults unsupported values to 14', () => {
    expect(parseVetSummaryRangeDays('14')).toBe(14)
    expect(parseVetSummaryRangeDays(30)).toBe(30)
    expect(parseVetSummaryRangeDays('90')).toBe(90)
    expect(parseVetSummaryRangeDays('365')).toBe(365)
    expect(parseVetSummaryRangeDays('999')).toBe(14)
    expect(parseVetSummaryRangeDays(undefined)).toBe(14)
  })

  it('enforces FREE (14d / 1 link) vs PRO (365d / 5 links) limits', () => {
    expect(getVetSummaryMaxRangeDays('FREE')).toBe(FREE_VET_MAX_RANGE_DAYS)
    expect(getVetSummaryMaxRangeDays('PRO')).toBe(PRO_VET_MAX_RANGE_DAYS)
    expect(getVetActiveLinkLimit('FREE')).toBe(FREE_VET_ACTIVE_LINK_LIMIT)
    expect(getVetActiveLinkLimit('PRO')).toBe(PRO_VET_ACTIVE_LINK_LIMIT)

    expect(() => assertVetSummaryRangeAllowed(14, 'FREE')).not.toThrow()
    try {
      assertVetSummaryRangeAllowed(30, 'FREE')
      expect.unreachable('should reject 30d on FREE')
    } catch (err) {
      expect(err).toBeInstanceOf(HttpError)
      expect((err as HttpError).status).toBe(403)
      expect((err as HttpError).code).toBe('UPGRADE_REQUIRED')
    }
    expect(() => assertVetSummaryRangeAllowed(30, 'PRO')).not.toThrow()
    expect(() => assertVetSummaryRangeAllowed(365, 'PRO')).not.toThrow()

    expect(() => assertVetShareLinkCapacity(0, 'FREE')).not.toThrow()
    try {
      assertVetShareLinkCapacity(1, 'FREE')
      expect.unreachable('should reject 2nd link on FREE')
    } catch (err) {
      expect(err).toBeInstanceOf(HttpError)
      expect((err as HttpError).status).toBe(403)
      expect((err as HttpError).code).toBe('UPGRADE_REQUIRED')
    }
    expect(() => assertVetShareLinkCapacity(4, 'PRO')).not.toThrow()
    expect(() => assertVetShareLinkCapacity(5, 'PRO')).toThrow(HttpError)
  })

  it('generates URL-safe tokens and computes plan-aware expiry dates', () => {
    const token = generateVetShareToken()
    expect(isValidVetShareToken(token)).toBe(true)
    expect(isValidVetShareToken('short')).toBe(false)
    expect(isValidVetShareToken('bad token with spaces!')).toBe(false)

    const now = new Date('2026-12-26T10:00:00.000Z')
    const freeExp = computeVetLinkExpiresAt('FREE', now)
    const proExp = computeVetLinkExpiresAt('PRO', now)
    expect(freeExp.getTime() - now.getTime()).toBe(FREE_VET_LINK_TTL_DAYS * 86400_000)
    expect(proExp.getTime() - now.getTime()).toBe(PRO_VET_LINK_TTL_DAYS * 86400_000)
  })

  it('flags symptom categories and prioritizes symptoms first in breakdown', () => {
    expect(isSymptomCategory('vomit')).toBe(true)
    expect(isSymptomCategory('tick')).toBe(true)
    expect(isSymptomCategory('walk')).toBe(false)

    const breakdown = buildCategoryBreakdown([
      { categoryKey: 'food', categoryLabel: 'Food' },
      { categoryKey: 'food', categoryLabel: 'Food' },
      { categoryKey: 'food', categoryLabel: 'Food' },
      { categoryKey: 'vomit', categoryLabel: 'Vomit' },
      { categoryKey: 'walk', categoryLabel: 'Walk' },
    ])

    expect(breakdown[0]).toMatchObject({ categoryKey: 'vomit', count: 1, isSymptom: true })
    expect(breakdown[1]).toMatchObject({ categoryKey: 'food', count: 3, isSymptom: false })
    expect(breakdown[2]).toMatchObject({ categoryKey: 'walk', count: 1, isSymptom: false })
  })
})
