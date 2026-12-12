import { Router } from 'express'
import { z } from 'zod'
import { requireAuth, type AuthedRequest } from '../middleware/auth.js'
import { HttpError } from '../lib/errors.js'
import {
  getRewardsOverview,
  getUserPointLedger,
  redeemRewardItem,
} from '../services/rewardsService.js'

const ledgerQuerySchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(25),
})

const redeemBodySchema = z.object({
  rewardItemId: z.string().trim().min(1, 'Please select a reward item.'),
})

export const rewardsRouter = Router()

rewardsRouter.get('/overview', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const overview = await getRewardsOverview(req.user!.id)
    res.json(overview)
  } catch (err) {
    next(err)
  }
})

rewardsRouter.get('/ledger', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = ledgerQuerySchema.safeParse(req.query)
    if (!parsed.success) {
      throw new HttpError(400, 'Invalid query parameters', 'VALIDATION_ERROR')
    }
    const ledger = await getUserPointLedger(req.user!.id, parsed.data.cursor, parsed.data.limit)
    res.json(ledger)
  } catch (err) {
    next(err)
  }
})

rewardsRouter.post('/redeem', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = redeemBodySchema.safeParse(req.body)
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || 'Invalid redemption request',
        'VALIDATION_ERROR',
      )
    }
    const result = await redeemRewardItem(req.user!.id, parsed.data.rewardItemId)
    res.status(201).json(result)
  } catch (err) {
    next(err)
  }
})
