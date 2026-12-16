import { Router } from 'express'
import { z } from 'zod'
import { requireAdmin, type AuthedRequest } from '../middleware/auth.js'
import { HttpError } from '../lib/errors.js'
import { FEEDBACK_CATEGORIES, FEEDBACK_STATUSES } from '../lib/feedbackRules.js'
import {
  getAdminFeedbackUnreadCount,
  listAdminFeedback,
  updateAdminFeedbackStatus,
} from '../services/feedbackService.js'

const listFeedbackQuerySchema = z.object({
  status: z.enum(['ALL', ...FEEDBACK_STATUSES]).default('ALL'),
  category: z.enum(['ALL', ...FEEDBACK_CATEGORIES]).default('ALL'),
  cursor: z.string().trim().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(25),
})

const updateStatusSchema = z.object({
  status: z.enum(FEEDBACK_STATUSES),
})

export const adminFeedbackRouter = Router()

adminFeedbackRouter.get(
  '/feedback/unread-count',
  requireAdmin,
  async (_req: AuthedRequest, res, next) => {
    try {
      const unreadCount = await getAdminFeedbackUnreadCount()
      res.json({ unreadCount })
    } catch (err) {
      next(err)
    }
  },
)

adminFeedbackRouter.get('/feedback', requireAdmin, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = listFeedbackQuerySchema.safeParse(req.query)
    if (!parsed.success) {
      throw new HttpError(400, 'Invalid query parameters', 'VALIDATION_ERROR')
    }

    const result = await listAdminFeedback(parsed.data)
    res.json(result)
  } catch (err) {
    next(err)
  }
})

adminFeedbackRouter.patch(
  '/feedback/:feedbackId',
  requireAdmin,
  async (req: AuthedRequest, res, next) => {
    try {
      const feedbackId = String(req.params.feedbackId ?? '').trim()
      if (!feedbackId) {
        throw new HttpError(400, 'Feedback ID is required', 'VALIDATION_ERROR')
      }

      const parsed = updateStatusSchema.safeParse(req.body)
      if (!parsed.success) {
        throw new HttpError(
          400,
          parsed.error.issues[0]?.message || 'Invalid status update',
          'VALIDATION_ERROR',
        )
      }

      const result = await updateAdminFeedbackStatus(feedbackId, parsed.data.status)
      res.json(result)
    } catch (err) {
      next(err)
    }
  },
)
