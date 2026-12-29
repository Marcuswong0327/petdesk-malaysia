export const BILLING_INTERVALS = ['MONTHLY', 'YEARLY'] as const
export type BillingInterval = (typeof BILLING_INTERVALS)[number]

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
      body: `你的 PetDesk Plus 会员将于 ${dateStr} 到期。`,
      targetUrl: '/plus',
    }
  }
  if (loc === 'ms') {
    return {
      title: `PetDesk Plus tamat dalam ${safeDays} hari`,
      body: `Pas PetDesk Plus anda akan tamat pada ${dateStr}.`,
      targetUrl: '/plus',
    }
  }
  return {
    title: `PetDesk Plus expires in ${safeDays} ${safeDays === 1 ? 'day' : 'days'}`,
    body: `Your PetDesk Plus pass ends on ${dateStr}.`,
    targetUrl: '/plus',
  }
}

export function computeGrantedPlanExpiry(
  currentPlan: string | null | undefined,
  currentExpiresAt: Date | null | undefined,
  durationDays: number,
  now: Date = new Date(),
): Date {
  const safeDays = Math.max(1, Math.floor(durationDays))
  const isCurrentlyActive = resolveActivePlan(currentPlan, currentExpiresAt, now) === 'PLUS'
  const baseMs =
    isCurrentlyActive && currentExpiresAt && currentExpiresAt.getTime() > now.getTime()
      ? currentExpiresAt.getTime()
      : now.getTime()
  return new Date(baseMs + safeDays * 24 * 60 * 60 * 1000)
}

export const PAYMENT_REQUEST_STATUSES = ['PENDING', 'APPROVED', 'REJECTED'] as const
export type PaymentRequestStatus = (typeof PAYMENT_REQUEST_STATUSES)[number]

export const MAX_PENDING_PAYMENT_REQUESTS_PER_USER = 3

export function validateBillingReceiptKey(userId: string, objectKey: string): boolean {
  const trimmed = objectKey.trim()
  if (!trimmed || trimmed.includes('..')) return false
  return trimmed.startsWith(`billing/${userId}/`)
}

export function buildPlusActivatedNotification(
  locale: string | null | undefined,
  expiresAt: Date,
): { title: string; body: string; targetUrl: string } {
  const loc = (locale ?? 'en').trim().toLowerCase()
  const dateStr = expiresAt.toISOString().slice(0, 10)
  if (loc === 'zh') {
    return {
      title: 'PetDesk Plus 已生效',
      body: `你的 PetDesk Plus 会员已激活，有效期至 ${dateStr}。`,
      targetUrl: '/plus',
    }
  }
  if (loc === 'ms') {
    return {
      title: 'PetDesk Plus kini aktif',
      body: `Pas PetDesk Plus anda aktif sehingga ${dateStr}.`,
      targetUrl: '/plus',
    }
  }
  return {
    title: 'PetDesk Plus is active',
    body: `Your PetDesk Plus pass is active until ${dateStr}.`,
    targetUrl: '/plus',
  }
}
