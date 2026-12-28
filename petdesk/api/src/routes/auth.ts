import { Router } from 'express'
import { z } from 'zod'
import {
  extractVerifiedIdentity,
  toAuthedUser,
  upsertUserFromIdentity,
  USER_SELECT,
} from '../middleware/auth.js'
import { prisma } from '../lib/prisma.js'
import { CLIENT_ENVIRONMENTS, PUSH_PERMISSION_STATES } from '../lib/referralRules.js'
import { SUPPORTED_LOCALES, SUPPORTED_THEMES } from '../lib/userPreferences.js'
import {
  recordUserClientStatus,
  tryAutoApplyPendingReferral,
} from '../services/referralService.js'
import { syncUserStarterAndReferralRewards } from '../services/rewardsService.js'
import { getUserSocialCounts } from '../services/userSocialStats.js'

const syncBodySchema = z
  .object({
    isStandalone: z.boolean().optional(),
    clientEnv: z.enum(CLIENT_ENVIRONMENTS).optional(),
    pushPermission: z.enum(PUSH_PERMISSION_STATES).optional(),
    pendingReferralCode: z.string().trim().max(24).nullable().optional(),
    preferredLocale: z.enum(SUPPORTED_LOCALES).optional(),
    preferredTheme: z.enum(SUPPORTED_THEMES).optional(),
  })
  .optional()

export const authRouter = Router()

authRouter.post('/sync', async (req, res, next) => {
  try {
    const identity = await extractVerifiedIdentity(req)
    const parsedBody = syncBodySchema.safeParse(req.body)
    const initialPreferences =
      parsedBody.success && parsedBody.data
        ? {
            locale: parsedBody.data.preferredLocale,
            theme: parsedBody.data.preferredTheme,
          }
        : undefined
    const { user, isNewUser } = await upsertUserFromIdentity(identity, req, initialPreferences)

    let referralApplied = false
    if (parsedBody.success && parsedBody.data) {
      const { isStandalone, clientEnv, pushPermission, pendingReferralCode } = parsedBody.data
      if (isStandalone !== undefined || clientEnv !== undefined || pushPermission !== undefined) {
        await recordUserClientStatus(user.id, { isStandalone, clientEnv, pushPermission })
      }
      if (pendingReferralCode && isNewUser) {
        referralApplied = await tryAutoApplyPendingReferral(user.id, pendingReferralCode)
      }
    }

    const syncResult = await syncUserStarterAndReferralRewards(user.id)

    const [freshUser, savedCount, socialCounts] = await Promise.all([
      referralApplied || syncResult.starterPointsAwarded > 0
        ? prisma.user.findUnique({ where: { id: user.id }, select: USER_SELECT })
        : Promise.resolve(null),
      prisma.postStar.count({
        where: { userId: user.id, post: { deletedAt: null } },
      }),
      getUserSocialCounts(user.id),
    ])

    const finalUser = freshUser ? toAuthedUser(freshUser, user.isAdmin) : user
    res.json({
      user: { ...finalUser, ...socialCounts, savedCount },
      isNewUser,
      referralApplied,
      starterPointsAwarded: syncResult.starterPointsAwarded,
    })
  } catch (err) {
    next(err)
  }
})
