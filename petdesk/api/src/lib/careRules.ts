import { HttpError } from './errors.js'

export const BUILT_IN_LOG_TYPES = [
  { key: 'deworming', label: 'Deworming', iconKey: 'shield-alert', color: '#F5842B' },
  { key: 'flea', label: 'Flea', iconKey: 'bug', color: '#DF711B' },
  { key: 'food', label: 'Food', iconKey: 'utensils', color: '#52B2AA' },
  { key: 'feces', label: 'Feces', iconKey: 'alert-triangle', color: '#B8743B' },
  { key: 'tick', label: 'Tick', iconKey: 'bug-off', color: '#D9534F' },
  { key: 'vomit', label: 'Vomit', iconKey: 'droplet', color: '#EA6A2A' },
  { key: 'urine', label: 'Urine', iconKey: 'droplets', color: '#C99214' },
  { key: 'grooming', label: 'Grooming', iconKey: 'sparkles', color: '#F5842B' },
  { key: 'walk', label: 'Walk', iconKey: 'footprints', color: '#66C5BD' },
  { key: 'nails', label: 'Nails', iconKey: 'scissors', color: '#8A796E' },
] as const

export const BUILT_IN_LOG_KEY_MAP = new Map<string, string>(
  BUILT_IN_LOG_TYPES.map((t) => [t.key, t.label]),
)

export const REMINDER_CATEGORIES = [
  'weight',
  'vaccine',
  'appointment',
  'medication',
] as const

export type ReminderCategory = (typeof REMINDER_CATEGORIES)[number]

export const REPEAT_INTERVALS = [
  'DAILY',
  'WEEKLY',
  'BIWEEKLY',
  'MONTHLY',
  'QUARTERLY',
  'YEARLY',
] as const

export type RepeatInterval = (typeof REPEAT_INTERVALS)[number]

export const FREE_LOG_IMAGE_LIMIT = 1
export const PRO_LOG_IMAGE_LIMIT = 4

export const FREE_PET_LIMIT = 2
export const PRO_PET_LIMIT = 15

export const FREE_CUSTOM_LOG_TYPE_LIMIT = 3
export const PRO_CUSTOM_LOG_TYPE_LIMIT = 30

function isProTier(plan: string | null | undefined): boolean {
  const normalized = (plan ?? 'FREE').trim().toUpperCase()
  return normalized === 'PRO' || normalized === 'PLUS'
}

export function getPetProfileLimit(plan: string | null | undefined): number {
  return isProTier(plan) ? PRO_PET_LIMIT : FREE_PET_LIMIT
}

export function assertPetProfileLimit(
  ownedPetCount: number,
  plan: string | null | undefined,
): void {
  const limit = getPetProfileLimit(plan)
  if (ownedPetCount >= limit) {
    if (isProTier(plan)) {
      throw new HttpError(
        400,
        `You can create up to ${PRO_PET_LIMIT} pet profiles per account.`,
        'PET_LIMIT_REACHED',
      )
    }
    throw new HttpError(
      403,
      `Free plan includes up to ${FREE_PET_LIMIT} pet profiles. Upgrade to PetDesk Plus to add up to ${PRO_PET_LIMIT} pets.`,
      'UPGRADE_REQUIRED',
    )
  }
}

export function getCustomLogTypeLimit(plan: string | null | undefined): number {
  return isProTier(plan) ? PRO_CUSTOM_LOG_TYPE_LIMIT : FREE_CUSTOM_LOG_TYPE_LIMIT
}

export function assertCustomLogTypeLimit(
  currentCustomTypeCount: number,
  plan: string | null | undefined,
): void {
  const limit = getCustomLogTypeLimit(plan)
  if (currentCustomTypeCount >= limit) {
    if (isProTier(plan)) {
      throw new HttpError(
        400,
        `You can create up to ${PRO_CUSTOM_LOG_TYPE_LIMIT} custom log categories.`,
        'CUSTOM_TYPE_LIMIT_REACHED',
      )
    }
    throw new HttpError(
      403,
      `Free plan includes up to ${FREE_CUSTOM_LOG_TYPE_LIMIT} custom log categories. Upgrade to PetDesk Plus to create up to ${PRO_CUSTOM_LOG_TYPE_LIMIT} custom categories.`,
      'UPGRADE_REQUIRED',
    )
  }
}

export function assertCareLogImageLimit(imageCount: number, plan: string): void {
  const maxAllowed = isProTier(plan) ? PRO_LOG_IMAGE_LIMIT : FREE_LOG_IMAGE_LIMIT
  if (imageCount > maxAllowed) {
    throw new HttpError(
      403,
      isProTier(plan)
        ? `You can attach up to ${PRO_LOG_IMAGE_LIMIT} images per care log.`
        : 'Free plan includes 1 photo per care log. Upgrade to PetDesk Plus to attach up to 4 photos.',
      'UPGRADE_REQUIRED',
    )
  }
}

export function computeNextReminderDueAt(dueAt: Date, interval: RepeatInterval): Date {
  const next = new Date(dueAt.getTime())
  switch (interval) {
    case 'DAILY':
      next.setUTCDate(next.getUTCDate() + 1)
      break
    case 'WEEKLY':
      next.setUTCDate(next.getUTCDate() + 7)
      break
    case 'BIWEEKLY':
      next.setUTCDate(next.getUTCDate() + 14)
      break
    case 'MONTHLY':
      next.setUTCMonth(next.getUTCMonth() + 1)
      break
    case 'QUARTERLY':
      next.setUTCMonth(next.getUTCMonth() + 3)
      break
    case 'YEARLY':
      next.setUTCFullYear(next.getUTCFullYear() + 1)
      break
  }
  return next
}

export function formatReminderNotificationLabel(title: string, petName?: string | null): string {
  const cleanTitle = title.trim()
  const cleanPet = petName?.trim()
  return cleanPet ? `${cleanTitle} - ${cleanPet}` : cleanTitle
}

export function formatReminderNotificationBody(
  title: string,
  petName?: string | null,
  note?: string | null,
): string {
  const cleanNote = note?.replace(/\s+/g, ' ').trim()
  const cleanTitle = title.trim()
  const lead = cleanNote || cleanTitle
  const cleanPet = petName?.trim()
  return cleanPet ? `${lead} - ${cleanPet}` : lead
}
