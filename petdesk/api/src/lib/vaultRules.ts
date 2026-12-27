import { HttpError } from './errors.js'
import { isProPlan } from './petSharingRules.js'

export const EXPENSE_CATEGORIES = [
  'VET',
  'FOOD',
  'GROOMING',
  'MEDICATION',
  'SUPPLIES',
  'BOARDING',
  'INSURANCE',
  'OTHER',
] as const

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number]

export const FREE_MONTHLY_EXPENSE_LIMIT = 15
export const PRO_MONTHLY_EXPENSE_LIMIT = 200

export const MAX_EXPENSE_AMOUNT_CENTS = 100_000_000 // RM 1,000,000.00 safety cap

export function getMonthlyExpenseLimit(plan: string | null | undefined): number {
  return isProPlan(plan) ? PRO_MONTHLY_EXPENSE_LIMIT : FREE_MONTHLY_EXPENSE_LIMIT
}

export function assertMonthlyExpenseLimit(
  currentMonthCount: number,
  plan: string | null | undefined,
): void {
  const limit = getMonthlyExpenseLimit(plan)
  if (currentMonthCount >= limit) {
    if (isProPlan(plan)) {
      throw new HttpError(
        400,
        `Each pet can store up to ${PRO_MONTHLY_EXPENSE_LIMIT} expenses per month.`,
        'EXPENSE_LIMIT_REACHED',
      )
    }
    throw new HttpError(
      403,
      `Free plan includes up to ${FREE_MONTHLY_EXPENSE_LIMIT} expenses per month per pet. Upgrade to PetDesk Plus for up to ${PRO_MONTHLY_EXPENSE_LIMIT} expenses/month and yearly spend insights.`,
      'UPGRADE_REQUIRED',
    )
  }
}

export function assertYearlyExpenseInsightsAllowed(plan: string | null | undefined): void {
  if (!isProPlan(plan)) {
    throw new HttpError(
      403,
      'Yearly spending summaries unlock with PetDesk Plus. Free accounts include full monthly breakdowns.',
      'UPGRADE_REQUIRED',
    )
  }
}

export function parseMonthKeyOrCurrent(raw: string | undefined, now: Date = new Date()): string {
  if (raw && /^\d{4}-(0[1-9]|1[0-2])$/.test(raw.trim())) {
    return raw.trim()
  }
  const year = now.getUTCFullYear()
  const month = String(now.getUTCMonth() + 1).padStart(2, '0')
  return `${year}-${month}`
}

export function getUtcMonthBounds(monthKey: string): { start: Date; end: Date } {
  const [yStr, mStr] = monthKey.split('-')
  const year = Number(yStr)
  const monthIdx = Number(mStr) - 1
  const start = new Date(Date.UTC(year, monthIdx, 1, 0, 0, 0, 0))
  const end = new Date(Date.UTC(year, monthIdx + 1, 1, 0, 0, 0, 0))
  return { start, end }
}

export function getUtcYearBounds(year: number): { start: Date; end: Date } {
  const start = new Date(Date.UTC(year, 0, 1, 0, 0, 0, 0))
  const end = new Date(Date.UTC(year + 1, 0, 1, 0, 0, 0, 0))
  return { start, end }
}

export function toUtcMonthKey(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`
}

export interface ExpenseCategoryBreakdown {
  category: string
  totalCents: number
  count: number
}

export function buildExpenseBreakdown(
  items: ReadonlyArray<{ category: string; amountCents: number }>,
): { totalCents: number; byCategory: ExpenseCategoryBreakdown[] } {
  let totalCents = 0
  const map = new Map<string, ExpenseCategoryBreakdown>()
  for (const item of items) {
    totalCents += item.amountCents
    const existing = map.get(item.category)
    if (existing) {
      existing.totalCents += item.amountCents
      existing.count += 1
    } else {
      map.set(item.category, {
        category: item.category,
        totalCents: item.amountCents,
        count: 1,
      })
    }
  }
  const byCategory = Array.from(map.values()).sort((a, b) => b.totalCents - a.totalCents)
  return { totalCents, byCategory }
}
