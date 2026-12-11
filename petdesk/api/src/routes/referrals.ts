import { Router } from 'express'
import { z } from 'zod'
import { requireAuth, type AuthedRequest } from '../middleware/auth.js'
import { HttpError } from '../lib/errors.js'
import {
  applyReferralCode,
  generateUserReferralCode,
  getMyReferralSummary,
  lookupReferralCodePublic,
} from '../services/referralService.js'

const applySchema = z.object({
  code: z.string().trim().min(3, 'Please enter a valid referral code.').max(24),
})

export const referralsRouter = Router()

referralsRouter.get('/lookup/:code', async (req, res, next) => {
  try {
    const rawCode = String(req.params.code ?? '')
    const result = await lookupReferralCodePublic(rawCode)
    if (!result) {
      throw new HttpError(404, 'Referral code not found', 'REFERRAL_CODE_NOT_FOUND')
    }
    res.json(result)
  } catch (err) {
    next(err)
  }
})

referralsRouter.get('/me', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const summary = await getMyReferralSummary(req.user!.id)
    res.json(summary)
  } catch (err) {
    next(err)
  }
})

referralsRouter.post('/generate', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const result = await generateUserReferralCode(req.user!.id)
    res.status(result.created ? 201 : 200).json(result)
  } catch (err) {
    next(err)
  }
})

referralsRouter.post('/apply', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = applySchema.safeParse(req.body)
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || 'Invalid referral code',
        'VALIDATION_ERROR',
      )
    }

    const result = await applyReferralCode(req.user!.id, parsed.data.code)
    res.json(result)
  } catch (err) {
    next(err)
  }
})
