import type { Prisma } from '@prisma/client'
import { prisma } from '../lib/prisma.js'
import { HttpError } from '../lib/errors.js'
import { sendMulticastPush } from '../lib/firebaseAdmin.js'
import {
  buildPlusExpiringNotification,
  getDaysRemaining,
  PLUS_EXPIRY_REMINDER_LEAD_MS,
} from '../lib/billingRules.js'
import {
  buildReminderDueNotification,
  chunkArray,
  getInactiveCutoffDate,
  isDeduplicatableType,
  normalizeBroadcastLocale,
  normalizeEmailList,
  parseBroadcastTestEmails,
  resolveBroadcastCopyForLocale,
  sanitizeTargetUrl,
  type BroadcastAudience,
  type BroadcastCategory,
  type BroadcastLocale,
  type BroadcastTranslations,
  type NotificationType,
} from '../lib/notificationRules.js'

export interface CreateNotificationInput {
  userId: string
  actorId?: string | null
  type: NotificationType
  title: string
  body: string
  targetUrl?: string
  imageUrl?: string | null
}

interface RecipientPreferenceRow {
  id: string
  notifyLikes: boolean
  notifyReplies: boolean
  notifyFollows: boolean
  notifyReminders: boolean
  notifyMessages: boolean
  notifyPromotions: boolean
}

function isTypeAllowedByPreference(type: NotificationType, prefs: RecipientPreferenceRow): boolean {
  switch (type) {
    case 'WELCOME':
    case 'PET_FAMILY_JOINED':
    case 'PLUS_ACTIVATED':
    case 'PLUS_EXPIRING':
      return true
    case 'POST_LIKE':
    case 'COMMENT_LIKE':
      return prefs.notifyLikes
    case 'POST_COMMENT':
    case 'COMMENT_REPLY':
      return prefs.notifyReplies
    case 'NEW_FOLLOWER':
      return prefs.notifyFollows
    case 'REMINDER_DUE':
      return prefs.notifyReminders
    case 'DIRECT_MESSAGE':
      return prefs.notifyMessages
    case 'PROMO':
    case 'GIFT':
    case 'DEAL':
    case 'NEWS':
      return prefs.notifyPromotions
    default:
      return true
  }
}

async function pruneInvalidPushTokens(invalidTokens: string[]): Promise<void> {
  if (invalidTokens.length === 0) return
  try {
    await prisma.pushDevice.deleteMany({
      where: { token: { in: invalidTokens } },
    })
  } catch (err) {
    if (process.env.NODE_ENV !== 'test') {
      console.warn('[petdesk-api] failed to prune invalid push tokens:', err)
    }
  }
}

