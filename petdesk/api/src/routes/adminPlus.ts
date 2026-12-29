import { Router } from 'express'
import { z } from 'zod'
import { requireAdmin, type AuthedRequest } from '../middleware/auth.js'
import { HttpError } from '../lib/errors.js'
import {
  approveAdminPlusPaymentRequest,
  getAdminPlusPendingCount,
  grantAdminPlus,
  listAdminPlusPaymentRequests,
  listAdminPlusUsers,
  rejectAdminPlusPaymentRequest,
  revokeAdminPlus,
} from '../services/billingService.js'

const listQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  filter: z.enum(['all', 'plus']).default('all'),
  limit: z.coerce.number().int().min(1).max(50).default(30),
})

const requestsQuerySchema = z.object({
  status: z.enum(['ALL', 'PENDING', 'APPROVED', 'REJECTED']).default('PENDING'),
  limit: z.coerce.number().int().min(1).max(50).default(40),
})

const grantBodySchema = z.object({
  interval: z.enum(['MONTHLY', 'YEARLY']),
  bonusDays: z.coerce.number().int().min(0).max(30).optional().default(0),
})

const approveBodySchema = z.object({
  bonusDays: z.coerce.number().int().min(0).max(30).optional().default(0),
  adminNote: z.string().trim().max(300).nullable().optional(),
})

const rejectBodySchema = z.object({
  adminNote: z.string().trim().max(300).nullable().optional(),
})

export const adminPlusRouter = Router()

adminPlusRouter.get('/plus/pending-count', requireAdmin, async (_req: AuthedRequest, res, next) => {
  try {
    const pendingCount = await getAdminPlusPendingCount()
    res.json({ pendingCount })
  } catch (err) {
    next(err)
  }
})

adminPlusRouter.get('/plus/requests', requireAdmin, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = requestsQuerySchema.safeParse(req.query)
    if (!parsed.success) {
      throw new HttpError(400, 'Invalid query parameters', 'VALIDATION_ERROR')
    }
    const result = await listAdminPlusPaymentRequests(parsed.data)
    res.json(result)
  } catch (err) {
    next(err)
  }
})

adminPlusRouter.post(
  '/plus/requests/:requestId/approve',
  requireAdmin,
  async (req: AuthedRequest, res, next) => {
    try {
      const requestId = String(req.params.requestId ?? '').trim()
      if (!requestId) {
        throw new HttpError(400, 'Request ID is required', 'VALIDATION_ERROR')
      }
      const parsed = approveBodySchema.safeParse(req.body ?? {})
      if (!parsed.success) {
        throw new HttpError(400, 'Invalid approval payload', 'VALIDATION_ERROR')
      }
      const result = await approveAdminPlusPaymentRequest({
        requestId,
        adminUserId: req.user?.id ?? null,
        bonusDays: parsed.data.bonusDays,
        adminNote: parsed.data.adminNote,
      })
      res.json(result)
    } catch (err) {
      next(err)
    }
  },
)

adminPlusRouter.post(
  '/plus/requests/:requestId/reject',
  requireAdmin,
  async (req: AuthedRequest, res, next) => {
    try {
      const requestId = String(req.params.requestId ?? '').trim()
      if (!requestId) {
        throw new HttpError(400, 'Request ID is required', 'VALIDATION_ERROR')
      }
      const parsed = rejectBodySchema.safeParse(req.body ?? {})
      if (!parsed.success) {
        throw new HttpError(400, 'Invalid rejection payload', 'VALIDATION_ERROR')
      }
      const result = await rejectAdminPlusPaymentRequest({
        requestId,
        adminUserId: req.user?.id ?? null,
        adminNote: parsed.data.adminNote,
      })
      res.json(result)
    } catch (err) {
      next(err)
    }
  },
)

adminPlusRouter.get('/plus/users', requireAdmin, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = listQuerySchema.safeParse(req.query)
    if (!parsed.success) {
      throw new HttpError(400, 'Invalid query parameters', 'VALIDATION_ERROR')
    }
    const result = await listAdminPlusUsers(parsed.data)
    res.json(result)
  } catch (err) {
    next(err)
  }
})

adminPlusRouter.post(
  '/plus/users/:userId/grant',
  requireAdmin,
  async (req: AuthedRequest, res, next) => {
    try {
      const userId = String(req.params.userId ?? '').trim()
      if (!userId) {
        throw new HttpError(400, 'User ID is required', 'VALIDATION_ERROR')
      }
      const parsed = grantBodySchema.safeParse(req.body)
      if (!parsed.success) {
        throw new HttpError(400, 'Invalid grant payload', 'VALIDATION_ERROR')
      }
      const result = await grantAdminPlus({
        userId,
        interval: parsed.data.interval,
        bonusDays: parsed.data.bonusDays,
      })
      res.json(result)
    } catch (err) {
      next(err)
    }
  },
)

adminPlusRouter.post(
  '/plus/users/:userId/revoke',
  requireAdmin,
  async (req: AuthedRequest, res, next) => {
    try {
      const userId = String(req.params.userId ?? '').trim()
      if (!userId) {
        throw new HttpError(400, 'User ID is required', 'VALIDATION_ERROR')
      }
      const result = await revokeAdminPlus(userId)
      res.json(result)
    } catch (err) {
      next(err)
    }
  },
)
