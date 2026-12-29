import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { requireAuth, type AuthedRequest } from '../middleware/auth.js'
import { HttpError } from '../lib/errors.js'
import { decodeCursor, encodeCursor } from '../lib/cursor.js'
import { resolveActivePlan } from '../lib/billingRules.js'
import {
  assertGalleryMonthlyQuota,
  FREE_GALLERY_MONTHLY_LIMIT,
  getGalleryMonthlyLimit,
  parseCalendarDateInput,
  PLUS_GALLERY_MONTHLY_LIMIT,
  toGalleryMonthKey,
} from '../lib/galleryRules.js'
import { isProPlan } from '../lib/petSharingRules.js'

function resolveEffectiveGalleryPlan(ownerPlan: string | null | undefined, viewerPlan: string | null | undefined): string {
  return isProPlan(ownerPlan) || isProPlan(viewerPlan) ? 'PRO' : 'FREE'
}

const createGallerySchema = z.object({
  petId: z.string().trim().min(1, 'Please select a pet'),
  takenAt: z.string().trim().min(1, 'Photo date is required'),
  caption: z.string().trim().max(300).nullable().optional(),
  photos: z
    .array(
      z.object({
        objectKey: z.string().min(1).max(300),
        url: z.string().url().max(1000),
      }),
    )
    .min(1, 'Select at least one photo')
    .max(PLUS_GALLERY_MONTHLY_LIMIT),
})

const updateGallerySchema = z
  .object({
    caption: z.string().trim().max(300).nullable().optional(),
    takenAt: z.string().trim().min(1).optional(),
  })
  .refine((data) => data.caption !== undefined || data.takenAt !== undefined, {
    message: 'Provide caption or takenAt to update',
  })

const GALLERY_PHOTO_SELECT = {
  id: true,
  petId: true,
  monthKey: true,
  takenAt: true,
  objectKey: true,
  url: true,
  caption: true,
  createdAt: true,
} as const

function serializePhoto(row: {
  id: string
  petId: string
  monthKey: string
  takenAt: Date
  objectKey: string
  url: string
  caption: string | null
  createdAt: Date
}) {
  return {
    id: row.id,
    petId: row.petId,
    monthKey: row.monthKey,
    takenAt: row.takenAt.toISOString(),
    objectKey: row.objectKey,
    url: row.url,
    caption: row.caption,
    createdAt: row.createdAt.toISOString(),
  }
}

const PUBLIC_GALLERY_PHOTO_SELECT = {
  id: true,
  petId: true,
  monthKey: true,
  takenAt: true,
  url: true,
  caption: true,
  createdAt: true,
} as const

function serializePublicPhoto(row: {
  id: string
  petId: string
  monthKey: string
  takenAt: Date
  url: string
  caption: string | null
  createdAt: Date
}) {
  return {
    id: row.id,
    petId: row.petId,
    monthKey: row.monthKey,
    takenAt: row.takenAt.toISOString(),
    url: row.url,
    caption: row.caption,
    createdAt: row.createdAt.toISOString(),
  }
}

export const galleryRouter = Router()

// Public read-only endpoint for pets whose owner opted into public gallery sharing (NO AUTH REQUIRED)
galleryRouter.get('/public/:petId', async (req, res, next) => {
  try {
    const petId = String(req.params.petId ?? '').trim()
    if (!petId) {
      throw new HttpError(404, 'Public gallery not found', 'NOT_FOUND')
    }

    const limitRaw = typeof req.query.limit === 'string' ? Number(req.query.limit) : 60
    const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(Math.trunc(limitRaw), 1), 100) : 60
    const cursor = decodeCursor(typeof req.query.cursor === 'string' ? req.query.cursor : undefined)

    const pet = await prisma.pet.findFirst({
      where: {
        id: petId,
        isGalleryPublic: true,
      },
      select: {
        id: true,
        name: true,
        species: true,
        breed: true,
        birthdate: true,
        avatarUrl: true,
        user: {
          select: {
            id: true,
            displayName: true,
            avatarUrl: true,
          },
        },
      },
    })

    if (!pet) {
      throw new HttpError(404, 'Public gallery not found', 'NOT_FOUND')
    }

    const cursorDate = cursor ? new Date(cursor.createdAt) : null

    const [rows, totalPhotos] = await Promise.all([
      prisma.galleryPhoto.findMany({
        where: {
          petId,
          deletedAt: null,
          ...(cursor && cursorDate
            ? {
                OR: [
                  { takenAt: { lt: cursorDate } },
                  { takenAt: cursorDate, id: { lt: cursor.id } },
                ],
              }
            : {}),
        },
        select: PUBLIC_GALLERY_PHOTO_SELECT,
        orderBy: [{ takenAt: 'desc' }, { id: 'desc' }],
        take: limit + 1,
      }),
      prisma.galleryPhoto.count({
        where: {
          petId,
          deletedAt: null,
        },
      }),
    ])

    const hasMore = rows.length > limit
    const pageRows = hasMore ? rows.slice(0, limit) : rows
    const last = pageRows[pageRows.length - 1]
    const nextCursor = hasMore && last ? encodeCursor(last.takenAt, last.id) : null

    res.json({
      pet: {
        id: pet.id,
        name: pet.name,
        species: pet.species,
        breed: pet.breed,
        birthdate: pet.birthdate ? pet.birthdate.toISOString().slice(0, 10) : null,
        avatarUrl: pet.avatarUrl,
      },
      owner: {
        id: pet.user.id,
        displayName: pet.user.displayName,
        avatarUrl: pet.user.avatarUrl,
      },
      photos: pageRows.map(serializePublicPhoto),
      totalPhotos,
      nextCursor,
    })
  } catch (err) {
    next(err)
  }
})

