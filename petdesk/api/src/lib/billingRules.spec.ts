import crypto from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { HttpError } from './errors.js'
import {
  assertOrderPaymentMatches,
  buildPlusActivatedNotification,
  buildPlusExpiringNotification,
  computeExtendedPeriod,
  DEFAULT_MONTHLY_PAYMENT_METHODS,
  DEFAULT_YEARLY_PAYMENT_METHODS,
  getAllowedPaymentMethodsForInterval,
  getDaysRemaining,
  parseDecimalAmountToCents,
  PLUS_PLANS,
  resolveActivePlan,
  verifyHitPayWebhookSignature,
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

  it('routes fee-optimized payment methods per plan and excludes FPX/Card on Monthly', () => {
    const monthly = getAllowedPaymentMethodsForInterval('MONTHLY')
    expect(monthly).toEqual([...DEFAULT_MONTHLY_PAYMENT_METHODS])
    expect(monthly).toContain('duitnow')
    expect(monthly).toContain('touch_n_go')
    expect(monthly).toContain('grabpay_direct')
    expect(monthly).toContain('shopeepay')
    expect(monthly).not.toContain('fpx')
    expect(monthly).not.toContain('card')

    const yearly = getAllowedPaymentMethodsForInterval('YEARLY')
    expect(yearly).toEqual([...DEFAULT_YEARLY_PAYMENT_METHODS])
    expect(yearly).toContain('duitnow')
    expect(yearly).toContain('shopeepay')
    expect(yearly).toContain('fpx')
    expect(yearly).toContain('card')

    // Env overrides sanitize invalid / high-fee BNPL methods
    const overridden = getAllowedPaymentMethodsForInterval('MONTHLY', {
      HITPAY_MONTHLY_METHODS: 'duitnow, atome, grabpay_paylater, touch_n_go',
    })
    expect(overridden).toEqual(['duitnow', 'touch_n_go'])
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

  it('stacks early renewals from current expiry instead of forfeiting remaining days', () => {
    const now = new Date('2026-12-28T00:00:00.000Z')
    const activeUntil = new Date('2027-01-10T00:00:00.000Z')
    const expiredAt = new Date('2026-12-01T00:00:00.000Z')

    const stacked = computeExtendedPeriod(activeUntil, 365, now)
    expect(stacked.periodStartAt.toISOString()).toBe('2027-01-10T00:00:00.000Z')
    expect(stacked.periodEndAt.getTime() - stacked.periodStartAt.getTime()).toBe(
      365 * 24 * 60 * 60 * 1000,
    )

    const fresh = computeExtendedPeriod(expiredAt, 30, now)
    expect(fresh.periodStartAt.toISOString()).toBe('2026-12-28T00:00:00.000Z')
    expect(fresh.periodEndAt.getTime() - fresh.periodStartAt.getTime()).toBe(
      30 * 24 * 60 * 60 * 1000,
    )
  })

  it('verifies HitPay raw-body Hitpay-Signature HMAC-SHA256 and legacy form hmac', () => {
    const salt = 'test-webhook-salt-secret'
    const rawBody = Buffer.from(
      JSON.stringify({
        payment_request_id: 'hp_req_123',
        reference_number: 'ord_1',
        status: 'completed',
        amount: '79.00',
        currency: 'MYR',
      }),
    )
    const validSig = crypto.createHmac('sha256', salt).update(rawBody).digest('hex')

    expect(
      verifyHitPayWebhookSignature({
        rawBody,
        headerSignature: validSig,
        webhookSalt: salt,
      }),
    ).toBe(true)

    expect(
      verifyHitPayWebhookSignature({
        rawBody: Buffer.from('{"tampered":true}'),
        headerSignature: validSig,
        webhookSalt: salt,
      }),
    ).toBe(false)

    expect(
      verifyHitPayWebhookSignature({
        rawBody,
        headerSignature: validSig,
        webhookSalt: 'wrong-salt',
      }),
    ).toBe(false)

    // Legacy form-urlencoded sorted key+value fallback
    const legacyFields = {
      amount: '9.90',
      currency: 'MYR',
      payment_request_id: 'hp_legacy_1',
      reference_number: 'ord_2',
      status: 'completed',
    }
    const concat =
      'amount9.90currencyMYRpayment_request_idhp_legacy_1reference_numberord_2statuscompleted'
    const legacyHmac = crypto.createHmac('sha256', salt).update(concat).digest('hex')

    expect(
      verifyHitPayWebhookSignature({
        formPayload: { ...legacyFields, hmac: legacyHmac },
        legacySalt: salt,
      }),
    ).toBe(true)
  })

  it('validates MYR currency & exact cent amount and builds localized notifications', () => {
    expect(parseDecimalAmountToCents('9.90')).toBe(990)
    expect(parseDecimalAmountToCents('79.00')).toBe(7900)
    expect(parseDecimalAmountToCents('0')).toBeNull()

    expect(() =>
      assertOrderPaymentMatches({
        expectedAmountCents: 7900,
        paidAmountCents: 7900,
        currency: 'MYR',
      }),
    ).not.toThrow()

    expect(() =>
      assertOrderPaymentMatches({
        expectedAmountCents: 7900,
        paidAmountCents: 990,
        currency: 'MYR',
      }),
    ).toThrow(HttpError)

    expect(() =>
      assertOrderPaymentMatches({
        expectedAmountCents: 7900,
        paidAmountCents: 7900,
        currency: 'SGD',
      }),
    ).toThrow(HttpError)

    const exp = new Date('2027-01-31T00:00:00.000Z')
    expect(buildPlusActivatedNotification('en', 'YEARLY', exp).title).toContain('Plus')
    expect(buildPlusActivatedNotification('ms', 'MONTHLY', exp).body).toContain('2027-01-31')
    expect(buildPlusActivatedNotification('zh', 'YEARLY', exp).body).toContain('2027-01-31')

    expect(buildPlusExpiringNotification('en', 3, exp).title).toContain('3 days')
    expect(buildPlusExpiringNotification('ms', 2, exp).title).toContain('2 hari')
    expect(buildPlusExpiringNotification('zh', 1, exp).title).toContain('1 天')
  })
})
