import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { requireAuth, type AuthedRequest } from '../middleware/auth.js'
import { HttpError, isPrismaErrorCode } from '../lib/errors.js'
import { resolveActivePlan } from '../lib/billingRules.js'
import { isProPlan } from '../lib/petSharingRules.js'
import {
  assertVetShareLinkCapacity,
  assertVetSummaryRangeAllowed,
  buildCategoryBreakdown,
  computeVetLinkExpiresAt,
  FREE_VET_ACTIVE_LINK_LIMIT,
  FREE_VET_LINK_TTL_DAYS,
  FREE_VET_MAX_RANGE_DAYS,
  generateVetShareToken,
  getVetActiveLinkLimit,
  getVetLinkTtlDays,
  getVetSummaryMaxRangeDays,
  isSymptomCategory,
  isValidVetShareToken,
  parseVetSummaryRangeDays,
  PRO_VET_ACTIVE_LINK_LIMIT,
  PRO_VET_LINK_TTL_DAYS,
  PRO_VET_MAX_RANGE_DAYS,
} from '../lib/vetSummaryRules.js'

const createShareLinkSchema = z.object({
  label: z.string().trim().max(60).nullable().optional(),
  rangeDays: z.union([z.literal(14), z.literal(30), z.literal(90), z.literal(365)]).default(14),
  includePhotos: z.boolean().default(true),
})

function resolveEffectivePlan(
  ownerPlan: string | null | undefined,
  viewerPlan?: string | null | undefined,
): string {
  return isProPlan(ownerPlan) || isProPlan(viewerPlan) ? 'PRO' : 'FREE'
}

interface BuildSummaryOptions {
  petId: string
  rangeDays: number
  includePhotos: boolean
  now?: Date
}

async function buildVetSummaryDocument(opts: BuildSummaryOptions) {
  const now = opts.now ?? new Date()
  const fromDate = new Date(now.getTime() - opts.rangeDays * 24 * 60 * 60 * 1000)
  const upcomingHorizon = new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000)

  const pet = await prisma.pet.findUnique({
    where: { id: opts.petId },
    select: {
      id: true,
      userId: true,
      name: true,
      species: true,
      breed: true,
      birthdate: true,
      avatarUrl: true,
      user: {
        select: {
          displayName: true,
          plan: true,
          planExpiresAt: true,
        },
      },
      _count: {
        select: { members: true },
      },
    },
  })

  if (!pet) {
    throw new HttpError(404, 'Pet not found', 'NOT_FOUND')
  }

  const [careLogs, reminders] = await Promise.all([
    prisma.careLog.findMany({
      where: {
        petId: pet.id,
        deletedAt: null,
        loggedAt: { gte: fromDate, lte: now },
      },
      select: {
        id: true,
        categoryKey: true,
        categoryLabel: true,
        loggedAt: true,
        note: true,
        user: {
          select: { displayName: true },
        },
        ...(opts.includePhotos
          ? {
              images: {
                select: {
                  id: true,
                  url: true,
                  sortOrder: true,
                },
                orderBy: { sortOrder: 'asc' as const },
              },
            }
          : {}),
      },
      orderBy: [{ loggedAt: 'desc' }, { id: 'desc' }],
      take: 200,
    }),
    prisma.reminder.findMany({
      where: {
        petId: pet.id,
        deletedAt: null,
        dueAt: { gte: fromDate, lte: upcomingHorizon },
      },
      select: {
        id: true,
        category: true,
        title: true,
        note: true,
        scheduleType: true,
        repeatInterval: true,
        dueAt: true,
        completedAt: true,
      },
      orderBy: [{ dueAt: 'asc' }, { id: 'asc' }],
      take: 100,
    }),
  ])

  const serializedLogs = careLogs.map((log) => ({
    id: log.id,
    categoryKey: log.categoryKey,
    categoryLabel: log.categoryLabel,
    isSymptom: isSymptomCategory(log.categoryKey),
    loggedAt: log.loggedAt.toISOString(),
    note: log.note,
    loggedByName: log.user?.displayName ?? null,
    images:
      opts.includePhotos && 'images' in log && Array.isArray(log.images)
        ? log.images.map((img) => ({ id: img.id, url: img.url }))
        : [],
  }))

  const upcomingReminders = reminders
    .filter((r) => !r.completedAt)
    .map((r) => ({
      id: r.id,
      category: r.category,
      title: r.title,
      note: r.note,
      scheduleType: r.scheduleType,
      repeatInterval: r.repeatInterval,
      dueAt: r.dueAt.toISOString(),
      completedAt: null as string | null,
    }))

  const completedReminders = reminders
    .filter((r) => Boolean(r.completedAt))
    .sort((a, b) => (b.completedAt?.getTime() ?? 0) - (a.completedAt?.getTime() ?? 0))
    .slice(0, 30)
    .map((r) => ({
      id: r.id,
      category: r.category,
      title: r.title,
      note: r.note,
      scheduleType: r.scheduleType,
      repeatInterval: r.repeatInterval,
      dueAt: r.dueAt.toISOString(),
      completedAt: r.completedAt ? r.completedAt.toISOString() : null,
    }))

  const symptomCount = serializedLogs.filter((l) => l.isSymptom).length
  const categoryBreakdown = buildCategoryBreakdown(serializedLogs)

  return {
    ownerPlan: resolveActivePlan(pet.user.plan, pet.user.planExpiresAt, now),
    summary: {
      generatedAt: now.toISOString(),
      rangeDays: opts.rangeDays,
      fromDate: fromDate.toISOString(),
      toDate: now.toISOString(),
      includePhotos: opts.includePhotos,
      pet: {
        id: pet.id,
        name: pet.name,
        species: pet.species,
        breed: pet.breed,
        birthdate: pet.birthdate ? pet.birthdate.toISOString().slice(0, 10) : null,
        avatarUrl: pet.avatarUrl,
        ownerName: pet.user.displayName,
        careCircleCount: pet._count.members + 1,
      },
      stats: {
        totalLogs: serializedLogs.length,
        symptomCount,
        upcomingRemindersCount: upcomingReminders.length,
        completedRemindersCount: completedReminders.length,
      },
      categoryBreakdown,
      upcomingReminders,
      completedReminders,
      careLogs: serializedLogs,
    },
  }
}

