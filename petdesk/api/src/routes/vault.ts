import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { requireAuth, type AuthedRequest } from '../middleware/auth.js'
import { HttpError } from '../lib/errors.js'
import { parseCalendarDateInput } from '../lib/galleryRules.js'
import { isProPlan } from '../lib/petSharingRules.js'
import {
  assertHealthRecordLimit,
  assertMonthlyExpenseLimit,
  assertYearlyExpenseInsightsAllowed,
  buildExpenseBreakdown,
  EXPENSE_CATEGORIES,
  FREE_HEALTH_RECORD_LIMIT,
  FREE_MONTHLY_EXPENSE_LIMIT,
  getHealthRecordLimit,
  getMonthlyExpenseLimit,
  getUtcMonthBounds,
  getUtcYearBounds,
  HEALTH_RECORD_TYPES,
  MAX_EXPENSE_AMOUNT_CENTS,
  parseMonthKeyOrCurrent,
  PRO_HEALTH_RECORD_LIMIT,
  PRO_MONTHLY_EXPENSE_LIMIT,
  toUtcMonthKey,
} from '../lib/vaultRules.js'

const createHealthRecordSchema = z.object({
  recordType: z.enum(HEALTH_RECORD_TYPES),
  title: z.string().trim().min(1, 'Record title is required').max(100),
  providerName: z.string().trim().max(80).nullable().optional(),
  referenceNo: z.string().trim().max(80).nullable().optional(),
  recordedAt: z.string().trim().min(1, 'Record date is required').max(40),
  expiresAt: z.string().trim().max(40).nullable().optional(),
  note: z.string().trim().max(1000).nullable().optional(),
  attachment: z
    .object({
      objectKey: z.string().min(1).max(500),
      url: z.string().url().max(1000),
    })
    .nullable()
    .optional(),
})

const updateHealthRecordSchema = createHealthRecordSchema.partial()

const createExpenseSchema = z.object({
  category: z.enum(EXPENSE_CATEGORIES),
  title: z.string().trim().min(1, 'Expense title is required').max(100),
  amountCents: z.number().int().positive('Amount must be greater than 0').max(MAX_EXPENSE_AMOUNT_CENTS),
  spentAt: z.string().trim().min(1, 'Expense date is required').max(40),
  vendorName: z.string().trim().max(80).nullable().optional(),
  note: z.string().trim().max(500).nullable().optional(),
  receipt: z
    .object({
      objectKey: z.string().min(1).max(500),
      url: z.string().url().max(1000),
    })
    .nullable()
    .optional(),
})

const updateExpenseSchema = createExpenseSchema.partial()

const HEALTH_RECORD_SELECT = {
  id: true,
  petId: true,
  userId: true,
  recordType: true,
  title: true,
  providerName: true,
  referenceNo: true,
  recordedAt: true,
  expiresAt: true,
  note: true,
  attachmentObjectKey: true,
  attachmentUrl: true,
  createdAt: true,
  user: {
    select: { id: true, displayName: true },
  },
} as const

const EXPENSE_SELECT = {
  id: true,
  petId: true,
  userId: true,
  category: true,
  title: true,
  amountCents: true,
  currency: true,
  spentAt: true,
  vendorName: true,
  note: true,
  receiptObjectKey: true,
  receiptUrl: true,
  createdAt: true,
  user: {
    select: { id: true, displayName: true },
  },
} as const

function resolveEffectivePlan(
  ownerPlan: string | null | undefined,
  viewerPlan: string | null | undefined,
): string {
  return isProPlan(ownerPlan) || isProPlan(viewerPlan) ? 'PRO' : 'FREE'
}

