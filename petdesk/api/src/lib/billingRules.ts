import crypto from 'node:crypto'
import { HttpError } from './errors.js'

export const BILLING_INTERVALS = ['MONTHLY', 'YEARLY'] as const
export type BillingInterval = (typeof BILLING_INTERVALS)[number]

export const HITPAY_ALLOWED_METHOD_POOL = [
  'duitnow',
  'touch_n_go',
  'grabpay_direct',
  'shopeepay',
  'fpx',
  'card',
] as const

export type HitPayPaymentMethod = (typeof HITPAY_ALLOWED_METHOD_POOL)[number]

const ALLOWED_METHOD_SET = new Set<string>(HITPAY_ALLOWED_METHOD_POOL)

/**
 * HitPay Malaysia fee-optimized payment methods per plan:
 * - MONTHLY (RM 9.90): percentage-only methods (1.2%–2.2%, zero flat fee) so
 *   FPX (RM 2.50 flat = 25.3%) and Card (+RM 1.00 = 11.3%) don't erode margin.
 * - YEARLY (RM 79.00): all low-fee local methods + FPX (3.2%) and Card (2.5% domestic).
 *   BNPL (Atome / Grab PayLater) is always excluded.
 */
export const DEFAULT_MONTHLY_PAYMENT_METHODS: readonly HitPayPaymentMethod[] = [
  'duitnow',
  'touch_n_go',
  'grabpay_direct',
  'shopeepay',
]

export const DEFAULT_YEARLY_PAYMENT_METHODS: readonly HitPayPaymentMethod[] = [
  'duitnow',
  'touch_n_go',
  'grabpay_direct',
  'shopeepay',
  'fpx',
  'card',
]

export interface PlusPlanDefinition {
  interval: BillingInterval
  amountCents: number
  amountDecimal: string
  currency: 'MYR'
  durationDays: number
  effectiveMonthlyCents: number
  savingsPercent: number
}

export const PLUS_PLANS: Record<BillingInterval, PlusPlanDefinition> = {
  MONTHLY: {
    interval: 'MONTHLY',
    amountCents: 990,
    amountDecimal: '9.90',
    currency: 'MYR',
    durationDays: 30,
    effectiveMonthlyCents: 990,
    savingsPercent: 0,
  },
  YEARLY: {
    interval: 'YEARLY',
    amountCents: 7900,
    amountDecimal: '79.00',
    currency: 'MYR',
    durationDays: 365,
    effectiveMonthlyCents: 658,
    savingsPercent: 33,
  },
}

export const PLUS_EXPIRY_REMINDER_LEAD_DAYS = 3
export const PLUS_EXPIRY_REMINDER_LEAD_MS =
  PLUS_EXPIRY_REMINDER_LEAD_DAYS * 24 * 60 * 60 * 1000

export function parseHitPayMethodsOverride(
  raw: string | undefined,
  fallback: readonly HitPayPaymentMethod[],
): HitPayPaymentMethod[] {
  if (!raw || !raw.trim()) {
    return [...fallback]
  }
  const seen = new Set<HitPayPaymentMethod>()
  const parsed: HitPayPaymentMethod[] = []
  for (const token of raw.split(/[\s,;]+/)) {
    const clean = token.trim().toLowerCase()
    if (!clean || !ALLOWED_METHOD_SET.has(clean)) continue
    const method = clean as HitPayPaymentMethod
    if (seen.has(method)) continue
    seen.add(method)
    parsed.push(method)
  }
  return parsed.length > 0 ? parsed : [...fallback]
}

export function getAllowedPaymentMethodsForInterval(
  interval: BillingInterval,
  envOverrides?: {
    HITPAY_MONTHLY_METHODS?: string
    HITPAY_YEARLY_METHODS?: string
  },
): HitPayPaymentMethod[] {
  if (interval === 'MONTHLY') {
    return parseHitPayMethodsOverride(
      envOverrides?.HITPAY_MONTHLY_METHODS,
      DEFAULT_MONTHLY_PAYMENT_METHODS,
    )
  }
  return parseHitPayMethodsOverride(
    envOverrides?.HITPAY_YEARLY_METHODS,
    DEFAULT_YEARLY_PAYMENT_METHODS,
  )
}

