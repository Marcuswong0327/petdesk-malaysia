export const FEEDBACK_CATEGORIES = ['BUG', 'IDEA', 'OTHER'] as const
export type FeedbackCategory = (typeof FEEDBACK_CATEGORIES)[number]

export const FEEDBACK_STATUSES = ['UNREAD', 'READ', 'ARCHIVED'] as const
export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number]

export const MAX_FEEDBACK_MESSAGE_LENGTH = 1000
export const FEEDBACK_RATE_LIMIT_MAX = 5
export const FEEDBACK_RATE_LIMIT_WINDOW_SEC = 600 // 10 minutes

export function normalizePagePath(raw?: string | null): string | null {
  if (!raw) return null
  const trimmed = raw.trim()
  if (!trimmed.startsWith('/')) return null
  const pathOnly = trimmed.split(/[?#]/)[0]?.trim() ?? ''
  if (!pathOnly.startsWith('/')) return null
  return pathOnly.slice(0, 120)
}

export function normalizeFeedbackLocale(raw?: string | null): string | null {
  if (!raw) return null
  const normalized = raw.trim().toLowerCase()
  if (normalized === 'en' || normalized === 'zh' || normalized === 'ms') {
    return normalized
  }
  return null
}

export function normalizeClientEnv(raw?: string | null): string | null {
  if (!raw) return null
  const trimmed = raw.trim()
  if (!trimmed) return null
  return trimmed.slice(0, 80)
}

export function validateFeedbackScreenshotKey(userId: string, objectKey: string): boolean {
  if (!userId || !objectKey) return false
  if (objectKey.length > 300 || objectKey.includes('..') || objectKey.includes('\\')) {
    return false
  }
  return objectKey.startsWith(`feedback/${userId}/`)
}

export interface FeedbackStatusPatch {
  status: FeedbackStatus
  readAt?: Date | null
  archivedAt: Date | null
}

export function buildFeedbackStatusPatch(
  nextStatus: FeedbackStatus,
  existingReadAt: Date | null,
  now: Date = new Date(),
): FeedbackStatusPatch {
  if (nextStatus === 'UNREAD') {
    return {
      status: 'UNREAD',
      readAt: null,
      archivedAt: null,
    }
  }
  if (nextStatus === 'READ') {
    return {
      status: 'READ',
      readAt: existingReadAt ?? now,
      archivedAt: null,
    }
  }
  return {
    status: 'ARCHIVED',
    readAt: existingReadAt ?? now,
    archivedAt: now,
  }
}