function serializeRecord(r: {
  id: string
  petId: string
  recordType: string
  title: string
  providerName: string | null
  referenceNo: string | null
  recordedAt: Date
  expiresAt: Date | null
  note: string | null
  attachmentObjectKey: string | null
  attachmentUrl: string | null
  createdAt: Date
  user: { id: string; displayName: string }
}) {
  return {
    id: r.id,
    petId: r.petId,
    recordType: r.recordType,
    title: r.title,
    providerName: r.providerName,
    referenceNo: r.referenceNo,
    recordedAt: r.recordedAt.toISOString().slice(0, 10),
    expiresAt: r.expiresAt ? r.expiresAt.toISOString().slice(0, 10) : null,
    note: r.note,
    attachmentObjectKey: r.attachmentObjectKey,
    attachmentUrl: r.attachmentUrl,
    createdAt: r.createdAt.toISOString(),
    createdBy: r.user,
  }
}

function serializeExpense(e: {
  id: string
  petId: string
  category: string
  title: string
  amountCents: number
  currency: string
  spentAt: Date
  vendorName: string | null
  note: string | null
  receiptObjectKey: string | null
  receiptUrl: string | null
  createdAt: Date
  user: { id: string; displayName: string }
}) {
  return {
    id: e.id,
    petId: e.petId,
    category: e.category,
    title: e.title,
    amountCents: e.amountCents,
    currency: e.currency,
    spentAt: e.spentAt.toISOString().slice(0, 10),
    vendorName: e.vendorName,
    note: e.note,
    receiptObjectKey: e.receiptObjectKey,
    receiptUrl: e.receiptUrl,
    createdAt: e.createdAt.toISOString(),
    createdBy: e.user,
  }
}

export const vaultRouter = Router()

// --- HEALTH RECORDS ---

vaultRouter.get('/pets/:petId/records', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.id
    const petId = String(req.params.petId)

    const pet = await prisma.pet.findFirst({
      where: {
        id: petId,
        OR: [{ userId }, { members: { some: { userId } } }],
      },
      select: {
        id: true,
        user: { select: { plan: true } },
      },
    })
    if (!pet) {
      throw new HttpError(404, 'Pet not found', 'NOT_FOUND')
    }

    const effectivePlan = resolveEffectivePlan(pet.user.plan, req.user!.plan)
    const rows = await prisma.petHealthRecord.findMany({
      where: { petId, deletedAt: null },
      select: HEALTH_RECORD_SELECT,
      orderBy: [{ recordedAt: 'desc' }, { id: 'desc' }],
      take: PRO_HEALTH_RECORD_LIMIT,
    })

    const effectiveLimit = getHealthRecordLimit(effectivePlan)

    res.json({
      items: rows.map(serializeRecord),
      quota: {
        currentCount: rows.length,
        freeLimit: FREE_HEALTH_RECORD_LIMIT,
        plusLimit: PRO_HEALTH_RECORD_LIMIT,
        effectiveLimit,
        plan: effectivePlan,
        canAddMore: rows.length < effectiveLimit,
      },
    })
  } catch (err) {
    next(err)
  }
})

vaultRouter.post('/pets/:petId/records', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = createHealthRecordSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || 'Invalid health record',
        'VALIDATION_ERROR',
      )
    }

    const userId = req.user!.id
    const viewerPlan = req.user!.plan
    const petId = String(req.params.petId)
    const recordedAt = parseCalendarDateInput(parsed.data.recordedAt, 'recordedAt')
    const expiresAt =
      parsed.data.expiresAt && parsed.data.expiresAt.length > 0
        ? parseCalendarDateInput(parsed.data.expiresAt, 'expiresAt')
        : null

    const created = await prisma.$transaction(async (tx) => {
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

      const [owner, existingCount] = await Promise.all([
        lockedPet.user_id === userId
          ? Promise.resolve({ plan: viewerPlan })
          : tx.user.findUnique({
              where: { id: lockedPet.user_id },
              select: { plan: true },
            }),
        tx.petHealthRecord.count({
          where: { petId, deletedAt: null },
        }),
      ])

      const effectivePlan = resolveEffectivePlan(owner?.plan, viewerPlan)
      assertHealthRecordLimit(existingCount, effectivePlan)

      return tx.petHealthRecord.create({
        data: {
          petId,
          userId,
          recordType: parsed.data.recordType,
          title: parsed.data.title,
          providerName: parsed.data.providerName || null,
          referenceNo: parsed.data.referenceNo || null,
          recordedAt,
          expiresAt,
          note: parsed.data.note || null,
          attachmentObjectKey: parsed.data.attachment?.objectKey ?? null,
          attachmentUrl: parsed.data.attachment?.url ?? null,
        },
        select: HEALTH_RECORD_SELECT,
      })
    })

    res.status(201).json({ record: serializeRecord(created) })
  } catch (err) {
    next(err)
  }
})

