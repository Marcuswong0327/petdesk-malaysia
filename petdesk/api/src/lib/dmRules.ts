import { HttpError } from './errors.js'
import { isProPlan } from './petSharingRules.js'

export const FREE_DM_PHOTO_LIMIT = 1
export const PRO_DM_PHOTO_LIMIT = 4

export const FREE_DAILY_DM_REQUEST_LIMIT = 3
export const PRO_DAILY_DM_REQUEST_LIMIT = 15

export const MAX_PENDING_REQUEST_MESSAGES = 3
export const MAX_DM_BODY_LENGTH = 2000

export type DmMessageKind = 'TEXT' | 'IMAGE' | 'PET_CARD'
export type ParticipantStatus = 'ACTIVE' | 'REQUEST' | 'DECLINED'

export function buildDirectKey(userA: string, userB: string): string {
  const a = userA.trim()
  const b = userB.trim()
  if (!a || !b) {
    throw new HttpError(400, 'Valid recipient is required.', 'VALIDATION_ERROR')
  }
  if (a === b) {
    throw new HttpError(400, 'You cannot send a direct message to yourself.', 'SELF_DM_NOT_ALLOWED')
  }
  return a < b ? `${a}:${b}` : `${b}:${a}`
}

export function getDmPhotoLimit(plan: string | null | undefined): number {
  return isProPlan(plan) ? PRO_DM_PHOTO_LIMIT : FREE_DM_PHOTO_LIMIT
}

export function assertDmPhotoLimit(
  photoCount: number,
  plan: string | null | undefined,
): void {
  const maxAllowed = getDmPhotoLimit(plan)
  if (photoCount > maxAllowed) {
    if (isProPlan(plan)) {
      throw new HttpError(
        400,
        `You can attach up to ${PRO_DM_PHOTO_LIMIT} photos per message.`,
        'VALIDATION_ERROR',
      )
    }
    throw new HttpError(
      403,
      `Free plan includes ${FREE_DM_PHOTO_LIMIT} photo per message. Upgrade to PetDesk Plus to attach up to ${PRO_DM_PHOTO_LIMIT} photos at once.`,
      'UPGRADE_REQUIRED',
    )
  }
}

export function getDailyDmRequestLimit(plan: string | null | undefined): number {
  return isProPlan(plan) ? PRO_DAILY_DM_REQUEST_LIMIT : FREE_DAILY_DM_REQUEST_LIMIT
}

export function assertDailyDmRequestLimit(
  usedToday: number,
  plan: string | null | undefined,
): void {
  const limit = getDailyDmRequestLimit(plan)
  if (usedToday >= limit) {
    if (isProPlan(plan)) {
      throw new HttpError(
        429,
        `You've reached your daily limit of ${PRO_DAILY_DM_REQUEST_LIMIT} new message requests. Try again tomorrow.`,
        'REQUEST_LIMIT_REACHED',
      )
    }
    throw new HttpError(
      403,
      `Free plan includes up to ${FREE_DAILY_DM_REQUEST_LIMIT} new message requests per day. Upgrade to PetDesk Plus for up to ${PRO_DAILY_DM_REQUEST_LIMIT} requests/day.`,
      'UPGRADE_REQUIRED',
    )
  }
}

export function getUtcDayStart(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0))
}

export function buildMessagePreview(params: {
  kind: DmMessageKind
  body?: string | null
  imageCount?: number
  petName?: string | null
}): string {
  const cleanBody = params.body?.replace(/\s+/g, ' ').trim() ?? ''
  if (params.kind === 'PET_CARD') {
    const cardText = params.petName ? `Shared ${params.petName}'s pet card` : 'Shared a pet card'
    return cleanBody ? `${cardText}: ${cleanBody}`.slice(0, 120) : cardText
  }
  if (cleanBody) {
    return cleanBody.slice(0, 120)
  }
  const imgCount = params.imageCount ?? 0
  if (imgCount > 1) return `Sent ${imgCount} photos`
  if (imgCount === 1) return 'Sent a photo'
  return 'New message'
}