/**
 * Resolves a user's live effective plan taking `planExpiresAt` into account.
 * - Manually granted `PRO` / `PLUS` accounts with `planExpiresAt === null` stay active.
 * - Paid passes with `planExpiresAt <= now` automatically revert to `'FREE'`.
 */
export function resolveActivePlan(
  plan: string | null | undefined,
  planExpiresAt: Date | null | undefined,
  now: Date = new Date(),
): 'FREE' | 'PLUS' {
  const normalized = (plan ?? 'FREE').trim().toUpperCase()
  if (normalized !== 'PRO' && normalized !== 'PLUS') {
    return 'FREE'
  }
  if (planExpiresAt && planExpiresAt.getTime() <= now.getTime()) {
    return 'FREE'
  }
  return 'PLUS'
}

export function getDaysRemaining(
  planExpiresAt: Date | null | undefined,
  now: Date = new Date(),
): number | null {
  if (!planExpiresAt) return null
  const diffMs = planExpiresAt.getTime() - now.getTime()
  if (diffMs <= 0) return 0
  return Math.ceil(diffMs / (24 * 60 * 60 * 1000))
}

/**
 * Computes stackable pass start/end dates so renewing early extends from
 * `currentExpiresAt` instead of forfeiting remaining paid days.
 */
export function computeExtendedPeriod(
  currentExpiresAt: Date | null | undefined,
  durationDays: number,
  now: Date = new Date(),
): { periodStartAt: Date; periodEndAt: Date } {
  const baseMs =
    currentExpiresAt && currentExpiresAt.getTime() > now.getTime()
      ? currentExpiresAt.getTime()
      : now.getTime()
  const periodStartAt = new Date(baseMs)
  const periodEndAt = new Date(baseMs + durationDays * 24 * 60 * 60 * 1000)
  return { periodStartAt, periodEndAt }
}

export function parseDecimalAmountToCents(raw: string | number | null | undefined): number | null {
  if (raw === null || raw === undefined) return null
  const num = typeof raw === 'number' ? raw : Number(String(raw).trim())
  if (!Number.isFinite(num) || num <= 0) return null
  return Math.round(num * 100)
}

function timingSafeHexEqual(expectedHex: string, actualHex: string): boolean {
  const a = Buffer.from(expectedHex.trim().toLowerCase(), 'utf8')
  const b = Buffer.from(actualHex.trim().toLowerCase(), 'utf8')
  if (a.length === 0 || a.length !== b.length) return false
  return crypto.timingSafeEqual(a, b)
}

/**
 * Verifies HitPay webhook authenticity using constant-time HMAC-SHA256:
 * 1. Modern Webhook Endpoints (v2): `Hitpay-Signature` header hashed over raw body bytes using `HITPAY_WEBHOOK_SALT`.
 * 2. Legacy Payment Request `webhook`: form-urlencoded `hmac` field hashed over alphabetically sorted `key + value` pairs excluding `hmac` using `HITPAY_SALT`.
 */
export function verifyHitPayWebhookSignature(params: {
  rawBody?: Buffer | string | null
  headerSignature?: string | null
  webhookSalt?: string | null
  formPayload?: Record<string, unknown> | null
  legacySalt?: string | null
}): boolean {
  const headerSig = params.headerSignature?.trim()
  const webhookSalt = params.webhookSalt?.trim() || params.legacySalt?.trim()

  if (headerSig && webhookSalt && params.rawBody !== undefined && params.rawBody !== null) {
    const rawBuf = Buffer.isBuffer(params.rawBody)
      ? params.rawBody
      : Buffer.from(params.rawBody, 'utf8')
    const expected = crypto.createHmac('sha256', webhookSalt).update(rawBuf).digest('hex')
    if (timingSafeHexEqual(expected, headerSig)) {
      return true
    }
  }

  // Fallback for legacy form-urlencoded webhooks carrying `hmac` in body
  const formHmac =
    params.formPayload && typeof params.formPayload.hmac === 'string'
      ? params.formPayload.hmac.trim()
      : ''
  const legacySalt = params.legacySalt?.trim() || params.webhookSalt?.trim()
  if (formHmac && legacySalt && params.formPayload) {
    const sortedConcat = Object.keys(params.formPayload)
      .filter((key) => key !== 'hmac')
      .sort()
      .map((key) => {
        const val = params.formPayload![key]
        return `${key}${val === null || val === undefined ? '' : String(val)}`
      })
      .join('')
    const expected = crypto.createHmac('sha256', legacySalt).update(sortedConcat).digest('hex')
    if (timingSafeHexEqual(expected, formHmac)) {
      return true
    }
  }

  return false
}

