import { Router } from 'express'
import { z } from 'zod'
import { requireAdmin, type AuthedRequest } from '../middleware/auth.js'
import { HttpError } from '../lib/errors.js'
import { REDEMPTION_STATUSES, REWARD_CATEGORIES } from '../lib/rewardRules.js'
import {
  createAdminRewardItem,
  getAdminRedemptions,
  getAdminRewardsOverview,
  resetMonthlyRewardStock,
  reviewAdminRedemption,
  updateAdminRewardItem,
} from '../services/rewardsService.js'

const imageUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine(
    (val) => val.startsWith('/') || /^https?:\/\//i.test(val),
    'Image URL must be an http(s) URL or relative path starting with /',
  )

const createItemSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(2)
    .max(60)
    .regex(/^[a-z0-9-]+$/i, 'Slug may only contain letters, numbers, and hyphens'),
  title: z.string().trim().min(2).max(120),
  description: z.string().trim().min(2).max(400),
  category: z.enum(REWARD_CATEGORIES).default('UNIVERSAL'),
  imageUrl: imageUrlSchema.nullable().optional(),
  pointsCost: z.coerce.number().int().min(50).max(100_000),
  monthlyCap: z.coerce.number().int().min(0).max(1000).default(5),
  stockRemaining: z.coerce.number().int().min(0).max(1000).optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.coerce.number().int().min(0).max(999).optional(),
  shopeeReferenceUrl: z.string().trim().url().max(500).nullable().optional(),
})

const updateItemSchema = z.object({
  title: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().min(2).max(400).optional(),
  category: z.enum(REWARD_CATEGORIES).optional(),
  imageUrl: imageUrlSchema.nullable().optional(),
  pointsCost: z.coerce.number().int().min(50).max(100_000).optional(),
  monthlyCap: z.coerce.number().int().min(0).max(1000).optional(),
  stockRemaining: z.coerce.number().int().min(0).max(1000).optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.coerce.number().int().min(0).max(999).optional(),
  shopeeReferenceUrl: z.string().trim().url().max(500).nullable().optional(),
})

const listRedemptionsQuerySchema = z.object({
  status: z.enum(['ALL', ...REDEMPTION_STATUSES]).default('ALL'),
  limit: z.coerce.number().int().min(1).max(200).default(100),
})

const reviewRedemptionSchema = z.object({
  status: z.enum(['APPROVED', 'SHIPPED', 'REJECTED']),
  trackingNumber: z.string().trim().max(120).nullable().optional(),
  adminNote: z.string().trim().max(400).nullable().optional(),
})

export const adminRewardsRouter = Router()

adminRewardsRouter.get('/rewards/overview', requireAdmin, async (_req: AuthedRequest, res, next) => {
  try {
    const overview = await getAdminRewardsOverview()
    res.json(overview)
  } catch (err) {
    next(err)
  }
})

adminRewardsRouter.post('/rewards/items', requireAdmin, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = createItemSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || 'Invalid reward item payload',
        'VALIDATION_ERROR',
      )
    }
    const item = await createAdminRewardItem(parsed.data)
    res.status(201).json({ item })
  } catch (err) {
    next(err)
  }
})

adminRewardsRouter.patch(
  '/rewards/items/:itemId',
  requireAdmin,
  async (req: AuthedRequest, res, next) => {
    try {
      const parsed = updateItemSchema.safeParse(req.body)
      if (!parsed.success) {
        throw new HttpError(
          400,
          parsed.error.issues[0]?.message || 'Invalid reward item update',
          'VALIDATION_ERROR',
        )
      }
      const itemId = String(req.params.itemId ?? '').trim()
      if (!itemId) {
        throw new HttpError(400, 'Item ID is required', 'VALIDATION_ERROR')
      }
      const item = await updateAdminRewardItem(itemId, parsed.data)
      res.json({ item })
    } catch (err) {
      next(err)
    }
  },
)

adminRewardsRouter.post(
  '/rewards/items/reset-monthly-stock',
  requireAdmin,
  async (_req: AuthedRequest, res, next) => {
    try {
      const result = await resetMonthlyRewardStock()
      res.json(result)
    } catch (err) {
      next(err)
    }
  },
)

adminRewardsRouter.get(
  '/rewards/redemptions',
  requireAdmin,
  async (req: AuthedRequest, res, next) => {
    try {
      const parsed = listRedemptionsQuerySchema.safeParse(req.query)
      if (!parsed.success) {
        throw new HttpError(400, 'Invalid query parameters', 'VALIDATION_ERROR')
      }
      const data = await getAdminRedemptions(parsed.data)
      res.json(data)
    } catch (err) {
      next(err)
    }
  },
)

adminRewardsRouter.patch(
  '/rewards/redemptions/:redemptionId',
  requireAdmin,
  async (req: AuthedRequest, res, next) => {
    try {
      const parsed = reviewRedemptionSchema.safeParse(req.body)
      if (!parsed.success) {
        throw new HttpError(
          400,
          parsed.error.issues[0]?.message || 'Invalid redemption review payload',
          'VALIDATION_ERROR',
        )
      }
      const redemptionId = String(req.params.redemptionId ?? '').trim()
      if (!redemptionId) {
        throw new HttpError(400, 'Redemption ID is required', 'VALIDATION_ERROR')
      }
      const redemption = await reviewAdminRedemption(redemptionId, parsed.data)
      res.json({ redemption })
    } catch (err) {
      next(err)
    }
  },
)
