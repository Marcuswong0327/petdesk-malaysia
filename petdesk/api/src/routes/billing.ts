import { Router } from 'express'
import { requireAuth, type AuthedRequest } from '../middleware/auth.js'
import { getBillingSummaryForUser, getPlansCatalog } from '../services/billingService.js'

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
