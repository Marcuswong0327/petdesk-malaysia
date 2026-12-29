import { Router } from 'express'
import { z } from 'zod'
import { requireAuth, type AuthedRequest } from '../middleware/auth.js'
import { HttpError } from '../lib/errors.js'
import {
  createPlusPaymentRequest,
  getBillingSummaryForUser,
  getPlansCatalog,
} from '../services/billingService.js'

const createPaymentRequestSchema = z.object({
  interval: z.enum(['MONTHLY', 'YEARLY']),
  receipt: z.object({
    objectKey: z.string().trim().min(1).max(300),
    url: z.string().trim().url().max(1000),
  }),
  note: z.string().trim().max(300).nullable().optional(),
})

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

billingRouter.post('/payment-requests', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = createPaymentRequestSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || 'Invalid payment request',
        'VALIDATION_ERROR',
      )
    }

    const result = await createPlusPaymentRequest({
      userId: req.user!.id,
      interval: parsed.data.interval,
      receipt: parsed.data.receipt,
      note: parsed.data.note,
    })

    res.status(201).json(result)
  } catch (err) {
    next(err)
  }
})
