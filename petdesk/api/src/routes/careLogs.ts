import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { requireAuth, type AuthedRequest } from '../middleware/auth.js'
import { HttpError, isPrismaErrorCode } from '../lib/errors.js'
import {
  assertCareLogImageLimit,
  assertCustomLogTypeLimit,
  BUILT_IN_LOG_KEY_MAP,
  BUILT_IN_LOG_TYPES,
  FREE_CUSTOM_LOG_TYPE_LIMIT,
  getCustomLogTypeLimit,
  PRO_CUSTOM_LOG_TYPE_LIMIT,
  PRO_LOG_IMAGE_LIMIT,
} from '../lib/careRules.js'
import { recordDailyHabitAndStreak } from '../services/rewardsService.js'

const createCustomTypeSchema = z.object({
  name: z.string().trim().min(1, 'Type name is required').max(40),
  iconKey: z.string().trim().min(1).max(32).default('sparkles'),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Color must be a 6-digit hex code')
    .default('#F5842B'),
})

const createCareLogSchema = z.object({
  categoryKey: z.string().trim().min(1).max(40),
  customTypeId: z.string().min(1).nullable().optional(),
  petId: z.string().trim().nullable().optional(),
  loggedAt: z.string().datetime({ offset: true }).optional(),
  note: z.string().trim().max(1000).nullable().optional(),
  images: z
    .array(
      z.object({
        objectKey: z.string().min(1).max(500),
        url: z.string().url().max(1000),
      }),
    )
    .max(PRO_LOG_IMAGE_LIMIT)
    .default([]),
})

export const CARE_LOG_SELECT = {
  id: true,
  userId: true,
  petId: true,
  categoryKey: true,
  categoryLabel: true,
  customTypeId: true,
  loggedAt: true,
  note: true,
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
  images: {
    select: {
      id: true,
      objectKey: true,
      url: true,
      sortOrder: true,
    },
    orderBy: { sortOrder: 'asc' as const },
  },
} as const

export function serializeCareLog(row: {
  id: string
  userId?: string
  petId: string | null
  categoryKey: string
  categoryLabel: string
  customTypeId: string | null
  loggedAt: Date
  note: string | null
  createdAt: Date
  user?: { id: string; displayName: string; avatarUrl: string | null } | null
  pet: { id: string; name: string; species: string; avatarUrl: string | null } | null
  images: Array<{ id: string; objectKey: string; url: string; sortOrder: number }>
}) {
  return {
    id: row.id,
    petId: row.petId,
    categoryKey: row.categoryKey,
    categoryLabel: row.categoryLabel,
    customTypeId: row.customTypeId,
    loggedAt: row.loggedAt.toISOString(),
    note: row.note,
    createdAt: row.createdAt.toISOString(),
    pet: row.pet,
    images: row.images,
    createdBy: row.user ?? null,
  }
}

export const careLogsRouter = Router()

careLogsRouter.get('/types', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const customTypes = await prisma.customLogType.findMany({
      where: { userId: req.user!.id },
      select: {
        id: true,
        name: true,
        iconKey: true,
        color: true,
        createdAt: true,
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: 100,
    })

    const plan = req.user!.plan
    const effectiveLimit = getCustomLogTypeLimit(plan)

    res.json({
      builtIn: BUILT_IN_LOG_TYPES,
      custom: customTypes.map((c) => ({
        ...c,
        createdAt: c.createdAt.toISOString(),
      })),
      quota: {
        currentCount: customTypes.length,
        freeLimit: FREE_CUSTOM_LOG_TYPE_LIMIT,
        plusLimit: PRO_CUSTOM_LOG_TYPE_LIMIT,
        effectiveLimit,
        plan,
        canAddMore: customTypes.length < effectiveLimit,
      },
    })
  } catch (err) {
    next(err)
  }
})