export async function createAndPushNotifications(
  inputs: CreateNotificationInput[],
): Promise<Array<{ id: string; userId: string }>> {
  if (inputs.length === 0) return []

  const recipientIds = Array.from(new Set(inputs.map((i) => i.userId)))
  const prefRows = await prisma.user.findMany({
    where: { id: { in: recipientIds } },
    select: {
      id: true,
      notifyLikes: true,
      notifyReplies: true,
      notifyFollows: true,
      notifyReminders: true,
      notifyMessages: true,
      notifyPromotions: true,
    },
  })
  const prefsById = new Map(prefRows.map((row) => [row.id, row]))

  const eligible = inputs.filter((item) => {
    if (item.actorId && item.actorId === item.userId) return false
    const prefs = prefsById.get(item.userId)
    if (!prefs) return false
    return isTypeAllowedByPreference(item.type, prefs)
  })

  if (eligible.length === 0) return []

  // Deduplicate rapid like/follow toggle spam within a 15-minute window
  const dedupeWindowStart = new Date(Date.now() - 15 * 60 * 1000)
  const dedupeCandidates = eligible.filter((item) => isDeduplicatableType(item.type) && item.actorId)
  const existingDedupeKeys = new Set<string>()

  if (dedupeCandidates.length > 0) {
    const existingRows = await prisma.notification.findMany({
      where: {
        createdAt: { gte: dedupeWindowStart },
        OR: dedupeCandidates.map((item) => ({
          userId: item.userId,
          actorId: item.actorId ?? null,
          type: item.type,
          targetUrl: sanitizeTargetUrl(item.targetUrl),
        })),
      },
      select: { userId: true, actorId: true, type: true, targetUrl: true },
    })
    for (const row of existingRows) {
      existingDedupeKeys.add(`${row.userId}|${row.actorId ?? ''}|${row.type}|${row.targetUrl}`)
    }
  }

  const toCreate = eligible.filter((item) => {
    if (!isDeduplicatableType(item.type) || !item.actorId) return true
    const key = `${item.userId}|${item.actorId}|${item.type}|${sanitizeTargetUrl(item.targetUrl)}`
    if (existingDedupeKeys.has(key)) return false
    existingDedupeKeys.add(key)
    return true
  })

  if (toCreate.length === 0) return []

  const created = await prisma.$transaction(async (tx) => {
    const results: Array<{
      id: string
      userId: string
      type: string
      title: string
      body: string
      targetUrl: string
      imageUrl: string | null
    }> = []

    for (const item of toCreate) {
      const row = await tx.notification.create({
        data: {
          userId: item.userId,
          actorId: item.actorId ?? null,
          type: item.type,
          title: item.title,
          body: item.body,
          targetUrl: sanitizeTargetUrl(item.targetUrl),
          imageUrl: item.imageUrl ?? null,
        },
        select: {
          id: true,
          userId: true,
          type: true,
          title: true,
          body: true,
          targetUrl: true,
          imageUrl: true,
        },
      })
      results.push(row)
    }

    return results
  })

  // Post-commit FCM push dispatch (never inside DB transaction)
  const createdUserIds = Array.from(new Set(created.map((c) => c.userId)))
  const [devices, unreadGroups] = await Promise.all([
    prisma.pushDevice.findMany({
      where: { userId: { in: createdUserIds } },
      select: { userId: true, token: true },
    }),
    prisma.notification.groupBy({
      by: ['userId'],
      where: { userId: { in: createdUserIds }, readAt: null },
      _count: { _all: true },
    }),
  ])

  const tokensByUser = new Map<string, string[]>()
  for (const d of devices) {
    const list = tokensByUser.get(d.userId) ?? []
    list.push(d.token)
    tokensByUser.set(d.userId, list)
  }

  const unreadByUser = new Map<string, number>()
  for (const g of unreadGroups) {
    unreadByUser.set(g.userId, g._count._all)
  }

  const allInvalidTokens: string[] = []
  for (const notif of created) {
    const tokens = tokensByUser.get(notif.userId)
    if (!tokens || tokens.length === 0) continue
    const pushRes = await sendMulticastPush(tokens, {
      title: notif.title,
      body: notif.body,
      targetUrl: notif.targetUrl,
      type: notif.type,
      notificationId: notif.id,
      imageUrl: notif.imageUrl,
      unreadCount: unreadByUser.get(notif.userId),
    })
    allInvalidTokens.push(...pushRes.invalidTokens)
  }

  await pruneInvalidPushTokens(allInvalidTokens)
  return created.map((c) => ({ id: c.id, userId: c.userId }))
}

export function resolveTestGroupEmails(
  explicitEmails?: readonly string[],
  envFallback: string | undefined = process.env.BROADCAST_TEST_EMAILS,
): string[] {
  const explicit = normalizeEmailList(explicitEmails)
  if (explicit.length > 0) return explicit
  return parseBroadcastTestEmails(envFallback)
}

