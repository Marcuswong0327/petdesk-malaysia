import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { requireAuth, type AuthedRequest } from '../middleware/auth.js'
import { HttpError } from '../lib/errors.js'
import { CARE_LOG_SELECT, serializeCareLog } from './careLogs.js'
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
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || 'Valid from/to ISO dates required',
        'VALIDATION_ERROR',
      )
    }

    const fromDate = new Date(parsed.data.from)
    const toDate = new Date(parsed.data.to)
    if (toDate <= fromDate || toDate.getTime() - fromDate.getTime() > MAX_RANGE_MS) {
      throw new HttpError(
        400,
        'Calendar range must be positive and at most 45 days.',
        'INVALID_RANGE',
      )
    }

    const userId = req.user!.id
    const accessiblePets = await prisma.pet.findMany({
      where: {
        OR: [{ userId }, { members: { some: { userId } } }],
      },
      select: { id: true },
      take: 50,
    })
    const accessiblePetIds = accessiblePets.map((p) => p.id)

    if (parsed.data.petId && !accessiblePetIds.includes(parsed.data.petId)) {
      res.json({ reminders: [], logs: [] })
      return
    }

    const scopeFilter = parsed.data.petId
      ? { petId: parsed.data.petId }
      : accessiblePetIds.length > 0
        ? {
            OR: [{ petId: { in: accessiblePetIds } }, { userId, petId: null }],
          }
        : { userId }

    const [reminders, logs] = await Promise.all([
      prisma.reminder.findMany({
        where: {
          deletedAt: null,
          ...scopeFilter,
          dueAt: { gte: fromDate, lte: toDate },
        },
        select: REMINDER_SELECT,
        orderBy: [{ dueAt: 'asc' }, { id: 'asc' }],
        take: 200,
      }),
      prisma.careLog.findMany({
        where: {
          deletedAt: null,
          ...scopeFilter,
          loggedAt: { gte: fromDate, lte: toDate },
        },
        select: CARE_LOG_SELECT,
        orderBy: [{ loggedAt: 'desc' }, { id: 'desc' }],
        take: 200,
      }),
    ])

    res.json({
      reminders: reminders.map(serializeReminder),
      logs: logs.map(serializeCareLog),
    })
  } catch (err) {
    next(err)
  }
})
