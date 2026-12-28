import {
  formatReminderNotificationBody,
  formatReminderNotificationLabel,
} from './careRules.js'

export const NOTIFICATION_TYPES = [
  'WELCOME',
  'POST_LIKE',
  'COMMENT_LIKE',
  'POST_COMMENT',
  'COMMENT_REPLY',
  'NEW_FOLLOWER',
  'REMINDER_DUE',
  'PET_FAMILY_JOINED',
  'DIRECT_MESSAGE',
  'PLUS_ACTIVATED',
  'PLUS_EXPIRING',
  'PROMO',
  'GIFT',
  'DEAL',
  'NEWS',
] as const

export type NotificationType = (typeof NOTIFICATION_TYPES)[number]

export const BROADCAST_CATEGORIES = ['PROMO', 'GIFT', 'DEAL', 'NEWS'] as const
export type BroadcastCategory = (typeof BROADCAST_CATEGORIES)[number]

export const BROADCAST_AUDIENCES = [
  'TEST_SELF',
  'TEST_GROUP',
  'ALL_OPTED_IN',
  'INACTIVE_3D',
  'INACTIVE_7D',
] as const
export type BroadcastAudience = (typeof BROADCAST_AUDIENCES)[number]

export const MAX_BROADCAST_TEST_EMAILS = 50

export const BROADCAST_LOCALES = ['en', 'zh', 'ms'] as const
export type BroadcastLocale = (typeof BROADCAST_LOCALES)[number]

export interface BroadcastLocalizedCopy {
  title: string
  body: string
}

export type BroadcastTranslations = Partial<Record<'zh' | 'ms', BroadcastLocalizedCopy>>

export function normalizeBroadcastLocale(rawLocale: string | null | undefined): BroadcastLocale {
  const normalized = rawLocale?.trim().toLowerCase()
  if (normalized === 'zh') return 'zh'
  if (normalized === 'ms') return 'ms'
  return 'en'
}

export function resolveBroadcastCopyForLocale(
  fallback: BroadcastLocalizedCopy,
  translations: BroadcastTranslations | undefined,
  rawLocale: string | null | undefined,
): { locale: BroadcastLocale; title: string; body: string } {
  const locale = normalizeBroadcastLocale(rawLocale)
  if (locale === 'zh' || locale === 'ms') {
    const localized = translations?.[locale]
    const localizedTitle = localized?.title?.trim() ?? ''
    const localizedBody = localized?.body?.trim() ?? ''
    if (localizedTitle && localizedBody) {
      return {
        locale,
        title: localizedTitle,
        body: localizedBody,
      }
    }
  }
  return {
    locale: 'en',
    title: fallback.title.trim(),
    body: fallback.body.trim(),
  }
}

export const PUSH_PLATFORMS = ['web-ios', 'web-android', 'web-desktop', 'web'] as const
export type PushPlatform = (typeof PUSH_PLATFORMS)[number]

const INVALID_FCM_ERROR_CODES = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
])

export function normalizeEmailList(
  input: string | readonly string[] | undefined,
  maxCount = MAX_BROADCAST_TEST_EMAILS,
): string[] {
  if (!input) return []
  const rawTokens = Array.isArray(input)
    ? input.flatMap((entry) => String(entry).split(/[\s,;]+/))
    : String(input).split(/[\s,;]+/)

  const seen = new Set<string>()
  const result: string[] = []
  for (const token of rawTokens) {
    const clean = token.trim().toLowerCase()
    if (!clean || seen.has(clean)) continue
    seen.add(clean)
    result.push(clean)
    if (result.length >= maxCount) break
  }
  return result
}

export function parseBroadcastTestEmails(raw: string | undefined): string[] {
  return normalizeEmailList(raw, MAX_BROADCAST_TEST_EMAILS)
}

export function parseAdminEmails(raw: string | undefined): Set<string> {
  if (!raw) return new Set()
  return new Set(
    raw
      .split(',')
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean),
  )
}

export function isAdminEmail(email: string | null | undefined, rawAdminEmails = process.env.ADMIN_EMAILS): boolean {
  if (!email) return false
  const allowed = parseAdminEmails(rawAdminEmails)
  return allowed.has(email.trim().toLowerCase())
}

export function sanitizeTargetUrl(raw: string | null | undefined): string {
  const trimmed = raw?.trim()
  if (!trimmed) return '/feed'

  // Allow safe internal SPA routes (must start with single slash, not protocol-relative //)
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed
  }

  // Allow safe external https links (e.g., partner deal or gift claim link)
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol === 'https:') {
      return parsed.toString()
    }
  } catch {
    // Fall through to safe default
  }

  return '/feed'
}

export function isValidTargetUrl(raw: string): boolean {
  const trimmed = raw.trim()
  if (!trimmed) return false
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return true
  }
  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === 'https:'
  } catch {
    return false
  }
}

/**
 * FCM Webpush fcmOptions.link strictly requires an HTTPS URL.
 * Passing a relative path like "/calendar" causes FCM HTTP v1 to reject the entire message
 * with messaging/invalid-argument. Resolve relative paths against an HTTPS WEB_ORIGIN or omit.
 */
