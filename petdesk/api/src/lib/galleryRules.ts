import { HttpError } from './errors.js'

export const FREE_GALLERY_MONTHLY_LIMIT = 3
export const PLUS_GALLERY_MONTHLY_LIMIT = 20

export function getGalleryMonthlyLimit(plan: string): number {
  const normalized = plan.toUpperCase()
  return normalized === 'PRO' || normalized === 'PLUS'
    ? PLUS_GALLERY_MONTHLY_LIMIT
    : FREE_GALLERY_MONTHLY_LIMIT
}

export function toGalleryMonthKey(date: Date): string {
  if (Number.isNaN(date.getTime())) {
    throw new HttpError(400, 'Invalid photo date.', 'VALIDATION_ERROR')
  }
  const year = date.getUTCFullYear()
  const month = String(date.getUTCMonth() + 1).padStart(2, '0')
  return `${year}-${month}`
}

/**
 * Accepts either a YYYY-MM-DD calendar date (normalized to 12:00 UTC to avoid
 * timezone day-shift around midnight) or a full ISO datetime string.
 */
export function parseCalendarDateInput(input: string, fieldName: string): Date {
  const trimmed = input.trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const parsed = new Date(`${trimmed}T12:00:00.000Z`)
    if (Number.isNaN(parsed.getTime())) {
      throw new HttpError(400, `Invalid ${fieldName}.`, 'VALIDATION_ERROR')
    }
    return parsed
  }

  const parsed = new Date(trimmed)
  if (Number.isNaN(parsed.getTime())) {
    throw new HttpError(400, `Invalid ${fieldName}.`, 'VALIDATION_ERROR')
  }
  return parsed
}

export function assertGalleryMonthlyQuota(
  existingCount: number,
  incomingCount: number,
  plan: string,
): void {
  const limit = getGalleryMonthlyLimit(plan)
  if (incomingCount <= 0) {
    throw new HttpError(400, 'At least one photo is required.', 'VALIDATION_ERROR')
  }
  if (existingCount + incomingCount > limit) {
    const isPaid = limit >= PLUS_GALLERY_MONTHLY_LIMIT
    const remaining = Math.max(0, limit - existingCount)
    throw new HttpError(
      403,
      isPaid
        ? `You can upload up to ${PLUS_GALLERY_MONTHLY_LIMIT} photos per pet per month.`
        : remaining === 0
          ? `Free plan includes ${FREE_GALLERY_MONTHLY_LIMIT} photos per pet per month. Upgrade to PetDesk Plus to add up to ${PLUS_GALLERY_MONTHLY_LIMIT} photos/month.`
          : `Only ${remaining} free photo ${remaining === 1 ? 'slot' : 'slots'} remaining for this month. Upgrade to PetDesk Plus for up to ${PLUS_GALLERY_MONTHLY_LIMIT} photos/month.`,
      'UPGRADE_REQUIRED',
    )
  }
}