export function buildBroadcastAudienceWhere(
  audience: BroadcastAudience,
  adminUserId: string,
  now: Date = new Date(),
  testEmails?: readonly string[],
): Prisma.UserWhereInput {
  if (audience === 'TEST_SELF') {
    return { id: adminUserId }
  }

  if (audience === 'TEST_GROUP') {
    const resolvedEmails = resolveTestGroupEmails(testEmails)
    if (resolvedEmails.length === 0) {
      return { id: { in: [] } }
    }
    return {
      OR: resolvedEmails.map((email) => ({
        email: { equals: email, mode: 'insensitive' },
      })),
    }
  }

  const cutoff = getInactiveCutoffDate(audience, now)
  if (cutoff) {
    return {
      notifyPromotions: true,
      OR: [
        { lastActiveAt: { lte: cutoff } },
        { lastActiveAt: null, createdAt: { lte: cutoff } },
      ],
    }
  }

  return { notifyPromotions: true }
}

export interface BroadcastLocaleBreakdown {
  en: number
  zh: number
  ms: number
}

export async function previewBroadcastAudience(
  audience: BroadcastAudience,
  adminUserId: string,
  testEmails?: readonly string[],
): Promise<{
  userCount: number
  pushDeviceCount: number
  localeBreakdown: BroadcastLocaleBreakdown
  unmatchedEmails: string[]
}> {
  const where = buildBroadcastAudienceWhere(audience, adminUserId, new Date(), testEmails)
  const resolvedTestEmails = audience === 'TEST_GROUP' ? resolveTestGroupEmails(testEmails) : []

  const [userCount, pushDeviceCount, localeGroups, matchedEmailRows] = await Promise.all([
    prisma.user.count({ where }),
    prisma.pushDevice.count({ where: { user: where } }),
    prisma.user.groupBy({
      by: ['locale'],
      where,
      _count: { _all: true },
    }),
    audience === 'TEST_GROUP' && resolvedTestEmails.length > 0
      ? prisma.user.findMany({ where, select: { email: true } })
      : Promise.resolve([]),
  ])

  const localeBreakdown: BroadcastLocaleBreakdown = { en: 0, zh: 0, ms: 0 }
  for (const group of localeGroups) {
    const key = normalizeBroadcastLocale(group.locale)
    localeBreakdown[key] += group._count._all
  }

  let unmatchedEmails: string[] = []
  if (audience === 'TEST_GROUP' && resolvedTestEmails.length > 0) {
    const matchedSet = new Set(
      matchedEmailRows
        .map((row) => row.email?.trim().toLowerCase())
        .filter((val): val is string => Boolean(val)),
    )
    unmatchedEmails = resolvedTestEmails.filter((email) => !matchedSet.has(email))
  }

  return { userCount, pushDeviceCount, localeBreakdown, unmatchedEmails }
}

export interface SendManualBroadcastParams {
  createdById: string
  category: BroadcastCategory
  title: string
  body: string
  translations?: BroadcastTranslations
  testLocale?: BroadcastLocale
  testEmails?: string[]
  targetUrl: string
  imageUrl?: string | null
  audience: BroadcastAudience
}

