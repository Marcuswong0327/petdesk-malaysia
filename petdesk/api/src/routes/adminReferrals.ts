import { Router } from 'express'
import { z } from 'zod'
import { requireAdmin, type AuthedRequest } from '../middleware/auth.js'
import { HttpError } from '../lib/errors.js'
import { buildCsvDocument } from '../lib/referralRules.js'
import {
  getAdminReferralStats,
  getAdminReferrerUsers,
} from '../services/referralService.js'

const listQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  onlyWithReferrals: z
    .enum(['true', 'false'])
    .optional()
    .transform((val) => val === 'true'),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
})

export const adminReferralsRouter = Router()

adminReferralsRouter.get('/referrals', requireAdmin, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = listQuerySchema.safeParse(req.query)
    if (!parsed.success) {
      throw new HttpError(400, 'Invalid query parameters', 'VALIDATION_ERROR')
    }
    const overview = await getAdminReferralStats(parsed.data)
    res.json(overview)
  } catch (err) {
    next(err)
  }
})

adminReferralsRouter.get(
  '/referrals/export.csv',
  requireAdmin,
  async (req: AuthedRequest, res, next) => {
    try {
      const parsed = listQuerySchema.safeParse(req.query)
      if (!parsed.success) {
        throw new HttpError(400, 'Invalid query parameters', 'VALIDATION_ERROR')
      }

      const overview = await getAdminReferralStats({
        q: parsed.data.q,
        onlyWithReferrals: parsed.data.onlyWithReferrals,
        limit: 200,
        offset: 0,
      })

      const csv = buildCsvDocument(
        [
          'Referrer Name',
          'Email',
          'Referral Code',
          'Signups',
          'Added to Home Screen',
          'Notifications On',
          'Created Pet',
          'Shared First Post',
          'Commented Post',
          'Liked Post',
          'Comment & Like Post',
          'Qualified (All 5)',
          'Flagged Referred Users',
          'Referrer Flags',
        ],
        overview.items.map((item) => [
          item.displayName,
          item.email ?? '',
          item.referralCode ?? '',
          item.signupsCount,
          item.addedToHomeScreenCount,
          item.notificationsOnCount,
          item.createdPetCount,
          item.sharedPostCount,
          item.commentedPostCount,
          item.likedPostCount,
          item.commentedAndLikedCount,
          item.qualifiedCount,
          item.flaggedReferredCount,
          item.fraudFlags.join('; '),
        ]),
      )

      const dateTag = new Date().toISOString().slice(0, 10)
      res.setHeader('Content-Type', 'text/csv; charset=utf-8')
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="petdesk-referrals-${dateTag}.csv"`,
      )
      res.send(csv)
    } catch (err) {
      next(err)
    }
  },
)

adminReferralsRouter.get(
  '/referrals/:referrerId/users',
  requireAdmin,
  async (req: AuthedRequest, res, next) => {
    try {
      const referrerId = String(req.params.referrerId ?? '').trim()
      if (!referrerId) {
        throw new HttpError(400, 'Referrer ID is required', 'VALIDATION_ERROR')
      }
      const detail = await getAdminReferrerUsers(referrerId)
      res.json(detail)
    } catch (err) {
      next(err)
    }
  },
)
