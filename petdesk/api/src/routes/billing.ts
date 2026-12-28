import { Router, type Request } from 'express'
import { z } from 'zod'
import { requireAuth, type AuthedRequest } from '../middleware/auth.js'
import { HttpError } from '../lib/errors.js'
import {
  BILLING_INTERVALS,
  parseDecimalAmountToCents,
  verifyHitPayWebhookSignature,
} from '../lib/billingRules.js'
import {
  completeDevOrderForUser,
  createPlusCheckout,
  fulfillSubscriptionOrder,
  getBillingSummaryForUser,
  getPlansCatalog,
  verifyAndSyncOrder,
} from '../services/billingService.js'

const checkoutBodySchema = z.object({
  interval: z.enum(BILLING_INTERVALS),
})

const devCompleteSchema = z
  .object({
    paymentMethod: z.string().trim().max(40).optional(),
  })
  .optional()

interface RawBodyRequest extends Request {
  rawBody?: Buffer
}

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

billingRouter.post('/checkout', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = checkoutBodySchema.safeParse(req.body)
    if (!parsed.success) {
      throw new HttpError(400, 'Please choose a Monthly or Yearly plan.', 'VALIDATION_ERROR')
    }

    const result = await createPlusCheckout(req.user!.id, parsed.data.interval)
    res.status(201).json(result)
  } catch (err) {
    next(err)
  }
})

billingRouter.post(
  '/orders/:orderId/verify',
  requireAuth,
  async (req: AuthedRequest, res, next) => {
    try {
      const orderId = String(req.params.orderId)
      const result = await verifyAndSyncOrder(req.user!.id, orderId)
      res.json(result)
    } catch (err) {
      next(err)
    }
  },
)

billingRouter.post(
  '/orders/:orderId/dev-complete',
  requireAuth,
  async (req: AuthedRequest, res, next) => {
    try {
      const orderId = String(req.params.orderId)
      const parsed = devCompleteSchema.safeParse(req.body)
      const result = await completeDevOrderForUser(
        req.user!.id,
        orderId,
        parsed.success ? parsed.data?.paymentMethod : undefined,
      )
      res.json(result)
    } catch (err) {
      next(err)
    }
  },
)

billingRouter.post('/hitpay/webhook', async (req: RawBodyRequest, res, next) => {
  try {
    const headerSignature = req.header('hitpay-signature') ?? null
    const bodyObj =
      req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : null

    const verified = verifyHitPayWebhookSignature({
      rawBody: req.rawBody ?? null,
      headerSignature,
      webhookSalt: process.env.HITPAY_WEBHOOK_SALT,
      formPayload: bodyObj,
      legacySalt: process.env.HITPAY_SALT,
    })

    if (!verified) {
      throw new HttpError(401, 'Invalid HitPay webhook signature', 'INVALID_WEBHOOK_SIGNATURE')
    }

    const payload =
      bodyObj?.data && typeof bodyObj.data === 'object'
        ? (bodyObj.data as Record<string, unknown>)
        : bodyObj ?? {}

    const status = String(payload.status ?? bodyObj?.status ?? '').toLowerCase()
    if (status !== 'completed' && status !== 'succeeded' && status !== 'paid') {
      res.status(200).json({ ok: true, ignored: true })
      return
    }

    const referenceNumber =
      typeof payload.reference_number === 'string' && payload.reference_number.trim()
        ? payload.reference_number.trim()
        : null
    const hitpayRequestId =
      typeof payload.payment_request_id === 'string' && payload.payment_request_id.trim()
        ? payload.payment_request_id.trim()
        : typeof payload.id === 'string' && payload.id.trim()
          ? payload.id.trim()
          : null
    const hitpayPaymentId =
      typeof payload.payment_id === 'string' && payload.payment_id.trim()
        ? payload.payment_id.trim()
        : null
    const paymentMethod =
      typeof payload.payment_type === 'string' && payload.payment_type.trim()
        ? payload.payment_type.trim()
        : typeof payload.payment_method === 'string' && payload.payment_method.trim()
          ? payload.payment_method.trim()
          : null

    const paidAmountCents = parseDecimalAmountToCents(
      (payload.amount as string | number | undefined) ??
        (bodyObj?.amount as string | number | undefined),
    )
    const currency =
      (typeof payload.currency === 'string' && payload.currency) ||
      (typeof bodyObj?.currency === 'string' && bodyObj.currency) ||
      null

    await fulfillSubscriptionOrder({
      orderId: referenceNumber,
      hitpayRequestId,
      hitpayPaymentId,
      paidAmountCents,
      currency,
      paymentMethod,
    })

    res.status(200).json({ ok: true })
  } catch (err) {
    next(err)
  }
})
