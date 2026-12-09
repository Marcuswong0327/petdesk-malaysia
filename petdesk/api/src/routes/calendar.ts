import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { requireAuth, type AuthedRequest } from '../middleware/auth.js'
import { HttpError } from '../lib/errors.js'
import { CARE_LOG_SELECT } from './careLogs.js'
import { REMINDER_SELECT, serializeReminder } from './reminders.js'

const MAX_RANGE_MS = 45 * 24 * 60 * 60 * 1000 // 45 days

const calendarQuerySchema = z.object({
  from: z.string().datetime({ offset: true }),
  to: z.string().datetime({ offset: true }),
  petId: z.string().min(1).optional(),
})

export const calendarRouter = Router()

calendarRouter.get('/', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = calendarQuerySchema.safeParse(req.query)
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.issues[0]?.message || 'Valid from/to ISO dates required', 'VALIDATION_ERROR')
    }

    const fromDate = new Date(parsed.data.from)
    const toDate = new Date(parsed.data.to)
    if (toDate <= fromDate || toDate.getTime() - fromDate.getTime() > MAX_RANGE_MS) {
      throw new HttpError(400, 'Calendar range must be positive and at most 45 days.', 'INVALID_RANGE')
    }

    const userId = req.user!.id
    const petFilter = parsed.data.petId ? { petId: parsed.data.petId } : {}

    const [reminders, logs] = await Promise.all([
      prisma.reminder.findMany({
        where: {
          userId,
          deletedAt: null,
          ...petFilter,
          dueAt: { gte: fromDate, lte: toDate },
        },
        select: REMINDER_SELECT,
        orderBy: [{ dueAt: 'asc' }, { id: 'asc' }],
        take: 200,
      }),
      prisma.careLog.findMany({
        where: {
          userId,
          deletedAt: null,
          ...petFilter,
          loggedAt: { gte: fromDate, lte: toDate },
        },
        select: CARE_LOG_SELECT,
        orderBy: [{ loggedAt: 'desc' }, { id: 'desc' }],
        take: 200,
      }),
    ])

    res.json({
      reminders: reminders.map(serializeReminder),
      logs: logs.map((l) => ({
        ...l,
        loggedAt: l.loggedAt.toISOString(),
        createdAt: l.createdAt.toISOString(),
      })),
    })
  } catch (err) {
    next(err)
  }
})
