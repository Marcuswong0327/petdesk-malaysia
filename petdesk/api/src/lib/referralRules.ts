export const CLIENT_ENVIRONMENTS = [
  'ios-safari-browser',
  'ios-pwa',
  'android-browser',
  'android-pwa',
  'desktop',
  'unsupported',
] as const

export type ClientEnvironment = (typeof CLIENT_ENVIRONMENTS)[number]

export const PUSH_PERMISSION_STATES = ['default', 'granted', 'denied', 'unsupported'] as const
export type PushPermissionState = (typeof PUSH_PERMISSION_STATES)[number]

const REFERRAL_CODE_REGEX = /^[A-Z0-9]{3,24}$/

export const REFERRAL_APPLY_WINDOW_HOURS = 24
export const REFERRAL_APPLY_WINDOW_MS = REFERRAL_APPLY_WINDOW_HOURS * 60 * 60 * 1000

/**
 * Returns true if the account is still within the new-account grace window
 * for manually applying a referral code after initial sign-up.
 */
export function isWithinReferralApplyWindow(
  accountCreatedAt: Date,
  now: Date = new Date(),
  windowMs: number = REFERRAL_APPLY_WINDOW_MS,
): boolean {
  return now.getTime() - accountCreatedAt.getTime() <= windowMs
}

export function normalizeReferralCode(raw: string | null | undefined): string {
  if (!raw) return ''
  return raw.replace(/\s+/g, '').trim().toUpperCase()
}

export function isValidReferralCodeFormat(raw: string | null | undefined): boolean {
  const normalized = normalizeReferralCode(raw)
  return REFERRAL_CODE_REGEX.test(normalized)
}

/**
 * Extracts a short, readable uppercase ASCII prefix (up to 5 letters) from
 * the user's display name (first word) or email local part, falling back to 'PET'.
 */
export function deriveReferralPrefix(
  displayName: string | null | undefined,
  email: string | null | undefined,
): string {
  const firstWord = (displayName ?? '').trim().split(/\s+/)[0] ?? ''
  const nameLetters = firstWord.toUpperCase().replace(/[^A-Z]/g, '')
  if (nameLetters.length >= 2) {
    return nameLetters.slice(0, 5)
  }

  const emailLocal = (email ?? '').trim().split('@')[0] ?? ''
  const emailLetters = emailLocal.toUpperCase().replace(/[^A-Z]/g, '')
  if (emailLetters.length >= 2) {
    return emailLetters.slice(0, 5)
  }

  if (nameLetters.length === 1) return `${nameLetters}PET`.slice(0, 4)
  if (emailLetters.length === 1) return `${emailLetters}PET`.slice(0, 4)
  return 'PET'
}

export function formatReferralCode(prefix: string, sequenceNumber: number): string {
  const cleanPrefix = prefix.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) || 'PET'
  const num = Math.max(100, Math.floor(sequenceNumber))
  return `${cleanPrefix}${num}`
}

export interface ReferralQualificationFlags {
  addedToHomeScreen: boolean
  notificationsOn: boolean
  createdPet: boolean
  sharedPost: boolean
  commentedPost: boolean
  likedPost: boolean
}

/**
 * Counts how many of the 5 starter kit onboarding tasks a user has completed:
 * 1) Added to Home Screen (PWA standalone)
 * 2) Notifications enabled (push permission granted / device registered)
 * 3) Created at least one pet
 * 4) Shared at least one non-deleted community post (text, photo, or both)
 * 5) Commented on AND liked a non-deleted community post
 */
export function countCompletedOnboardingTasks(flags: ReferralQualificationFlags): number {
  let count = 0
  if (flags.addedToHomeScreen) count += 1
  if (flags.notificationsOn) count += 1
  if (flags.createdPet) count += 1
  if (flags.sharedPost) count += 1
  if (flags.commentedPost && flags.likedPost) count += 1
  return count
}

/**
 * Referral qualification requires all five starter kit onboarding tasks.
 */
export function isReferredUserQualified(flags: ReferralQualificationFlags): boolean {
  return countCompletedOnboardingTasks(flags) === 5
}

/**
 * Escapes a single CSV cell per RFC 4180 and neutralizes spreadsheet formula injection.
 */
export function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return ''
  let str = String(value)
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

export function buildCsvDocument(
  headers: readonly string[],
  rows: ReadonlyArray<ReadonlyArray<string | number | boolean | null | undefined>>,
): string {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ]
  return `${lines.join('\r\n')}\r\n`
}
