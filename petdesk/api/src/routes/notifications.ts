import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { requireAuth, type AuthedRequest } from '../middleware/auth.js'
import { decodeCursor, encodeCursor } from '../lib/cursor.js'
import { HttpError } from '../lib/errors.js'
import { PUSH_PLATFORMS } from '../lib/notificationRules.js'
import { AUTHOR_PUBLIC_SELECT } from '../services/postHydration.js'
import { syncUserStarterAndReferralRewards } from '../services/rewardsService.js'

const listQuerySchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
})

const patchPreferencesSchema = z.object({
  notifyLikes: z.boolean().optional(),
  notifyReplies: z.boolean().optional(),
  notifyFollows: z.boolean().optional(),
  notifyReminders: z.boolean().optional(),
  notifyMessages: z.boolean().optional(),
  notifyPromotions: z.boolean().optional(),
})

const registerDeviceSchema = z.object({
  token: z.string().trim().min(16, 'Invalid push token').max(512),
  platform: z.enum(PUSH_PLATFORMS).default('web'),
  userAgent: z.string().trim().max(240).optional(),
})

const unregisterDeviceSchema = z.object({
  token: z.string().trim().min(1).max(512),
})

const NOTIFICATION_SELECT = {
  id: true,
  type: true,
  title: true,
  body: true,
  targetUrl: true,
  imageUrl: true,
  readAt: true,
  createdAt: true,
  actor: { select: AUTHOR_PUBLIC_SELECT },
} as const

export const notificationsRouter = Router()

notificationsRouter.get('/', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = listQuerySchema.safeParse(req.query)
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.issues[0]?.message || 'Invalid query', 'VALIDATION_ERROR')
    }

    const userId = req.user!.id
    const { cursor: rawCursor, limit } = parsed.data
    const cursor = decodeCursor(rawCursor)
    const cursorDate = cursor ? new Date(cursor.createdAt) : null

    const [rows, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where: {
          userId,
          ...(cursor && cursorDate
            ? {
                OR: [
                  { createdAt: { lt: cursorDate } },
                  { createdAt: cursorDate, id: { lt: cursor.id } },
                ],
              }
            : {}),
        },
        select: NOTIFICATION_SELECT,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: limit + 1,
      }),
      prisma.notification.count({
        where: { userId, readAt: null },
      }),
    ])

    const hasMore = rows.length > limit
    const slice = hasMore ? rows.slice(0, limit) : rows
    const last = slice[slice.length - 1]
    const nextCursor = hasMore && last ? encodeCursor(last.createdAt, last.id) : null

    res.json({
      items: slice.map((item) => ({
        id: item.id,
        type: item.type,
        title: item.title,
        body: item.body,
        targetUrl: item.targetUrl,
        imageUrl: item.imageUrl,
        readAt: item.readAt ? item.readAt.toISOString() : null,
        createdAt: item.createdAt.toISOString(),
        actor: item.actor,
      })),
      unreadCount,
      nextCursor,
    })
  } catch (err) {
    next(err)
  }
})

notificationsRouter.get('/unread-count', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.id
    const unreadCount = await prisma.notification.count({
      where: { userId, readAt: null },
    })
    res.json({ unreadCount })
  } catch (err) {
    next(err)
  }
})

notificationsRouter.post('/read-all', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.id
    const now = new Date()
    const updated = await prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: now },
    })
    res.json({ updatedCount: updated.count, unreadCount: 0 })
  } catch (err) {
    next(err)
  }
})

notificationsRouter.post('/:notificationId/read', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.id
    const notificationId = String(req.params.notificationId)

    const existing = await prisma.notification.findFirst({
      where: { id: notificationId, userId },
      select: { id: true, readAt: true },
    })
    if (!existing) {
      throw new HttpError(404, 'Notification not found', 'NOT_FOUND')
    }

    const readAt = existing.readAt ?? new Date()
    if (!existing.readAt) {
      await prisma.notification.updateMany({
        where: { id: notificationId, userId, readAt: null },
        data: { readAt },
      })
    }

    const unreadCount = await prisma.notification.count({
      where: { userId, readAt: null },
    })
    res.json({ id: existing.id, readAt: readAt.toISOString(), unreadCount })
  } catch (err) {
    next(err)
  }
})