export async function sendManualBroadcast(params: SendManualBroadcastParams) {
  const safeTargetUrl = sanitizeTargetUrl(params.targetUrl)
  const where = buildBroadcastAudienceWhere(
    params.audience,
    params.createdById,
    new Date(),
    params.testEmails,
  )

  const recipientRows = await prisma.user.findMany({
    where,
    select: { id: true, locale: true },
  })

  if (params.audience === 'TEST_GROUP' && recipientRows.length === 0) {
    throw new HttpError(
      400,
      'No PetDesk accounts matched the provided beta/test emails.',
      'VALIDATION_ERROR',
    )
  }

  const fallbackCopy = { title: params.title, body: params.body }
  const resolvedRecipients = recipientRows.map((u) => {
    const targetLocale =
      params.audience === 'TEST_SELF' && params.testLocale ? params.testLocale : u.locale
    const resolved = resolveBroadcastCopyForLocale(fallbackCopy, params.translations, targetLocale)
    return {
      userId: u.id,
      locale: resolved.locale,
      title: resolved.title,
      body: resolved.body,
    }
  })

  const campaign = await prisma.$transaction(async (tx) => {
    const createdCampaign = await tx.broadcastCampaign.create({
      data: {
        createdById: params.createdById,
        category: params.category,
        title: params.title,
        body: params.body,
        targetUrl: safeTargetUrl,
        imageUrl: params.imageUrl ?? null,
        audience: params.audience,
        recipientCount: resolvedRecipients.length,
      },
      select: {
        id: true,
        category: true,
        title: true,
        body: true,
        targetUrl: true,
        imageUrl: true,
        audience: true,
        recipientCount: true,
        pushAttemptedCount: true,
        pushSentCount: true,
        pushFailedCount: true,
        createdAt: true,
      },
    })

    for (const batch of chunkArray(resolvedRecipients, 500)) {
      await tx.notification.createMany({
        data: batch.map((recipient) => ({
          userId: recipient.userId,
          actorId: null,
          broadcastId: createdCampaign.id,
          type: params.category,
          title: recipient.title,
          body: recipient.body,
          targetUrl: safeTargetUrl,
          imageUrl: params.imageUrl ?? null,
        })),
      })
    }

    return createdCampaign
  })

  // Post-commit multicast push dispatch grouped by effective locale (at most 3 batches: en/zh/ms)
  let pushAttemptedCount = 0
  let pushSentCount = 0
  let pushFailedCount = 0
  const allInvalidTokens: string[] = []

  if (resolvedRecipients.length > 0) {
    const buckets = new Map<
      BroadcastLocale,
      { title: string; body: string; userIds: string[] }
    >()
    for (const recipient of resolvedRecipients) {
      const existing = buckets.get(recipient.locale)
      if (existing) {
        existing.userIds.push(recipient.userId)
      } else {
        buckets.set(recipient.locale, {
          title: recipient.title,
          body: recipient.body,
          userIds: [recipient.userId],
        })
      }
    }

    for (const bucket of buckets.values()) {
      const deviceTokens: string[] = []
      for (const userBatch of chunkArray(bucket.userIds, 500)) {
        const devices = await prisma.pushDevice.findMany({
          where: { userId: { in: userBatch } },
          select: { token: true },
        })
        for (const d of devices) {
          deviceTokens.push(d.token)
        }
      }

      if (deviceTokens.length > 0) {
        const pushResult = await sendMulticastPush(deviceTokens, {
          title: bucket.title,
          body: bucket.body,
          targetUrl: safeTargetUrl,
          type: params.category,
          notificationId: campaign.id,
          imageUrl: params.imageUrl ?? null,
        })

        pushAttemptedCount += pushResult.attempted
        pushSentCount += pushResult.sent
        pushFailedCount += pushResult.failed
        allInvalidTokens.push(...pushResult.invalidTokens)
      }
    }

    await pruneInvalidPushTokens(allInvalidTokens)
  }

  const updatedCampaign = await prisma.broadcastCampaign.update({
    where: { id: campaign.id },
    data: {
      pushAttemptedCount,
      pushSentCount,
      pushFailedCount,
    },
    select: {
      id: true,
      category: true,
      title: true,
      body: true,
      targetUrl: true,
      imageUrl: true,
      audience: true,
      recipientCount: true,
      pushAttemptedCount: true,
      pushSentCount: true,
      pushFailedCount: true,
      createdAt: true,
    },
  })

  return updatedCampaign
}

export interface DispatchDueRemindersResult {
  claimedCount: number
  notifiedCount: number
  pushAttemptedCount: number
  pushSentCount: number
}