export function resolveWebpushLink(
  targetUrl: string | null | undefined,
  webOrigin?: string | null,
): string | undefined {
  const safe = sanitizeTargetUrl(targetUrl)
  if (/^https:\/\//i.test(safe)) {
    return safe
  }
  if (!webOrigin) return undefined

  const origins = webOrigin
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean)

  for (const origin of origins) {
    try {
      const base = new URL(origin)
      if (base.protocol === 'https:') {
        return new URL(safe, base.origin).href
      }
    } catch {
      // Ignore malformed origin entries
    }
  }

  return undefined
}

export function truncateSnippet(text: string | null | undefined, maxLen = 84): string {
  const normalized = (text ?? '').replace(/\s+/g, ' ').trim()
  if (!normalized) return ''
  if (normalized.length <= maxLen) return normalized
  return `${normalized.slice(0, Math.max(1, maxLen - 1)).trimEnd()}…`
}

export interface CommentNotificationTarget {
  userId: string
  type: 'POST_COMMENT' | 'COMMENT_REPLY'
}

export function resolveCommentNotificationTargets(params: {
  actorId: string
  postAuthorId: string
  replyToUserId: string | null
}): CommentNotificationTarget[] {
  const { actorId, postAuthorId, replyToUserId } = params
  const targets: CommentNotificationTarget[] = []
  const seen = new Set<string>()

  if (replyToUserId && replyToUserId !== actorId) {
    targets.push({ userId: replyToUserId, type: 'COMMENT_REPLY' })
    seen.add(replyToUserId)
  }

  if (postAuthorId !== actorId && !seen.has(postAuthorId)) {
    targets.push({
      userId: postAuthorId,
      type: replyToUserId ? 'POST_COMMENT' : 'POST_COMMENT',
    })
  }

  return targets
}

export function buildWelcomeNotification(displayName: string): {
  type: NotificationType
  title: string
  body: string
  targetUrl: string
} {
  const firstName = displayName.trim().split(/\s+/)[0] || 'Pet Parent'
  return {
    type: 'WELCOME',
    title: `Welcome to PetDesk, ${firstName}!`,
    body: 'Add PetDesk to your home screen and turn on phone alerts so you never miss replies, likes, care reminders, or exclusive pet deals.',
    targetUrl: '/feed',
  }
}

export function buildPostLikeNotification(actorName: string, postContent: string, postId: string): {
  type: NotificationType
  title: string
  body: string
  targetUrl: string
} {
  const snippet = truncateSnippet(postContent, 80)
  return {
    type: 'POST_LIKE',
    title: `${actorName} liked your post`,
    body: snippet ? `“${snippet}”` : 'Tap to view your post on PetDesk.',
    targetUrl: `/posts/${postId}`,
  }
}

export function buildCommentLikeNotification(
  actorName: string,
  commentContent: string,
  postId: string,
): {
  type: NotificationType
  title: string
  body: string
  targetUrl: string
} {
  const snippet = truncateSnippet(commentContent, 80)
  return {
    type: 'COMMENT_LIKE',
    title: `${actorName} liked your comment`,
    body: snippet ? `“${snippet}”` : 'Tap to view the discussion.',
    targetUrl: `/posts/${postId}`,
  }
}

export function buildCommentNotification(params: {
  type: 'POST_COMMENT' | 'COMMENT_REPLY'
  actorName: string
  commentContent: string
  postId: string
}): {
  type: NotificationType
  title: string
  body: string
  targetUrl: string
} {
  const snippet = truncateSnippet(params.commentContent, 96)
  const title =
    params.type === 'COMMENT_REPLY'
      ? `${params.actorName} replied to your comment`
      : `${params.actorName} commented on your post`
  return {
    type: params.type,
    title,
    body: snippet || 'Tap to read and reply.',
    targetUrl: `/posts/${params.postId}`,
  }
}

export function buildNewFollowerNotification(actorName: string, actorId: string): {
  type: NotificationType
  title: string
  body: string
  targetUrl: string
} {
  return {
    type: 'NEW_FOLLOWER',
    title: `${actorName} started following you`,
    body: 'Tap to check out their profile and pet stories.',
    targetUrl: `/users/${actorId}`,
  }
}

export function buildReminderDueNotification(params: {
  reminderTitle: string
  petName: string | null
  note: string | null
}): {
  type: NotificationType
  title: string
  body: string
  targetUrl: string
} {
  const snippet = truncateSnippet(params.note, 96)
  return {
    type: 'REMINDER_DUE',
    title: formatReminderNotificationLabel(params.reminderTitle, params.petName),
    body: formatReminderNotificationBody(params.reminderTitle, params.petName, snippet),
    targetUrl: '/calendar',
  }
}

export function chunkArray<T>(items: readonly T[], chunkSize: number): T[][] {
  if (chunkSize <= 0) throw new Error('chunkSize must be positive')
  const chunks: T[][] = []
  for (let i = 0; i < items.length; i += chunkSize) {
    chunks.push(items.slice(i, i + chunkSize))
  }
  return chunks
}

export function isInvalidFcmErrorCode(code: string | undefined): boolean {
  return Boolean(code && INVALID_FCM_ERROR_CODES.has(code))
}

export function getInactiveCutoffDate(
  audience: BroadcastAudience,
  now: Date = new Date(),
): Date | null {
  if (audience === 'INACTIVE_3D') {
    return new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000)
  }
  if (audience === 'INACTIVE_7D') {
    return new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
  }
  return null
}

export function isDeduplicatableType(type: NotificationType): boolean {
  return type === 'POST_LIKE' || type === 'COMMENT_LIKE' || type === 'NEW_FOLLOWER'
}
