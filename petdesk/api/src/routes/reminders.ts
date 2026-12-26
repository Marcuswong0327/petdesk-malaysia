import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { requireAuth, type AuthedRequest } from '../middleware/auth.js'
import { HttpError } from '../lib/errors.js'
import {
  computeNextReminderDueAt,
  formatReminderNotificationLabel,
  REMINDER_CATEGORIES,
  REPEAT_INTERVALS,
  type RepeatInterval,
} from '../lib/careRules.js'
import { recordDailyHabitAndStreak } from '../services/rewardsService.js'

const createReminderSchema = z
  .object({
    category: z.enum(REMINDER_CATEGORIES),
    title: z.string().trim().min(1, 'Reminder title is required').max(120),
    note: z.string().trim().max(500).nullable().optional(),
    petId: z.string().trim().nullable().optional(),
    scheduleType: z.enum(['ONE_OFF', 'REPEATING']).default('ONE_OFF'),
    repeatInterval: z.enum(REPEAT_INTERVALS).nullable().optional(),
    dueAt: z.string().datetime({ offset: true }),
  })
  .refine(
    (v) => v.scheduleType === 'ONE_OFF' || Boolean(v.repeatInterval),
    { message: 'repeatInterval is required for repeating reminders.' },
  )

export const REMINDER_SELECT = {
  id: true,
  userId: true,
  petId: true,
  category: true,
  title: true,
  note: true,
  scheduleType: true,
  repeatInterval: true,
  dueAt: true,
  completedAt: true,
  createdAt: true,
  user: {
    select: {
      id: true,
      displayName: true,
      avatarUrl: true,
    },
  },
  pet: {
    select: {
      id: true,
      name: true,
      species: true,
      avatarUrl: true,
    },
  },
} as const

export function serializeReminder(row: {
  id: string
  userId?: string
  petId: string | null
  category: string
  title: string
  note: string | null
  scheduleType: string
  repeatInterval: string | null
  dueAt: Date
  completedAt: Date | null
  createdAt: Date
  user?: { id: string; displayName: string; avatarUrl: string | null } | null
  pet: { id: string; name: string; species: string; avatarUrl: string | null } | null
}) {
  return {
    id: row.id,
    petId: row.petId,
    category: row.category,
    title: row.title,
    note: row.note,
    scheduleType: row.scheduleType,
    repeatInterval: row.repeatInterval,
    dueAt: row.dueAt.toISOString(),
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    pet: row.pet,
    createdBy: row.user ?? null,
    notificationLabel: formatReminderNotificationLabel(row.title, row.pet?.name),
  }
}

export const remindersRouter = Router()

remindersRouter.post('/', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = createReminderSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.issues[0]?.message || 'Invalid reminder', 'VALIDATION_ERROR')
    }

    const userId = req.user!.id
    const { category, title, note, petId, scheduleType, repeatInterval, dueAt } = parsed.data

    if (!petId) {
      throw new HttpError(
        400,
        'Please create a pet profile before creating a reminder.',
        'PET_REQUIRED',
      )
    }

    const pet = await prisma.pet.findFirst({
      where: {
        id: petId,
        OR: [{ userId }, { members: { some: { userId } } }],
      },
      select: { id: true },
    })
    if (!pet) {
      throw new HttpError(404, 'Pet not found', 'PET_NOT_FOUND')
    }
    const resolvedPetId = pet.id

    const created = await prisma.reminder.create({
      data: {
        userId,
        petId: resolvedPetId,
        category,
        title,
        note: note || null,
        scheduleType,
        repeatInterval: scheduleType === 'REPEATING' ? (repeatInterval ?? 'MONTHLY') : null,
        dueAt: new Date(dueAt),
      },
      select: REMINDER_SELECT,
    })

    const rewardEarned = await recordDailyHabitAndStreak(userId, 'REMINDER')

    res.status(201).json({
      reminder: serializeReminder(created),
      rewardEarned: rewardEarned.pointsAwarded > 0 ? rewardEarned : null,
    })
  } catch (err) {
    next(err)
  }
})

remindersRouter.patch('/:id/toggle', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const id = String(req.params.id)
    const userId = req.user!.id

    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.reminder.findFirst({
        where: {
          id,
          deletedAt: null,
          OR: [
            { userId },
            { pet: { userId } },
            { pet: { members: { some: { userId } } } },
          ],
        },
        select: REMINDER_SELECT,
      })
      if (!existing) {
        throw new HttpError(404, 'Reminder not found', 'NOT_FOUND')
      }

      const markingDone = existing.completedAt === null
      const updated = await tx.reminder.update({
        where: { id },
        data: { completedAt: markingDone ? new Date() : null },
        select: REMINDER_SELECT,
      })

      let nextOccurrence = null
      if (
        markingDone &&
        existing.scheduleType === 'REPEATING' &&
        existing.repeatInterval &&
        REPEAT_INTERVALS.includes(existing.repeatInterval as RepeatInterval)
      ) {
        const nextDueAt = computeNextReminderDueAt(
          existing.dueAt,
          existing.repeatInterval as RepeatInterval,
        )
        const alreadyExists = await tx.reminder.findFirst({
          where: {
            ...(existing.petId ? { petId: existing.petId } : { userId }),
            category: existing.category,
            title: existing.title,
            dueAt: nextDueAt,
            deletedAt: null,
          },
          select: { id: true },
        })
        if (!alreadyExists) {
          nextOccurrence = await tx.reminder.create({
            data: {
              userId: existing.userId ?? userId,
              petId: existing.petId,
              category: existing.category,
              title: existing.title,
              note: existing.note,
              scheduleType: existing.scheduleType,
              repeatInterval: existing.repeatInterval,
              dueAt: nextDueAt,
            },
            select: REMINDER_SELECT,
          })
        }
      }

      return { updated, nextOccurrence, markingDone }
    })

    const rewardEarned = result.markingDone
      ? await recordDailyHabitAndStreak(userId, 'REMINDER')
      : null

    res.json({
      reminder: serializeReminder(result.updated),
      nextReminder: result.nextOccurrence ? serializeReminder(result.nextOccurrence) : null,
      rewardEarned: rewardEarned && rewardEarned.pointsAwarded > 0 ? rewardEarned : null,
    })
  } catch (err) {
    next(err)
  }
})

remindersRouter.delete('/:id', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const id = String(req.params.id)
    const userId = req.user!.id
    const updated = await prisma.reminder.updateMany({
      where: {
        id,
        deletedAt: null,
        OR: [{ userId }, { pet: { userId } }],
      },
      data: { deletedAt: new Date() },
    })
    if (updated.count === 0) {
      throw new HttpError(404, 'Reminder not found', 'NOT_FOUND')
    }
    res.json({ ok: true })
  } catch (err) {
    next(err)
  }
})