export async function dispatchDueReminders(now: Date = new Date()): Promise<DispatchDueRemindersResult> {
  const candidates = await prisma.reminder.findMany({
    where: {
      dueAt: { lte: now },
      completedAt: null,
      deletedAt: null,
      notifiedAt: null,
    },
    select: {
      id: true,
      userId: true,
      petId: true,
      title: true,
      note: true,
      pet: {
        select: {
          name: true,
          userId: true,
        },
      },
    },
    orderBy: { dueAt: 'asc' },
    take: 200,
  })

  if (candidates.length === 0) {
    return { claimedCount: 0, notifiedCount: 0, pushAttemptedCount: 0, pushSentCount: 0 }
  }

  // Batch-load co-parent memberships and notification preferences (max 1-level queries, no N+1)
  const candidatePetIds = Array.from(
    new Set(candidates.map((r) => r.petId).filter((id): id is string => Boolean(id))),
  )
  const petMembers =
    candidatePetIds.length > 0
      ? await prisma.petMember.findMany({
          where: { petId: { in: candidatePetIds } },
          select: { petId: true, userId: true },
        })
      : []

  const memberIdsByPet = new Map<string, string[]>()
  for (const m of petMembers) {
    const list = memberIdsByPet.get(m.petId) ?? []
    list.push(m.userId)
    memberIdsByPet.set(m.petId, list)
  }

  const allPotentialRecipientIds = new Set<string>()
  for (const r of candidates) {
    allPotentialRecipientIds.add(r.userId)
    if (r.pet?.userId) allPotentialRecipientIds.add(r.pet.userId)
    if (r.petId) {
      for (const memberId of memberIdsByPet.get(r.petId) ?? []) {
        allPotentialRecipientIds.add(memberId)
      }
    }
  }

  const recipientRows = await prisma.user.findMany({
    where: { id: { in: Array.from(allPotentialRecipientIds) } },
    select: { id: true, notifyReminders: true },
  })
  const allowReminderByUser = new Map(recipientRows.map((u) => [u.id, u.notifyReminders]))

  const claimedNotifications = await prisma.$transaction(async (tx) => {
    let claimedCount = 0
    const created: Array<{
      id: string
      userId: string
      title: string
      body: string
      targetUrl: string
      type: string
    }> = []

    for (const r of candidates) {
      const claim = await tx.reminder.updateMany({
        where: {
          id: r.id,
          notifiedAt: null,
          completedAt: null,
          deletedAt: null,
        },
        data: { notifiedAt: now },
      })
      if (claim.count !== 1) continue
      claimedCount += 1

      const recipientSet = new Set<string>([r.userId])
      if (r.pet?.userId) recipientSet.add(r.pet.userId)
      if (r.petId) {
        for (const memberId of memberIdsByPet.get(r.petId) ?? []) {
          recipientSet.add(memberId)
        }
      }

      const eligibleUserIds = Array.from(recipientSet).filter(
        (recipientId) => allowReminderByUser.get(recipientId) === true,
      )

      if (eligibleUserIds.length === 0) continue

      const copy = buildReminderDueNotification({
        reminderTitle: r.title,
        petName: r.pet?.name ?? null,
        note: r.note,
      })

      for (const recipientId of eligibleUserIds) {
        const row = await tx.notification.create({
          data: {
            userId: recipientId,
            actorId: null,
            type: copy.type,
            title: copy.title,
            body: copy.body,
            targetUrl: copy.targetUrl,
          },
          select: {
            id: true,
            userId: true,
            title: true,
            body: true,
            targetUrl: true,
            type: true,
          },
        })
        created.push(row)
      }
    }

    return { claimedCount, created }
  })

  // Post-commit FCM push dispatch
  let pushAttemptedCount = 0
  let pushSentCount = 0
  const invalidTokens: string[] = []

  if (claimedNotifications.created.length > 0) {
    const userIds = Array.from(new Set(claimedNotifications.created.map((n) => n.userId)))
    const [devices, unreadGroups] = await Promise.all([
      prisma.pushDevice.findMany({
        where: { userId: { in: userIds } },
        select: { userId: true, token: true },
      }),
      prisma.notification.groupBy({
        by: ['userId'],
        where: { userId: { in: userIds }, readAt: null },
        _count: { _all: true },
      }),
    ])

    const tokensByUser = new Map<string, string[]>()
    for (const d of devices) {
      const list = tokensByUser.get(d.userId) ?? []
      list.push(d.token)
      tokensByUser.set(d.userId, list)
    }

    const unreadByUser = new Map<string, number>()
    for (const g of unreadGroups) {
      unreadByUser.set(g.userId, g._count._all)
    }

    for (const notif of claimedNotifications.created) {
      const tokens = tokensByUser.get(notif.userId)
      if (!tokens || tokens.length === 0) continue
      const pushRes = await sendMulticastPush(tokens, {
        title: notif.title,
        body: notif.body,
        targetUrl: notif.targetUrl,
        type: notif.type,
        notificationId: notif.id,
        unreadCount: unreadByUser.get(notif.userId),
      })
      pushAttemptedCount += pushRes.attempted
      pushSentCount += pushRes.sent
      invalidTokens.push(...pushRes.invalidTokens)
    }

    await pruneInvalidPushTokens(invalidTokens)
  }

  return {
    claimedCount: claimedNotifications.claimedCount,
    notifiedCount: claimedNotifications.created.length,
    pushAttemptedCount,
    pushSentCount,
  }
}

