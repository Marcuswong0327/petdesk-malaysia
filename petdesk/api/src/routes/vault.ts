import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { requireAuth, type AuthedRequest } from '../middleware/auth.js'
import { HttpError } from '../lib/errors.js'
import { parseCalendarDateInput } from '../lib/galleryRules.js'
import { resolveActivePlan } from '../lib/billingRules.js'
import { isProPlan } from '../lib/petSharingRules.js'
import {
  assertMonthlyExpenseLimit,
  assertYearlyExpenseInsightsAllowed,
  buildExpenseBreakdown,
  EXPENSE_CATEGORIES,
  FREE_MONTHLY_EXPENSE_LIMIT,
  getMonthlyExpenseLimit,
  getUtcMonthBounds,
  getUtcYearBounds,
  MAX_EXPENSE_AMOUNT_CENTS,
  parseMonthKeyOrCurrent,
  PRO_MONTHLY_EXPENSE_LIMIT,
  toUtcMonthKey,
} from '../lib/vaultRules.js'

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
        user: { select: { plan: true, planExpiresAt: true } },
      },
    })
    if (!pet) {
      throw new HttpError(404, 'Pet not found', 'NOT_FOUND')
    }

    const ownerActivePlan = resolveActivePlan(pet.user.plan, pet.user.planExpiresAt)
    const effectivePlan = resolveEffectivePlan(ownerActivePlan, req.user!.plan)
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
          ? Promise.resolve({ plan: viewerPlan, planExpiresAt: null })
          : tx.user.findUnique({
              where: { id: lockedPet.user_id },
              select: { plan: true, planExpiresAt: true },
            }),
        tx.petExpense.count({
          where: {
            petId,
            deletedAt: null,
            spentAt: { gte: monthBounds.start, lt: monthBounds.end },
          },
        }),
      ])

      const ownerActivePlan = resolveActivePlan(owner?.plan, owner?.planExpiresAt)
      const effectivePlan = resolveEffectivePlan(ownerActivePlan, viewerPlan)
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
                user: { select: { plan: true, planExpiresAt: true } },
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
            const ownerActivePlan = resolveActivePlan(
              existing.pet.user.plan,
              existing.pet.user.planExpiresAt,
            )
            const effectivePlan = resolveEffectivePlan(ownerActivePlan, viewerPlan)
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
