import { describe, expect, it } from 'vitest'
import { HttpError } from './errors.js'
import {
  assertMonthlyExpenseLimit,
  assertYearlyExpenseInsightsAllowed,
  buildExpenseBreakdown,
  FREE_MONTHLY_EXPENSE_LIMIT,
  getUtcMonthBounds,
  getUtcYearBounds,
  parseMonthKeyOrCurrent,
  PRO_MONTHLY_EXPENSE_LIMIT,
} from './vaultRules.js'

describe('vaultRules', () => {
  it('enforces FREE (15/mo) vs PRO (200/mo) expense limits and yearly insights gate', () => {
    expect(() => assertMonthlyExpenseLimit(FREE_MONTHLY_EXPENSE_LIMIT - 1, 'FREE')).not.toThrow()
    try {
      assertMonthlyExpenseLimit(FREE_MONTHLY_EXPENSE_LIMIT, 'FREE')
      expect.unreachable('should reject 16th monthly expense on FREE')
    } catch (err) {
      expect(err).toBeInstanceOf(HttpError)
      expect((err as HttpError).status).toBe(403)
      expect((err as HttpError).code).toBe('UPGRADE_REQUIRED')
    }
    expect(() => assertMonthlyExpenseLimit(FREE_MONTHLY_EXPENSE_LIMIT, 'PRO')).not.toThrow()
    expect(() => assertMonthlyExpenseLimit(PRO_MONTHLY_EXPENSE_LIMIT, 'PRO')).toThrow(HttpError)

    expect(() => assertYearlyExpenseInsightsAllowed('FREE')).toThrow(HttpError)
    expect(() => assertYearlyExpenseInsightsAllowed('PRO')).not.toThrow()
  })

  it('parses month keys and computes exact UTC month and year bounds', () => {
    const now = new Date('2026-12-26T08:00:00.000Z')
    expect(parseMonthKeyOrCurrent('2026-07', now)).toBe('2026-07')
    expect(parseMonthKeyOrCurrent('invalid', now)).toBe('2026-12')

    const m = getUtcMonthBounds('2026-12')
    expect(m.start.toISOString()).toBe('2026-12-01T00:00:00.000Z')
    expect(m.end.toISOString()).toBe('2027-01-01T00:00:00.000Z')

    const y = getUtcYearBounds(2026)
    expect(y.start.toISOString()).toBe('2026-01-01T00:00:00.000Z')
    expect(y.end.toISOString()).toBe('2027-01-01T00:00:00.000Z')
  })

  it('aggregates expense breakdown sorted highest spend first', () => {
    const breakdown = buildExpenseBreakdown([
      { category: 'FOOD', amountCents: 8550 },
      { category: 'VET', amountCents: 15000 },
      { category: 'FOOD', amountCents: 4450 },
      { category: 'GROOMING', amountCents: 6000 },
    ])
    expect(breakdown.totalCents).toBe(34000)
    expect(breakdown.byCategory).toEqual([
      { category: 'VET', totalCents: 15000, count: 1 },
      { category: 'FOOD', totalCents: 13000, count: 2 },
      { category: 'GROOMING', totalCents: 6000, count: 1 },
    ])
  })
})