/**
 * Atomically claims active PetDesk Plus users expiring within 3 days who have not yet
 * been reminded for their current `planExpiresAt` cycle, creates localized in-app
 * notifications, and dispatches FCM push notifications post-commit.
 */
export async function dispatchExpiringPlusReminders(now: Date = new Date()): Promise<{
  claimedCount: number
  notifiedCount: number
  pushAttemptedCount: number
  pushSentCount: number
}> {
  const windowEnd = new Date(now.getTime() + PLUS_EXPIRY_REMINDER_LEAD_MS)

  const claimed = await prisma.$transaction(async (tx) => {
    const users = await tx.$queryRaw<
      Array<{ id: string; locale: string; plan_expires_at: Date }>
    >`
      SELECT id, locale, plan_expires_at
      FROM "users"
      WHERE UPPER(plan) IN ('PLUS', 'PRO')
        AND plan_expires_at IS NOT NULL
        AND plan_expires_at > ${now}
        AND plan_expires_at <= ${windowEnd}
        AND (
          plan_expiry_reminder_sent_for IS NULL
          OR plan_expiry_reminder_sent_for < plan_expires_at
        )
      ORDER BY plan_expires_at ASC
      LIMIT 50
      FOR UPDATE SKIP LOCKED
    `

    if (users.length === 0) {
      return [] as Array<{
        id: string
        userId: string
        type: string
        title: string
        body: string
        targetUrl: string
      }>
    }

    const created: Array<{
      id: string
      userId: string
      type: string
      title: string
      body: string
      targetUrl: string
    }> = []

    for (const user of users) {
      const daysLeft = getDaysRemaining(user.plan_expires_at, now) ?? 1
      const copy = buildPlusExpiringNotification(user.locale, daysLeft, user.plan_expires_at)

      await tx.user.update({
        where: { id: user.id },
        data: { planExpiryReminderSentFor: user.plan_expires_at },
        select: { id: true },
      })

      const notif = await tx.notification.create({
        data: {
          userId: user.id,
          actorId: null,
          type: 'PLUS_EXPIRING',
          title: copy.title,
          body: copy.body,
          targetUrl: copy.targetUrl,
        },
        select: {
          id: true,
          userId: true,
          type: true,
          title: true,
          body: true,
          targetUrl: true,
        },
      })
      created.push(notif)
    }

    return created
  })

  // Post-commit FCM push dispatch (strictly outside $transaction per AGENTS.md Section 2.3)
  let pushAttemptedCount = 0
  let pushSentCount = 0

  if (claimed.length > 0) {
    const userIds = claimed.map((c) => c.userId)
    const [devices, unreadGroups] = await Promise.all([
      prisma.pushDevice.findMany({
        where: { userId: { in: userIds } },
        select: { userId: true, token: true },
      }),
      prisma.notification.groupBy({
        by: ['userId'],
        where: { userId: { in: userIds }, readAt: null },
        _count: { _all: true },
      }),
    ])

    const tokensByUser = new Map<string, string[]>()
    for (const d of devices) {
      const list = tokensByUser.get(d.userId) ?? []
      list.push(d.token)
      tokensByUser.set(d.userId, list)
    }

    const unreadByUser = new Map<string, number>()
    for (const g of unreadGroups) {
      unreadByUser.set(g.userId, g._count._all)
    }

    const invalidTokens: string[] = []
    for (const notif of claimed) {
      const tokens = tokensByUser.get(notif.userId)
      if (!tokens || tokens.length === 0) continue
      const pushRes = await sendMulticastPush(tokens, {
        title: notif.title,
        body: notif.body,
        targetUrl: notif.targetUrl,
        type: notif.type,
        notificationId: notif.id,
        unreadCount: unreadByUser.get(notif.userId),
      })
      pushAttemptedCount += pushRes.attempted
      pushSentCount += pushRes.sent
      invalidTokens.push(...pushRes.invalidTokens)
    }

    await pruneInvalidPushTokens(invalidTokens)
  }

  return {
    claimedCount: claimed.length,
    notifiedCount: claimed.length,
    pushAttemptedCount,
    pushSentCount,
  }
}

