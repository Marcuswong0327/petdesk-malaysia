import { prisma } from '../lib/prisma.js'
import { HttpError } from '../lib/errors.js'
import {
  getDaysRemaining,
  PLUS_PLANS,
  resolveActivePlan,
  type BillingInterval,
} from '../lib/billingRules.js'
import { WHATSAPP_ADMIN_PHONE } from '../lib/rewardRules.js'

export function getPlansCatalog() {
  return {
    currency: 'MYR' as const,
    checkoutEnabled: false,
    whatsappPhone: WHATSAPP_ADMIN_PHONE,
    plans: {
      MONTHLY: PLUS_PLANS.MONTHLY,
      YEARLY: PLUS_PLANS.YEARLY,
    },
  }
}

export async function getBillingSummaryForUser(userId: string) {
  const userRow = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      plan: true,
      planInterval: true,
      planExpiresAt: true,
    },
  })

  if (!userRow) {
    throw new HttpError(404, 'User not found', 'NOT_FOUND')
  }

  const now = new Date()
  const activePlan = resolveActivePlan(userRow.plan, userRow.planExpiresAt, now)
  const isPlus = activePlan === 'PLUS'

  return {
    subscription: {
      plan: activePlan,
      isPlus,
      interval: isPlus ? (userRow.planInterval as BillingInterval | null) : null,
      expiresAt: isPlus && userRow.planExpiresAt ? userRow.planExpiresAt.toISOString() : null,
      daysRemaining: isPlus ? getDaysRemaining(userRow.planExpiresAt, now) : null,
    },
    catalog: getPlansCatalog(),
  }
}
