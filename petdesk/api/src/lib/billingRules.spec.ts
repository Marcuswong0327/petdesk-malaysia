import { describe, expect, it } from 'vitest'
import {
  buildPlusExpiringNotification,
  getDaysRemaining,
  PLUS_PLANS,
  resolveActivePlan,
} from './billingRules.js'

describe('billingRules', () => {
  it('defines RM 9.90 monthly and RM 79.00 yearly (Save 33%) pricing', () => {
    expect(PLUS_PLANS.MONTHLY).toMatchObject({
      interval: 'MONTHLY',
      amountCents: 990,
      amountDecimal: '9.90',
      currency: 'MYR',
      durationDays: 30,
    })
    expect(PLUS_PLANS.YEARLY).toMatchObject({
      interval: 'YEARLY',
      amountCents: 7900,
      amountDecimal: '79.00',
      currency: 'MYR',
      durationDays: 365,
      effectiveMonthlyCents: 658,
      savingsPercent: 33,
    })
  })

  it('resolves live active plan taking planExpiresAt into account', () => {
    const now = new Date('2026-12-28T05:00:00.000Z')
    const future = new Date('2027-01-27T05:00:00.000Z')
    const past = new Date('2026-12-27T05:00:00.000Z')

    expect(resolveActivePlan('FREE', null, now)).toBe('FREE')
    expect(resolveActivePlan('FREE', future, now)).toBe('FREE')
    // Manually upgraded permanent account (planExpiresAt = null) stays active
    expect(resolveActivePlan('PRO', null, now)).toBe('PLUS')
    expect(resolveActivePlan('PLUS', null, now)).toBe('PLUS')
    // Active paid pass
    expect(resolveActivePlan('PLUS', future, now)).toBe('PLUS')
    // Expired paid pass automatically reverts to FREE
    expect(resolveActivePlan('PLUS', past, now)).toBe('FREE')
    expect(resolveActivePlan('PLUS', now, now)).toBe('FREE')

    expect(getDaysRemaining(future, now)).toBe(30)
    expect(getDaysRemaining(past, now)).toBe(0)
    expect(getDaysRemaining(null, now)).toBeNull()
  })

  it('builds localized Plus expiry reminder notifications', () => {
    const exp = new Date('2027-01-31T00:00:00.000Z')
    expect(buildPlusExpiringNotification('en', 3, exp).title).toContain('3 days')
    expect(buildPlusExpiringNotification('ms', 2, exp).title).toContain('2 hari')
    expect(buildPlusExpiringNotification('zh', 1, exp).title).toContain('1 天')
  })
})