careLogsRouter.post('/types', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = createCustomTypeSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.issues[0]?.message || 'Invalid log type', 'VALIDATION_ERROR')
    }

    const userId = req.user!.id
    const userPlan = req.user!.plan

    try {
      const created = await prisma.$transaction(async (tx) => {
        // Serialize concurrent custom log type creations per user to enforce plan limits atomically
        await tx.$queryRaw<Array<{ id: string }>>`
          SELECT id FROM "users" WHERE id = ${userId} FOR UPDATE
        `

        const existingCount = await tx.customLogType.count({
          where: { userId },
        })
        assertCustomLogTypeLimit(existingCount, userPlan)

        return tx.customLogType.create({
          data: {
            userId,
            name: parsed.data.name,
            iconKey: parsed.data.iconKey,
            color: parsed.data.color,
          },
          select: {
            id: true,
            name: true,
            iconKey: true,
            color: true,
            createdAt: true,
          },
        })
      })

      res.status(201).json({
        type: {
          ...created,
          createdAt: created.createdAt.toISOString(),
        },
      })
    } catch (err) {
      if (isPrismaErrorCode(err, 'P2002')) {
        throw new HttpError(409, 'A custom log type with that name already exists.', 'DUPLICATE_TYPE')
      }
      throw err
    }
  } catch (err) {
    next(err)
  }
})

careLogsRouter.delete('/types/:typeId', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const typeId = String(req.params.typeId)
    const deleted = await prisma.customLogType.deleteMany({
      where: { id: typeId, userId: req.user!.id },
    })
    if (deleted.count === 0) {
      throw new HttpError(404, 'Custom log type not found', 'NOT_FOUND')
    }
    res.json({ ok: true })
  } catch (err) {
    next(err)
  }
})

careLogsRouter.post('/', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = createCareLogSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.issues[0]?.message || 'Invalid care log', 'VALIDATION_ERROR')
    }

    const userId = req.user!.id
    const userPlan = req.user!.plan
    const { categoryKey, customTypeId, petId, loggedAt, note, images } = parsed.data

    assertCareLogImageLimit(images.length, userPlan)

    let resolvedLabel = BUILT_IN_LOG_KEY_MAP.get(categoryKey)
    let resolvedCustomTypeId: string | null = null

    if (categoryKey === 'custom') {
      if (!customTypeId) {
        throw new HttpError(400, 'customTypeId is required for custom log categories.', 'VALIDATION_ERROR')
      }
      const custom = await prisma.customLogType.findFirst({
        where: { id: customTypeId, userId },
        select: { id: true, name: true },
      })
      if (!custom) {
        throw new HttpError(404, 'Custom log type not found', 'NOT_FOUND')
      }
      resolvedLabel = custom.name
      resolvedCustomTypeId = custom.id
    } else if (!resolvedLabel) {
      throw new HttpError(400, `Unsupported quick log category: ${categoryKey}`, 'INVALID_CATEGORY')
    }

    if (!petId) {
      throw new HttpError(
        400,
        'Please create a pet profile before creating a care log.',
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

    const created = await prisma.careLog.create({
      data: {
        userId,
        petId: resolvedPetId,
        categoryKey,
        categoryLabel: resolvedLabel,
        customTypeId: resolvedCustomTypeId,
        loggedAt: loggedAt ? new Date(loggedAt) : new Date(),
        note: note || null,
        images:
          images.length > 0
            ? {
                create: images.map((img, idx) => ({
                  objectKey: img.objectKey,
                  url: img.url,
                  sortOrder: idx,
                })),
              }
            : undefined,
      },
      select: CARE_LOG_SELECT,
    })

    const rewardEarned = await recordDailyHabitAndStreak(userId, 'CARE_LOG')

    res.status(201).json({
      log: serializeCareLog(created),
      rewardEarned: rewardEarned.pointsAwarded > 0 ? rewardEarned : null,
    })
  } catch (err) {
    next(err)
  }
})

careLogsRouter.delete('/:id', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const id = String(req.params.id)
    const userId = req.user!.id
    const updated = await prisma.careLog.updateMany({
      where: {
        id,
        deletedAt: null,
        OR: [{ userId }, { pet: { userId } }],
      },
      data: { deletedAt: new Date() },
    })
    if (updated.count === 0) {
      throw new HttpError(404, 'Care log not found', 'NOT_FOUND')
    }
    res.json({ ok: true })
  } catch (err) {
    next(err)
  }
})