vaultRouter.patch(
  '/pets/:petId/records/:recordId',
  requireAuth,
  async (req: AuthedRequest, res, next) => {
    try {
      const parsed = updateHealthRecordSchema.safeParse(req.body)
      if (!parsed.success) {
        throw new HttpError(
          400,
          parsed.error.issues[0]?.message || 'Invalid health record update',
          'VALIDATION_ERROR',
        )
      }

      const userId = req.user!.id
      const petId = String(req.params.petId)
      const recordId = String(req.params.recordId)

      const existing = await prisma.petHealthRecord.findFirst({
        where: {
          id: recordId,
          petId,
          deletedAt: null,
          OR: [{ userId }, { pet: { userId } }],
        },
        select: { id: true },
      })
      if (!existing) {
        throw new HttpError(404, 'Health record not found', 'NOT_FOUND')
      }

      const data: {
        recordType?: string
        title?: string
        providerName?: string | null
        referenceNo?: string | null
        recordedAt?: Date
        expiresAt?: Date | null
        note?: string | null
        attachmentObjectKey?: string | null
        attachmentUrl?: string | null
      } = {}

      if (parsed.data.recordType !== undefined) data.recordType = parsed.data.recordType
      if (parsed.data.title !== undefined) data.title = parsed.data.title
      if (parsed.data.providerName !== undefined) {
        data.providerName = parsed.data.providerName || null
      }
      if (parsed.data.referenceNo !== undefined) {
        data.referenceNo = parsed.data.referenceNo || null
      }
      if (parsed.data.recordedAt !== undefined) {
        data.recordedAt = parseCalendarDateInput(parsed.data.recordedAt, 'recordedAt')
      }
      if (parsed.data.expiresAt !== undefined) {
        data.expiresAt =
          parsed.data.expiresAt && parsed.data.expiresAt.length > 0
            ? parseCalendarDateInput(parsed.data.expiresAt, 'expiresAt')
            : null
      }
      if (parsed.data.note !== undefined) data.note = parsed.data.note || null
      if (parsed.data.attachment !== undefined) {
        data.attachmentObjectKey = parsed.data.attachment?.objectKey ?? null
        data.attachmentUrl = parsed.data.attachment?.url ?? null
      }

      const updated = await prisma.petHealthRecord.update({
        where: { id: existing.id },
        data,
        select: HEALTH_RECORD_SELECT,
      })

      res.json({ record: serializeRecord(updated) })
    } catch (err) {
      next(err)
    }
  },
)

vaultRouter.delete(
  '/pets/:petId/records/:recordId',
  requireAuth,
  async (req: AuthedRequest, res, next) => {
    try {
      const userId = req.user!.id
      const petId = String(req.params.petId)
      const recordId = String(req.params.recordId)

      const updated = await prisma.petHealthRecord.updateMany({
        where: {
          id: recordId,
          petId,
          deletedAt: null,
          OR: [{ userId }, { pet: { userId } }],
        },
        data: { deletedAt: new Date() },
      })

      if (updated.count === 0) {
        throw new HttpError(404, 'Health record not found', 'NOT_FOUND')
      }

      res.json({ ok: true })
    } catch (err) {
      next(err)
    }
  },
)

// --- EXPENSES ---

