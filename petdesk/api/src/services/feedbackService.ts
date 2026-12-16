import type { Prisma } from '@prisma/client'
import { prisma } from '../lib/prisma.js'
import { getRedisClient } from '../lib/redis.js'
import { HttpError } from '../lib/errors.js'
import { decodeCursor, encodeCursor } from '../lib/cursor.js'
import {
  buildFeedbackStatusPatch,
  FEEDBACK_RATE_LIMIT_MAX,
  FEEDBACK_RATE_LIMIT_WINDOW_SEC,
  normalizeClientEnv,
  normalizeFeedbackLocale,
  normalizePagePath,
  validateFeedbackScreenshotKey,
  type FeedbackCategory,
  type FeedbackStatus,
} from '../lib/feedbackRules.js'

const FEEDBACK_ITEM_SELECT = {
  id: true,
  userId: true,
  category: true,
  message: true,
  screenshotObjectKey: true,
  screenshotUrl: true,
  pagePath: true,
  locale: true,
  clientEnv: true,
  status: true,
  readAt: true,
  archivedAt: true,
  createdAt: true,
  updatedAt: true,
  user: {
    select: {
      id: true,
      displayName: true,
      email: true,
      avatarUrl: true,
    },
  },
} as const

export interface CreateFeedbackInput {
  userId: string
  category: FeedbackCategory
  message: string
  screenshot?: {
    objectKey: string
    url: string
  } | null
  pagePath?: string | null
  locale?: string | null
  clientEnv?: string | null
}

export interface FeedbackSummary {
  total: number
  unread: number
  read: number
  archived: number
  bugs: number
  ideas: number
  other: number
}

export interface ListAdminFeedbackInput {
  status: 'ALL' | FeedbackStatus
  category: 'ALL' | FeedbackCategory
  cursor?: string
  limit: number
}

async function enforceFeedbackRateLimit(userId: string): Promise<void> {
  const redis = getRedisClient()
  if (redis) {
    try {
      const key = `petdesk:ratelimit:feedback:${userId}`
      const count = await redis.incr(key)
      if (count === 1) {
        await redis.expire(key, FEEDBACK_RATE_LIMIT_WINDOW_SEC)
      }
      if (count > FEEDBACK_RATE_LIMIT_MAX) {
        throw new HttpError(
          429,
          'Too many feedback submissions. Please try again in a few minutes.',
          'RATE_LIMITED',
        )
      }
      return
    } catch (err) {
      if (err instanceof HttpError) throw err
      // Fall back to DB count if Redis is transiently unreachable
    }
  }

  const windowStart = new Date(Date.now() - FEEDBACK_RATE_LIMIT_WINDOW_SEC * 1000)
  const recentCount = await prisma.appFeedback.count({
    where: {
      userId,
      createdAt: { gte: windowStart },
    },
  })

  if (recentCount >= FEEDBACK_RATE_LIMIT_MAX) {
    throw new HttpError(
      429,
      'Too many feedback submissions. Please try again in a few minutes.',
      'RATE_LIMITED',
    )
  }
}

export async function createUserFeedback(input: CreateFeedbackInput) {
  await enforceFeedbackRateLimit(input.userId)

  let screenshotObjectKey: string | null = null
  let screenshotUrl: string | null = null

  if (input.screenshot) {
    if (!validateFeedbackScreenshotKey(input.userId, input.screenshot.objectKey)) {
      throw new HttpError(400, 'Invalid screenshot object key', 'VALIDATION_ERROR')
    }
    screenshotObjectKey = input.screenshot.objectKey
    screenshotUrl = input.screenshot.url
  }

  const created = await prisma.appFeedback.create({
    data: {
      userId: input.userId,
      category: input.category,
      message: input.message,
      screenshotObjectKey,
      screenshotUrl,
      pagePath: normalizePagePath(input.pagePath),
      locale: normalizeFeedbackLocale(input.locale),
      clientEnv: normalizeClientEnv(input.clientEnv),
      status: 'UNREAD',
    },
    select: {
      id: true,
      category: true,
      message: true,
      screenshotUrl: true,
      pagePath: true,
      locale: true,
      clientEnv: true,
      status: true,
      createdAt: true,
    },
  })

  return created
}

export async function getAdminFeedbackUnreadCount(): Promise<number> {
  return prisma.appFeedback.count({
    where: { status: 'UNREAD' },
  })
}

export async function listAdminFeedback(input: ListAdminFeedbackInput) {
  const decodedCursor = decodeCursor(input.cursor)
  const andFilters: Prisma.AppFeedbackWhereInput[] = []

  if (input.status !== 'ALL') {
    andFilters.push({ status: input.status })
  }
  if (input.category !== 'ALL') {
    andFilters.push({ category: input.category })
  }
  if (decodedCursor) {
    const cursorDate = new Date(decodedCursor.createdAt)
    andFilters.push({
      OR: [
        { createdAt: { lt: cursorDate } },
        { createdAt: cursorDate, id: { lt: decodedCursor.id } },
      ],
    })
  }

  const where: Prisma.AppFeedbackWhereInput = andFilters.length > 0 ? { AND: andFilters } : {}

  const [statusCounts, categoryCounts, rows] = await Promise.all([
    prisma.appFeedback.groupBy({
      by: ['status'],
      _count: { _all: true },
    }),
    prisma.appFeedback.groupBy({
      by: ['category'],
      _count: { _all: true },
    }),
    prisma.appFeedback.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: input.limit + 1,
      select: FEEDBACK_ITEM_SELECT,
    }),
  ])

  const summary: FeedbackSummary = {
    total: 0,
    unread: 0,
    read: 0,
    archived: 0,
    bugs: 0,
    ideas: 0,
    other: 0,
  }

  for (const row of statusCounts) {
    const count = row._count._all
    summary.total += count
    if (row.status === 'UNREAD') summary.unread = count
    else if (row.status === 'READ') summary.read = count
    else if (row.status === 'ARCHIVED') summary.archived = count
  }

  for (const row of categoryCounts) {
    const count = row._count._all
    if (row.category === 'BUG') summary.bugs = count
    else if (row.category === 'IDEA') summary.ideas = count
    else if (row.category === 'OTHER') summary.other = count
  }

  const hasMore = rows.length > input.limit
  const pageItems = hasMore ? rows.slice(0, input.limit) : rows
  const lastItem = pageItems[pageItems.length - 1]
  const nextCursor = hasMore && lastItem ? encodeCursor(lastItem.createdAt, lastItem.id) : null

  return {
    summary,
    items: pageItems,
    nextCursor,
  }
}

export async function updateAdminFeedbackStatus(
  feedbackId: string,
  nextStatus: FeedbackStatus,
) {
  const existing = await prisma.appFeedback.findUnique({
    where: { id: feedbackId },
    select: { id: true, readAt: true },
  })

  if (!existing) {
    throw new HttpError(404, 'Feedback not found', 'NOT_FOUND')
  }

  const patch = buildFeedbackStatusPatch(nextStatus, existing.readAt)

  const feedback = await prisma.appFeedback.update({
    where: { id: feedbackId },
    data: patch,
    select: FEEDBACK_ITEM_SELECT,
  })

  const unreadCount = await getAdminFeedbackUnreadCount()

  return { feedback, unreadCount }
}