export const vetSummaryRouter = Router()

// Public read-only endpoint for vets, clinics & pet sitters (NO AUTH REQUIRED)
vetSummaryRouter.get('/public/:token', async (req, res, next) => {
  try {
    const token = String(req.params.token ?? '').trim()
    if (!isValidVetShareToken(token)) {
      throw new HttpError(404, 'Vet summary link not found.', 'LINK_NOT_FOUND')
    }

    const now = new Date()
    const link = await prisma.vetShareLink.findUnique({
      where: { token },
      select: {
        id: true,
        petId: true,
        label: true,
        rangeDays: true,
        includePhotos: true,
        expiresAt: true,
        revokedAt: true,
        createdAt: true,
      },
    })

    if (!link) {
      throw new HttpError(404, 'Vet summary link not found.', 'LINK_NOT_FOUND')
    }
    if (link.revokedAt) {
      throw new HttpError(410, 'This vet summary link was revoked by the pet parent.', 'LINK_REVOKED')
    }
    if (link.expiresAt.getTime() <= now.getTime()) {
      throw new HttpError(410, 'This vet summary link has expired.', 'LINK_EXPIRED')
    }

    const [{ summary }] = await Promise.all([
      buildVetSummaryDocument({
        petId: link.petId,
        rangeDays: link.rangeDays,
        includePhotos: link.includePhotos,
        now,
      }),
      prisma.vetShareLink.update({
        where: { id: link.id },
        data: {
          viewCount: { increment: 1 },
          lastViewedAt: now,
        },
        select: { id: true },
      }),
    ])

    res.json({
      shareMeta: {
        label: link.label,
        expiresAt: link.expiresAt.toISOString(),
        createdAt: link.createdAt.toISOString(),
      },
      summary,
    })
  } catch (err) {
    next(err)
  }
})

// Authenticated pet vet summary + active share links (accessible to pet owner and co-parents)
vetSummaryRouter.get('/pets/:petId', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.id
    const petId = String(req.params.petId)
    const rangeDays = parseVetSummaryRangeDays(req.query.rangeDays)
    const includePhotos = req.query.includePhotos !== 'false'
    const now = new Date()

    const petAccess = await prisma.pet.findFirst({
      where: {
        id: petId,
        OR: [{ userId }, { members: { some: { userId } } }],
      },
      select: {
        id: true,
        userId: true,
        user: { select: { plan: true, planExpiresAt: true } },
      },
    })

    if (!petAccess) {
      throw new HttpError(404, 'Pet not found', 'NOT_FOUND')
    }

    const ownerActivePlan = resolveActivePlan(
      petAccess.user.plan,
      petAccess.user.planExpiresAt,
      now,
    )
    const effectivePlan = resolveEffectivePlan(ownerActivePlan, req.user!.plan)
    assertVetSummaryRangeAllowed(rangeDays, effectivePlan)

    const [{ summary }, activeLinks] = await Promise.all([
      buildVetSummaryDocument({
        petId,
        rangeDays,
        includePhotos,
        now,
      }),
      prisma.vetShareLink.findMany({
        where: {
          petId,
          revokedAt: null,
          expiresAt: { gt: now },
        },
        select: {
          id: true,
          token: true,
          label: true,
          rangeDays: true,
          includePhotos: true,
          expiresAt: true,
          viewCount: true,
          lastViewedAt: true,
          createdAt: true,
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: PRO_VET_ACTIVE_LINK_LIMIT,
      }),
    ])

    res.json({
      summary,
      activeLinks: activeLinks.map((l) => ({
        id: l.id,
        token: l.token,
        label: l.label,
        rangeDays: l.rangeDays,
        includePhotos: l.includePhotos,
        expiresAt: l.expiresAt.toISOString(),
        viewCount: l.viewCount,
        lastViewedAt: l.lastViewedAt ? l.lastViewedAt.toISOString() : null,
        createdAt: l.createdAt.toISOString(),
      })),
      quota: {
        plan: effectivePlan,
        freeMaxRangeDays: FREE_VET_MAX_RANGE_DAYS,
        plusMaxRangeDays: PRO_VET_MAX_RANGE_DAYS,
        effectiveMaxRangeDays: getVetSummaryMaxRangeDays(effectivePlan),
        freeActiveLinkLimit: FREE_VET_ACTIVE_LINK_LIMIT,
        plusActiveLinkLimit: PRO_VET_ACTIVE_LINK_LIMIT,
        effectiveActiveLinkLimit: getVetActiveLinkLimit(effectivePlan),
        freeLinkTtlDays: FREE_VET_LINK_TTL_DAYS,
        plusLinkTtlDays: PRO_VET_LINK_TTL_DAYS,
        effectiveLinkTtlDays: getVetLinkTtlDays(effectivePlan),
        activeLinkCount: activeLinks.length,
        canCreateMoreLinks: activeLinks.length < getVetActiveLinkLimit(effectivePlan),
      },
    })
  } catch (err) {
    next(err)
  }
})