vaultRouter.get('/pets/:petId/expenses', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.id
    const petId = String(req.params.petId)
    const period = req.query.period === 'year' ? 'year' : 'month'
    const monthKey = parseMonthKeyOrCurrent(
      typeof req.query.month === 'string' ? req.query.month : undefined,
    )
    const yearNum = Number(monthKey.slice(0, 4))

    const pet = await prisma.pet.findFirst({
      where: {
        id: petId,
        OR: [{ userId }, { members: { some: { userId } } }],
      },
      select: {
        id: true,
        user: { select: { plan: true } },
      },
    })
    if (!pet) {
      throw new HttpError(404, 'Pet not found', 'NOT_FOUND')
    }

    const effectivePlan = resolveEffectivePlan(pet.user.plan, req.user!.plan)
    if (period === 'year') {
      assertYearlyExpenseInsightsAllowed(effectivePlan)
    }

    const range = period === 'year' ? getUtcYearBounds(yearNum) : getUtcMonthBounds(monthKey)
    const monthBounds = getUtcMonthBounds(monthKey)

    const [rows, monthCount] = await Promise.all([
      prisma.petExpense.findMany({
        where: {
          petId,
          deletedAt: null,
          spentAt: { gte: range.start, lt: range.end },
        },
        select: EXPENSE_SELECT,
        orderBy: [{ spentAt: 'desc' }, { id: 'desc' }],
        take: period === 'year' ? 500 : PRO_MONTHLY_EXPENSE_LIMIT,
      }),
      prisma.petExpense.count({
        where: {
          petId,
          deletedAt: null,
          spentAt: { gte: monthBounds.start, lt: monthBounds.end },
        },
      }),
    ])

    const breakdown = buildExpenseBreakdown(rows)
    const effectiveMonthlyLimit = getMonthlyExpenseLimit(effectivePlan)

    res.json({
      period,
      monthKey,
      year: yearNum,
      currency: 'MYR',
      totalCents: breakdown.totalCents,
      count: rows.length,
      byCategory: breakdown.byCategory,
      items: rows.map(serializeExpense),
      quota: {
        monthKey,
        currentMonthCount: monthCount,
        freeMonthlyLimit: FREE_MONTHLY_EXPENSE_LIMIT,
        plusMonthlyLimit: PRO_MONTHLY_EXPENSE_LIMIT,
        effectiveMonthlyLimit,
        plan: effectivePlan,
        canAddMoreThisMonth: monthCount < effectiveMonthlyLimit,
        canViewYearly: isProPlan(effectivePlan),
      },
    })
  } catch (err) {
    next(err)
  }
})

vaultRouter.post('/pets/:petId/expenses', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = createExpenseSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || 'Invalid expense',
        'VALIDATION_ERROR',
      )
    }

    const userId = req.user!.id
    const viewerPlan = req.user!.plan
    const petId = String(req.params.petId)
    const spentAt = parseCalendarDateInput(parsed.data.spentAt, 'spentAt')
    const monthKey = toUtcMonthKey(spentAt)
    const monthBounds = getUtcMonthBounds(monthKey)

    const created = await prisma.$transaction(async (tx) => {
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

      const [owner, monthCount] = await Promise.all([
        lockedPet.user_id === userId
          ? Promise.resolve({ plan: viewerPlan })
          : tx.user.findUnique({
              where: { id: lockedPet.user_id },
              select: { plan: true },
            }),
        tx.petExpense.count({
          where: {
            petId,
            deletedAt: null,
            spentAt: { gte: monthBounds.start, lt: monthBounds.end },
          },
        }),
      ])

      const effectivePlan = resolveEffectivePlan(owner?.plan, viewerPlan)
      assertMonthlyExpenseLimit(monthCount, effectivePlan)

      return tx.petExpense.create({
        data: {
          petId,
          userId,
          category: parsed.data.category,
          title: parsed.data.title,
          amountCents: parsed.data.amountCents,
          currency: 'MYR',
          spentAt,
          vendorName: parsed.data.vendorName || null,
          note: parsed.data.note || null,
          receiptObjectKey: parsed.data.receipt?.objectKey ?? null,
          receiptUrl: parsed.data.receipt?.url ?? null,
        },
        select: EXPENSE_SELECT,
      })
    })

    res.status(201).json({ expense: serializeExpense(created) })
  } catch (err) {
    next(err)
  }
})