const PLUS_EXPIRY_CHECK_INTERVAL_MS = 5 * 60 * 1000

export function startReminderScheduler(intervalMs: number): () => void {
  let running = false
  let lastPlusExpiryCheckAt = 0

  const tick = async () => {
    if (running) return
    running = true
    try {
      const result = await dispatchDueReminders()
      if (result.notifiedCount > 0) {
        console.log(
          `[petdesk-api] dispatched ${result.notifiedCount} due reminder notification(s) (${result.pushSentCount}/${result.pushAttemptedCount} pushes sent)`,
        )
      }

      const nowMs = Date.now()
      if (nowMs - lastPlusExpiryCheckAt >= PLUS_EXPIRY_CHECK_INTERVAL_MS) {
        lastPlusExpiryCheckAt = nowMs
        const plusResult = await dispatchExpiringPlusReminders(new Date(nowMs))
        if (plusResult.notifiedCount > 0) {
          console.log(
            `[petdesk-api] dispatched ${plusResult.notifiedCount} PetDesk Plus 3-day expiry reminder(s) (${plusResult.pushSentCount}/${plusResult.pushAttemptedCount} pushes sent)`,
          )
        }
      }
    } catch (err) {
      console.warn(
        '[petdesk-api] reminder scheduler tick failed:',
        err instanceof Error ? err.message : err,
      )
    } finally {
      running = false
    }
  }

  void tick()
  const timer = setInterval(() => {
    void tick()
  }, intervalMs)
  timer.unref?.()

  return () => {
    clearInterval(timer)
  }
}

export interface PushDirectMessageInput {
  recipientId: string
  senderName: string
  conversationId: string
  messageId: string
  preview: string
  isRequest?: boolean
}

export async function pushDirectMessageNotification(
  input: PushDirectMessageInput,
): Promise<void> {
  const recipient = await prisma.user.findUnique({
    where: { id: input.recipientId },
    select: { id: true, notifyMessages: true },
  })
  if (!recipient || !recipient.notifyMessages) return

  const devices = await prisma.pushDevice.findMany({
    where: { userId: input.recipientId },
    select: { token: true },
  })
  if (devices.length === 0) return

  const title = input.isRequest
    ? `New message request from ${input.senderName}`
    : input.senderName
  const pushRes = await sendMulticastPush(
    devices.map((d) => d.token),
    {
      title,
      body: input.preview,
      targetUrl: `/messages/${input.conversationId}`,
      type: 'DIRECT_MESSAGE',
      notificationId: input.messageId,
    },
  )
  await pruneInvalidPushTokens(pushRes.invalidTokens)
}