galleryRouter.get('/', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.id
    const petId = typeof req.query.petId === 'string' ? req.query.petId.trim() : ''
    if (!petId) {
      throw new HttpError(400, 'petId query parameter is required', 'VALIDATION_ERROR')
    }

    const limitRaw = typeof req.query.limit === 'string' ? Number(req.query.limit) : 60
    const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(Math.trunc(limitRaw), 1), 100) : 60
    const cursor = decodeCursor(typeof req.query.cursor === 'string' ? req.query.cursor : undefined)

    const pet = await prisma.pet.findFirst({
      where: {
        id: petId,
        OR: [{ userId }, { members: { some: { userId } } }],
      },
      select: {
        id: true,
        userId: true,
        name: true,
        species: true,
        breed: true,
        birthdate: true,
        avatarUrl: true,
        isGalleryPublic: true,
        user: {
          select: { plan: true, planExpiresAt: true },
        },
      },
    })
    if (!pet) {
      throw new HttpError(404, 'Pet not found', 'NOT_FOUND')
    }

    const cursorDate = cursor ? new Date(cursor.createdAt) : null

    const [rows, monthAgg] = await Promise.all([
      prisma.galleryPhoto.findMany({
        where: {
          petId,
          deletedAt: null,
          ...(cursor && cursorDate
            ? {
                OR: [
                  { takenAt: { lt: cursorDate } },
                  { takenAt: cursorDate, id: { lt: cursor.id } },
                ],
              }
            : {}),
        },
        select: GALLERY_PHOTO_SELECT,
        orderBy: [{ takenAt: 'desc' }, { id: 'desc' }],
        take: limit + 1,
      }),
      prisma.galleryPhoto.groupBy({
        by: ['monthKey'],
        where: {
          petId,
          deletedAt: null,
        },
        _count: { id: true },
      }),
    ])

    const hasMore = rows.length > limit
    const pageRows = hasMore ? rows.slice(0, limit) : rows
    const last = pageRows[pageRows.length - 1]
    const nextCursor = hasMore && last ? encodeCursor(last.takenAt, last.id) : null

    const countsByMonth: Record<string, number> = {}
    for (const bucket of monthAgg) {
      countsByMonth[bucket.monthKey] = bucket._count.id
    }

    const ownerActivePlan = resolveActivePlan(pet.user.plan, pet.user.planExpiresAt)
    const plan = resolveEffectiveGalleryPlan(ownerActivePlan, req.user!.plan)
    res.json({
      pet: {
        id: pet.id,
        name: pet.name,
        species: pet.species,
        breed: pet.breed,
        birthdate: pet.birthdate ? pet.birthdate.toISOString().slice(0, 10) : null,
        avatarUrl: pet.avatarUrl,
        isGalleryPublic: pet.isGalleryPublic,
      },
      photos: pageRows.map(serializePhoto),
      countsByMonth,
      quota: {
        freeLimit: FREE_GALLERY_MONTHLY_LIMIT,
        plusLimit: PLUS_GALLERY_MONTHLY_LIMIT,
        effectiveLimit: getGalleryMonthlyLimit(plan),
        plan,
      },
      nextCursor,
    })
  } catch (err) {
    next(err)
  }
})