vaultRouter.patch(
  '/pets/:petId/expenses/:expenseId',
  requireAuth,
  async (req: AuthedRequest, res, next) => {
    try {
      const parsed = updateExpenseSchema.safeParse(req.body)
      if (!parsed.success) {
        throw new HttpError(
          400,
          parsed.error.issues[0]?.message || 'Invalid expense update',
          'VALIDATION_ERROR',
        )
      }

      const userId = req.user!.id
      const viewerPlan = req.user!.plan
      const petId = String(req.params.petId)
      const expenseId = String(req.params.expenseId)

      const updated = await prisma.$transaction(async (tx) => {
        const existing = await tx.petExpense.findFirst({
          where: {
            id: expenseId,
            petId,
            deletedAt: null,
            OR: [{ userId }, { pet: { userId } }],
          },
          select: {
            id: true,
            petId: true,
            spentAt: true,
            pet: {
              select: {
                userId: true,
                user: { select: { plan: true } },
              },
            },
          },
        })

        if (!existing) {
          throw new HttpError(404, 'Expense not found', 'NOT_FOUND')
        }

        let nextSpentAt: Date | undefined
        if (parsed.data.spentAt !== undefined) {
          nextSpentAt = parseCalendarDateInput(parsed.data.spentAt, 'spentAt')
          const oldMonthKey = toUtcMonthKey(existing.spentAt)
          const newMonthKey = toUtcMonthKey(nextSpentAt)

          if (newMonthKey !== oldMonthKey) {
            await tx.$queryRaw<Array<{ id: string }>>`
              SELECT id FROM "pets" WHERE id = ${existing.petId} FOR UPDATE
            `
            const destBounds = getUtcMonthBounds(newMonthKey)
            const destCount = await tx.petExpense.count({
              where: {
                petId: existing.petId,
                deletedAt: null,
                spentAt: { gte: destBounds.start, lt: destBounds.end },
              },
            })
            const effectivePlan = resolveEffectivePlan(existing.pet.user.plan, viewerPlan)
            assertMonthlyExpenseLimit(destCount, effectivePlan)
          }
        }

        const data: {
          category?: string
          title?: string
          amountCents?: number
          spentAt?: Date
          vendorName?: string | null
          note?: string | null
          receiptObjectKey?: string | null
          receiptUrl?: string | null
        } = {}

        if (parsed.data.category !== undefined) data.category = parsed.data.category
        if (parsed.data.title !== undefined) data.title = parsed.data.title
        if (parsed.data.amountCents !== undefined) data.amountCents = parsed.data.amountCents
        if (nextSpentAt !== undefined) data.spentAt = nextSpentAt
        if (parsed.data.vendorName !== undefined) data.vendorName = parsed.data.vendorName || null
        if (parsed.data.note !== undefined) data.note = parsed.data.note || null
        if (parsed.data.receipt !== undefined) {
          data.receiptObjectKey = parsed.data.receipt?.objectKey ?? null
          data.receiptUrl = parsed.data.receipt?.url ?? null
        }

        return tx.petExpense.update({
          where: { id: existing.id },
          data,
          select: EXPENSE_SELECT,
        })
      })

      res.json({ expense: serializeExpense(updated) })
    } catch (err) {
      next(err)
    }
  },
)

vaultRouter.delete(
  '/pets/:petId/expenses/:expenseId',
  requireAuth,
  async (req: AuthedRequest, res, next) => {
    try {
      const userId = req.user!.id
      const petId = String(req.params.petId)
      const expenseId = String(req.params.expenseId)

      const updated = await prisma.petExpense.updateMany({
        where: {
          id: expenseId,
          petId,
          deletedAt: null,
          OR: [{ userId }, { pet: { userId } }],
        },
        data: { deletedAt: new Date() },
      })

      if (updated.count === 0) {
        throw new HttpError(404, 'Expense not found', 'NOT_FOUND')
      }

      res.json({ ok: true })
    } catch (err) {
      next(err)
    }
  },
)