notificationsRouter.get('/preferences', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.id
    const [prefs, registeredDeviceCount] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: {
          notifyLikes: true,
          notifyReplies: true,
          notifyFollows: true,
          notifyReminders: true,
          notifyMessages: true,
          notifyPromotions: true,
        },
      }),
      prisma.pushDevice.count({ where: { userId } }),
    ])
    if (!prefs) throw new HttpError(404, 'User not found', 'NOT_FOUND')

    res.json({ preferences: prefs, registeredDeviceCount })
  } catch (err) {
    next(err)
  }
})

notificationsRouter.patch('/preferences', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = patchPreferencesSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || 'Invalid notification preferences',
        'VALIDATION_ERROR',
      )
    }

    const userId = req.user!.id
    const [prefs, registeredDeviceCount] = await Promise.all([
      prisma.user.update({
        where: { id: userId },
        data: {
          ...(parsed.data.notifyLikes !== undefined ? { notifyLikes: parsed.data.notifyLikes } : {}),
          ...(parsed.data.notifyReplies !== undefined ? { notifyReplies: parsed.data.notifyReplies } : {}),
          ...(parsed.data.notifyFollows !== undefined ? { notifyFollows: parsed.data.notifyFollows } : {}),
          ...(parsed.data.notifyReminders !== undefined
            ? { notifyReminders: parsed.data.notifyReminders }
            : {}),
          ...(parsed.data.notifyMessages !== undefined
            ? { notifyMessages: parsed.data.notifyMessages }
            : {}),
          ...(parsed.data.notifyPromotions !== undefined
            ? { notifyPromotions: parsed.data.notifyPromotions }
            : {}),
        },
        select: {
          notifyLikes: true,
          notifyReplies: true,
          notifyFollows: true,
          notifyReminders: true,
          notifyMessages: true,
          notifyPromotions: true,
        },
      }),
      prisma.pushDevice.count({ where: { userId } }),
    ])

    res.json({ preferences: prefs, registeredDeviceCount })
  } catch (err) {
    next(err)
  }
})

notificationsRouter.post('/devices', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = registerDeviceSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || 'Invalid push device registration',
        'VALIDATION_ERROR',
      )
    }

    const userId = req.user!.id
    const now = new Date()

    const { device, registeredDeviceCount } = await prisma.$transaction(async (tx) => {
      const upserted = await tx.pushDevice.upsert({
        where: { token: parsed.data.token },
        update: {
          userId,
          platform: parsed.data.platform,
          userAgent: parsed.data.userAgent ?? null,
          lastSeenAt: now,
        },
        create: {
          userId,
          token: parsed.data.token,
          platform: parsed.data.platform,
          userAgent: parsed.data.userAgent ?? null,
          lastSeenAt: now,
        },
        select: {
          id: true,
          platform: true,
          lastSeenAt: true,
        },
      })

      await tx.pushDeviceSighting.upsert({
        where: {
          token_userId: {
            token: parsed.data.token,
            userId,
          },
        },
        update: {
          platform: parsed.data.platform,
          lastSeenAt: now,
        },
        create: {
          token: parsed.data.token,
          userId,
          platform: parsed.data.platform,
          firstSeenAt: now,
          lastSeenAt: now,
        },
        select: { id: true },
      })

      await tx.user.updateMany({
        where: { id: userId, pushEnabledAt: null },
        data: { pushEnabledAt: now },
      })

      await tx.user.update({
        where: { id: userId },
        data: { pushPermission: 'granted' },
        select: { id: true },
      })

      const count = await tx.pushDevice.count({ where: { userId } })
      return { device: upserted, registeredDeviceCount: count }
    })

    const rewards = await syncUserStarterAndReferralRewards(userId)

    res.status(201).json({
      device: {
        id: device.id,
        platform: device.platform,
        lastSeenAt: device.lastSeenAt.toISOString(),
      },
      registeredDeviceCount,
      starterPointsAwarded: rewards.starterPointsAwarded,
    })
  } catch (err) {
    next(err)
  }
})

notificationsRouter.delete('/devices', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = unregisterDeviceSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || 'Token is required',
        'VALIDATION_ERROR',
      )
    }

    const userId = req.user!.id
    const deleted = await prisma.pushDevice.deleteMany({
      where: { userId, token: parsed.data.token },
    })
    const registeredDeviceCount = await prisma.pushDevice.count({ where: { userId } })
    res.json({ removed: deleted.count > 0, registeredDeviceCount })
  } catch (err) {
    next(err)
  }
})
