import crypto from 'node:crypto'
import { HttpError } from './errors.js'
import { isProPlan } from './petSharingRules.js'

export const VET_SUMMARY_RANGE_OPTIONS = [14, 30, 90, 365] as const
export type VetSummaryRangeDays = (typeof VET_SUMMARY_RANGE_OPTIONS)[number]

export const FREE_VET_MAX_RANGE_DAYS = 14
export const PRO_VET_MAX_RANGE_DAYS = 365

export const FREE_VET_ACTIVE_LINK_LIMIT = 1
export const PRO_VET_ACTIVE_LINK_LIMIT = 5

export const FREE_VET_LINK_TTL_DAYS = 7
export const PRO_VET_LINK_TTL_DAYS = 30

export const SYMPTOM_CATEGORY_KEYS = new Set([
  'vomit',
  'feces',
  'tick',
  'flea',
  'urine',
])

export function parseVetSummaryRangeDays(raw: unknown): VetSummaryRangeDays {
  const num = typeof raw === 'number' ? raw : Number(raw)
  if (
    num === 14 ||
    num === 30 ||
    num === 90 ||
    num === 365
  ) {
    return num
  }
  return 14
}

export function getVetSummaryMaxRangeDays(plan: string | null | undefined): number {
  return isProPlan(plan) ? PRO_VET_MAX_RANGE_DAYS : FREE_VET_MAX_RANGE_DAYS
}

export function getVetActiveLinkLimit(plan: string | null | undefined): number {
  return isProPlan(plan) ? PRO_VET_ACTIVE_LINK_LIMIT : FREE_VET_ACTIVE_LINK_LIMIT
}

export function getVetLinkTtlDays(plan: string | null | undefined): number {
  return isProPlan(plan) ? PRO_VET_LINK_TTL_DAYS : FREE_VET_LINK_TTL_DAYS
}

export function assertVetSummaryRangeAllowed(
  rangeDays: number,
  plan: string | null | undefined,
): void {
  const maxDays = getVetSummaryMaxRangeDays(plan)
  if (rangeDays > maxDays) {
    throw new HttpError(
      403,
      `Free plan includes up to ${FREE_VET_MAX_RANGE_DAYS}-day vet summaries. Upgrade to PetDesk Plus for 30-day, 90-day, and 1-year clinical history exports.`,
      'UPGRADE_REQUIRED',
    )
  }
}

export function assertVetShareLinkCapacity(
  activeCount: number,
  plan: string | null | undefined,
): void {
  const limit = getVetActiveLinkLimit(plan)
  if (activeCount >= limit) {
    if (isProPlan(plan)) {
      throw new HttpError(
        400,
        `You can have up to ${PRO_VET_ACTIVE_LINK_LIMIT} active vet share links per pet. Revoke an older link first.`,
        'LINK_LIMIT_REACHED',
      )
    }
    throw new HttpError(
      403,
      `Free plan includes ${FREE_VET_ACTIVE_LINK_LIMIT} active public vet link per pet. Revoke your current link or upgrade to PetDesk Plus for up to ${PRO_VET_ACTIVE_LINK_LIMIT} links.`,
      'UPGRADE_REQUIRED',
    )
  }
}

export function generateVetShareToken(): string {
  return crypto.randomBytes(18).toString('base64url')
}

export function isValidVetShareToken(token: string): boolean {
  return /^[A-Za-z0-9_-]{16,64}$/.test(token)
}

export function computeVetLinkExpiresAt(
  plan: string | null | undefined,
  now: Date = new Date(),
): Date {
  const days = getVetLinkTtlDays(plan)
  return new Date(now.getTime() + days * 24 * 60 * 60 * 1000)
}

export function isSymptomCategory(categoryKey: string): boolean {
  return SYMPTOM_CATEGORY_KEYS.has(categoryKey.trim().toLowerCase())
}

export interface CategoryBreakdownItem {
  categoryKey: string
  categoryLabel: string
  count: number
  isSymptom: boolean
}

export function buildCategoryBreakdown(
  logs: ReadonlyArray<{ categoryKey: string; categoryLabel: string }>,
): CategoryBreakdownItem[] {
  const counts = new Map<string, CategoryBreakdownItem>()
  for (const log of logs) {
    const mapKey = `${log.categoryKey}:${log.categoryLabel.toLowerCase()}`
    const existing = counts.get(mapKey)
    if (existing) {
      existing.count += 1
    } else {
      counts.set(mapKey, {
        categoryKey: log.categoryKey,
        categoryLabel: log.categoryLabel,
        count: 1,
        isSymptom: isSymptomCategory(log.categoryKey),
      })
    }
  }
  return Array.from(counts.values()).sort((a, b) => {
    if (a.isSymptom !== b.isSymptom) return a.isSymptom ? -1 : 1
    if (b.count !== a.count) return b.count - a.count
    return a.categoryLabel.localeCompare(b.categoryLabel)
  })
}