// Create a public shareable vet summary link (Owner or Co-parent)
vetSummaryRouter.post('/pets/:petId/links', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = createShareLinkSchema.safeParse(req.body ?? {})
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || 'Invalid share link options',
        'VALIDATION_ERROR',
      )
    }

    const userId = req.user!.id
    const viewerPlan = req.user!.plan
    const petId = String(req.params.petId)
    const now = new Date()

    const created = await prisma.$transaction(async (tx) => {
      // Lock parent pet row to serialize concurrent link creation against active-link quota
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

      const [owner, activeCount] = await Promise.all([
        lockedPet.user_id === userId
          ? Promise.resolve({ plan: viewerPlan, planExpiresAt: null })
          : tx.user.findUnique({
              where: { id: lockedPet.user_id },
              select: { plan: true, planExpiresAt: true },
            }),
        tx.vetShareLink.count({
          where: {
            petId,
            revokedAt: null,
            expiresAt: { gt: now },
          },
        }),
      ])

      const ownerActivePlan = resolveActivePlan(owner?.plan, owner?.planExpiresAt, now)
      const effectivePlan = resolveEffectivePlan(ownerActivePlan, viewerPlan)
      assertVetSummaryRangeAllowed(parsed.data.rangeDays, effectivePlan)
      assertVetShareLinkCapacity(activeCount, effectivePlan)

      const expiresAt = computeVetLinkExpiresAt(effectivePlan, now)
      const label = parsed.data.label && parsed.data.label.length > 0 ? parsed.data.label : null

      for (let attempt = 0; attempt < 5; attempt++) {
        const token = generateVetShareToken()
        try {
          return await tx.vetShareLink.create({
            data: {
              petId,
              createdById: userId,
              token,
              label,
              rangeDays: parsed.data.rangeDays,
              includePhotos: parsed.data.includePhotos,
              expiresAt,
            },
            select: {
              id: true,
              token: true,
              label: true,
              rangeDays: true,
              includePhotos: true,
              expiresAt: true,
              viewCount: true,
              lastViewedAt: true,
              createdAt: true,
            },
          })
        } catch (err) {
          if (isPrismaErrorCode(err, 'P2002')) continue
          throw err
        }
      }

      throw new HttpError(500, 'Could not generate a unique share link. Please try again.', 'INTERNAL_ERROR')
    })

    res.status(201).json({
      link: {
        id: created.id,
        token: created.token,
        label: created.label,
        rangeDays: created.rangeDays,
        includePhotos: created.includePhotos,
        expiresAt: created.expiresAt.toISOString(),
        viewCount: created.viewCount,
        lastViewedAt: created.lastViewedAt ? created.lastViewedAt.toISOString() : null,
        createdAt: created.createdAt.toISOString(),
      },
    })
  } catch (err) {
    next(err)
  }
})

// Revoke an active public share link (pet owner or link creator)
vetSummaryRouter.delete(
  '/pets/:petId/links/:linkId',
  requireAuth,
  async (req: AuthedRequest, res, next) => {
    try {
      const userId = req.user!.id
      const petId = String(req.params.petId)
      const linkId = String(req.params.linkId)

      const updated = await prisma.vetShareLink.updateMany({
        where: {
          id: linkId,
          petId,
          revokedAt: null,
          OR: [{ createdById: userId }, { pet: { userId } }],
        },
        data: { revokedAt: new Date() },
      })

      if (updated.count === 0) {
        throw new HttpError(404, 'Active share link not found', 'NOT_FOUND')
      }

      res.json({ ok: true })
    } catch (err) {
      next(err)
    }
  },
)
