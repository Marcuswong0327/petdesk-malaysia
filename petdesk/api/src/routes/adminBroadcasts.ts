import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { requireAdmin, type AuthedRequest } from '../middleware/auth.js'
import { decodeCursor, encodeCursor } from '../lib/cursor.js'
import { HttpError } from '../lib/errors.js'
import {
  BROADCAST_AUDIENCES,
  BROADCAST_CATEGORIES,
  BROADCAST_LOCALES,
  isValidTargetUrl,
  MAX_BROADCAST_TEST_EMAILS,
  normalizeEmailList,
} from '../lib/notificationRules.js'
import {
  dispatchDueReminders,
  previewBroadcastAudience,
  sendManualBroadcast,
} from '../services/notificationService.js'

const listBroadcastsSchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
})

const audiencePreviewSchema = z.object({
  audience: z.enum(BROADCAST_AUDIENCES).default('ALL_OPTED_IN'),
  testEmails: z.string().max(4000).optional(),
})

const localizedCopySchema = z.object({
  title: z.string().trim().min(2, 'Localized title is too short').max(80, 'Localized title must be 80 characters or fewer'),
  body: z.string().trim().min(2, 'Localized message is too short').max(240, 'Localized message must be 240 characters or fewer'),
})

const createBroadcastSchema = z.object({
  category: z.enum(BROADCAST_CATEGORIES).default('NEWS'),
  title: z.string().trim().min(2, 'Title is too short').max(80, 'Title must be 80 characters or fewer'),
  body: z.string().trim().min(2, 'Message is too short').max(240, 'Message must be 240 characters or fewer'),
  translations: z
    .object({
      zh: localizedCopySchema.optional(),
      ms: localizedCopySchema.optional(),
    })
    .optional(),
  testLocale: z.enum(BROADCAST_LOCALES).optional(),
  testEmails: z
    .array(z.string().trim().email('One or more beta/test email addresses are invalid'))
    .max(
      MAX_BROADCAST_TEST_EMAILS,
      `You can target at most ${MAX_BROADCAST_TEST_EMAILS} beta emails at once`,
    )
    .optional(),
  targetUrl: z
    .string()
    .trim()
    .default('/feed')
    .refine((val) => isValidTargetUrl(val), 'Target URL must start with "/" or "https://"'),
  imageUrl: z
    .string()
    .trim()
    .url('Image URL must be a valid URL')
    .refine((val) => val.startsWith('https://'), 'Image URL must use https://')
    .nullable()
    .optional(),
  audience: z.enum(BROADCAST_AUDIENCES).default('TEST_SELF'),
})

export const adminBroadcastsRouter = Router()

adminBroadcastsRouter.get('/broadcasts', requireAdmin, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = listBroadcastsSchema.safeParse(req.query)
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.issues[0]?.message || 'Invalid query', 'VALIDATION_ERROR')
    }

    const { cursor: rawCursor, limit } = parsed.data
    const cursor = decodeCursor(rawCursor)
    const cursorDate = cursor ? new Date(cursor.createdAt) : null

    const rows = await prisma.broadcastCampaign.findMany({
      where:
        cursor && cursorDate
          ? {
              OR: [
                { createdAt: { lt: cursorDate } },
                { createdAt: cursorDate, id: { lt: cursor.id } },
              ],
            }
          : undefined,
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
        createdBy: {
          select: { id: true, displayName: true, email: true },
        },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    })

    const hasMore = rows.length > limit
    const slice = hasMore ? rows.slice(0, limit) : rows
    const last = slice[slice.length - 1]
    const nextCursor = hasMore && last ? encodeCursor(last.createdAt, last.id) : null

    res.json({
      items: slice.map((c) => ({
        ...c,
        createdAt: c.createdAt.toISOString(),
      })),
      nextCursor,
    })
  } catch (err) {
    next(err)
  }
})

adminBroadcastsRouter.get(
  '/broadcasts/audience-preview',
  requireAdmin,
  async (req: AuthedRequest, res, next) => {
    try {
      const parsed = audiencePreviewSchema.safeParse(req.query)
      if (!parsed.success) {
        throw new HttpError(400, 'Invalid audience parameter', 'VALIDATION_ERROR')
      }

      if (parsed.data.audience === 'TEST_SELF' && !req.user) {
        throw new HttpError(
          400,
          'TEST_SELF audience requires an authenticated admin user',
          'VALIDATION_ERROR',
        )
      }

      const parsedTestEmails =
        parsed.data.audience === 'TEST_GROUP' && parsed.data.testEmails
          ? normalizeEmailList(parsed.data.testEmails)
          : undefined

      const preview = await previewBroadcastAudience(
        parsed.data.audience,
        req.user?.id ?? '',
        parsedTestEmails,
      )
      res.json({ audience: parsed.data.audience, ...preview })
    } catch (err) {
      next(err)
    }
  },
)

adminBroadcastsRouter.post('/broadcasts', requireAdmin, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = createBroadcastSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || 'Invalid broadcast payload',
        'VALIDATION_ERROR',
      )
    }

    if (!req.user) {
      throw new HttpError(
        400,
        'Manual broadcasts must be sent by a signed-in admin account',
        'ADMIN_USER_REQUIRED',
      )
    }

    const campaign = await sendManualBroadcast({
      createdById: req.user.id,
      category: parsed.data.category,
      title: parsed.data.title,
      body: parsed.data.body,
      translations: parsed.data.translations,
      testLocale: parsed.data.testLocale,
      testEmails: parsed.data.testEmails,
      targetUrl: parsed.data.targetUrl,
      imageUrl: parsed.data.imageUrl ?? null,
      audience: parsed.data.audience,
    })

    res.status(201).json({
      campaign: {
        ...campaign,
        createdAt: campaign.createdAt.toISOString(),
      },
    })
  } catch (err) {
    next(err)
  }
})

adminBroadcastsRouter.post('/reminders/dispatch', requireAdmin, async (_req: AuthedRequest, res, next) => {
  try {
    const result = await dispatchDueReminders()
    res.json(result)
  } catch (err) {
    next(err)
  }
})
