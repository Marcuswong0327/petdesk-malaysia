import { Router } from 'express'
import { requireAuth, type AuthedRequest } from '../middleware/auth.js'
import { HttpError } from '../lib/errors.js'
import {
  getBillingSummaryForUser,
  getPlansCatalog,
} from '../services/billingService.js'

export const billingRouter = Router()

billingRouter.get('/plans', (_req, res) => {
  res.json(getPlansCatalog())
})

billingRouter.get('/me', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const summary = await getBillingSummaryForUser(req.user!.id)
    res.json(summary)
  } catch (err) {
    next(err)
  }
})

billingRouter.post('/payment-requests', requireAuth, (_req: AuthedRequest, _res, next) => {
  next(
    new HttpError(
      503,
      'Online checkout is coming soon. Please contact the founder on WhatsApp to upgrade.',
      'CHECKOUT_DISABLED',
    ),
  )
})