export function assertOrderPaymentMatches(params: {
  expectedAmountCents: number
  paidAmountCents: number | null
  currency: string | null | undefined
}): void {
  const normalizedCurrency = (params.currency ?? '').trim().toUpperCase()
  if (normalizedCurrency !== 'MYR') {
    throw new HttpError(400, `Unexpected currency: ${normalizedCurrency || 'unknown'}`, 'CURRENCY_MISMATCH')
  }
  if (params.paidAmountCents !== params.expectedAmountCents) {
    throw new HttpError(
      400,
      `Payment amount mismatch (expected ${params.expectedAmountCents}, got ${params.paidAmountCents ?? 'null'})`,
      'AMOUNT_MISMATCH',
    )
  }
}

export function buildPlusActivatedNotification(
  locale: string | null | undefined,
  interval: BillingInterval,
  expiresAt: Date,
): { title: string; body: string; targetUrl: string } {
  const loc = (locale ?? 'en').trim().toLowerCase()
  const dateStr = expiresAt.toISOString().slice(0, 10)
  if (loc === 'zh') {
    const label = interval === 'YEARLY' ? '年付会员' : '月付会员'
    return {
      title: 'PetDesk Plus 已开通 ✨',
      body: `你的 PetDesk Plus（${label}）已生效，有效期至 ${dateStr}。尽情使用全部高级功能吧！`,
      targetUrl: '/plus',
    }
  }
  if (loc === 'ms') {
    const label = interval === 'YEARLY' ? 'Pas Tahunan' : 'Pas Bulanan'
    return {
      title: 'PetDesk Plus Diaktifkan ✨',
      body: `PetDesk Plus (${label}) anda kini aktif sehingga ${dateStr}. Nikmati semua ciri Plus!`,
      targetUrl: '/plus',
    }
  }
  const label = interval === 'YEARLY' ? 'Yearly Pass' : 'Monthly Pass'
  return {
    title: 'PetDesk Plus Activated ✨',
    body: `Your PetDesk Plus (${label}) is now active until ${dateStr}. Enjoy all Plus features!`,
    targetUrl: '/plus',
  }
}

export function buildPlusExpiringNotification(
  locale: string | null | undefined,
  daysRemaining: number,
  expiresAt: Date,
): { title: string; body: string; targetUrl: string } {
  const loc = (locale ?? 'en').trim().toLowerCase()
  const safeDays = Math.max(1, daysRemaining)
  const dateStr = expiresAt.toISOString().slice(0, 10)
  if (loc === 'zh') {
    return {
      title: `PetDesk Plus 将在 ${safeDays} 天后到期`,
      body: `你的 PetDesk Plus 会员将于 ${dateStr} 到期。提前续费可无缝顺延天数，年付更省 33%！`,
      targetUrl: '/plus',
    }
  }
  if (loc === 'ms') {
    return {
      title: `PetDesk Plus tamat dalam ${safeDays} hari`,
      body: `Pas PetDesk Plus anda akan tamat pada ${dateStr}. Perbaharui awal untuk menyambung tempoh — jimat 33% dengan pelan tahunan!`,
      targetUrl: '/plus',
    }
  }
  return {
    title: `PetDesk Plus expires in ${safeDays} ${safeDays === 1 ? 'day' : 'days'}`,
    body: `Your PetDesk Plus pass ends on ${dateStr}. Renew early to extend seamlessly — save 33% with Yearly!`,
    targetUrl: '/plus',
  }
}