galleryRouter.post('/', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = createGallerySchema.safeParse(req.body)
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.issues[0]?.message || 'Invalid gallery upload', 'VALIDATION_ERROR')
    }

    const userId = req.user!.id
    const plan = req.user!.plan
    const { petId, caption, photos } = parsed.data
    const takenAt = parseCalendarDateInput(parsed.data.takenAt, 'takenAt')
    const monthKey = toGalleryMonthKey(takenAt)

    const result = await prisma.$transaction(async (tx) => {
      // Lock the parent pet row to serialize concurrent uploads for the same pet/month (prevent write skew)
      const [lockedPet] = await tx.$queryRaw<Array<{ id: string; user_id: string }>>`
        SELECT id, user_id FROM "pets" WHERE id = ${petId} FOR UPDATE
      `
      if (!lockedPet) {
        throw new HttpError(404, 'Pet not found', 'NOT_FOUND')
      }

      if (lockedPet.user_id !== userId) {
        const membership = await tx.petMember.findUnique({
          where: { petId_userId: { petId, userId } },
          select: { id: true },
        })
        if (!membership) {
          throw new HttpError(404, 'Pet not found', 'NOT_FOUND')
        }
      }

      const owner =
        lockedPet.user_id === userId
          ? { plan, planExpiresAt: null }
          : await tx.user.findUnique({
              where: { id: lockedPet.user_id },
              select: { plan: true, planExpiresAt: true },
            })
      const ownerActivePlan = resolveActivePlan(owner?.plan, owner?.planExpiresAt)
      const effectivePlan = resolveEffectiveGalleryPlan(ownerActivePlan, plan)

      const existingCount = await tx.galleryPhoto.count({
        where: {
          petId,
          monthKey,
          deletedAt: null,
        },
      })

      assertGalleryMonthlyQuota(existingCount, photos.length, effectivePlan)

      const created = await tx.galleryPhoto.createManyAndReturn({
        data: photos.map((p) => ({
          userId,
          petId,
          monthKey,
          takenAt,
          objectKey: p.objectKey,
          url: p.url,
          caption: caption && caption.length > 0 ? caption : null,
        })),
        select: GALLERY_PHOTO_SELECT,
      })

      return {
        photos: created,
        monthCount: existingCount + created.length,
      }
    })

    res.status(201).json({
      photos: result.photos.map(serializePhoto),
      monthKey,
      monthCount: result.monthCount,
    })
  } catch (err) {
    next(err)
  }
})

galleryRouter.patch('/:photoId', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = updateGallerySchema.safeParse(req.body)
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.issues[0]?.message || 'Invalid update payload', 'VALIDATION_ERROR')
    }

    const userId = req.user!.id
    const plan = req.user!.plan
    const photoId = String(req.params.photoId)

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.galleryPhoto.findFirst({
        where: {
          id: photoId,
          deletedAt: null,
          OR: [{ userId }, { pet: { userId } }],
        },
        select: {
          id: true,
          petId: true,
          monthKey: true,
          takenAt: true,
          caption: true,
          pet: {
            select: {
              user: { select: { plan: true, planExpiresAt: true } },
            },
          },
        },
      })
      if (!existing) {
        throw new HttpError(404, 'Photo not found', 'NOT_FOUND')
      }

      let nextTakenAt = existing.takenAt
      let nextMonthKey = existing.monthKey

      if (parsed.data.takenAt !== undefined) {
        nextTakenAt = parseCalendarDateInput(parsed.data.takenAt, 'takenAt')
        nextMonthKey = toGalleryMonthKey(nextTakenAt)
      }

      if (nextMonthKey !== existing.monthKey) {
        // Lock the parent pet row before verifying destination month quota
        await tx.$queryRaw<Array<{ id: string }>>`
          SELECT id FROM "pets" WHERE id = ${existing.petId} FOR UPDATE
        `
        const destCount = await tx.galleryPhoto.count({
          where: {
            petId: existing.petId,
            monthKey: nextMonthKey,
            deletedAt: null,
          },
        })
        const ownerActivePlan = resolveActivePlan(
          existing.pet.user.plan,
          existing.pet.user.planExpiresAt,
        )
        const effectivePlan = resolveEffectiveGalleryPlan(ownerActivePlan, plan)
        assertGalleryMonthlyQuota(destCount, 1, effectivePlan)
      }

      const nextCaption =
        parsed.data.caption !== undefined
          ? parsed.data.caption && parsed.data.caption.length > 0
            ? parsed.data.caption
            : null
          : existing.caption

      return tx.galleryPhoto.update({
        where: { id: existing.id },
        data: {
          takenAt: nextTakenAt,
          monthKey: nextMonthKey,
          caption: nextCaption,
        },
        select: GALLERY_PHOTO_SELECT,
      })
    })

    res.json({ photo: serializePhoto(updated) })
  } catch (err) {
    next(err)
  }
})

galleryRouter.delete('/:photoId', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const photoId = String(req.params.photoId)
    const existing = await prisma.galleryPhoto.findFirst({
      where: {
        id: photoId,
        deletedAt: null,
        OR: [{ userId: req.user!.id }, { pet: { userId: req.user!.id } }],
      },
      select: { id: true },
    })

    if (!existing) {
      throw new HttpError(404, 'Photo not found', 'NOT_FOUND')
    }

    await prisma.galleryPhoto.update({
      where: { id: existing.id },
      data: { deletedAt: new Date() },
    })

    res.json({ ok: true })
  } catch (err) {
    next(err)
  }
})
