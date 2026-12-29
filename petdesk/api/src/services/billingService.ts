import type { Prisma } from '@prisma/client'
import { prisma } from '../lib/prisma.js'
import { HttpError } from '../lib/errors.js'
import {
  buildPlusActivatedNotification,
  computeGrantedPlanExpiry,
  getDaysRemaining,
  PLUS_PLANS,
  resolveActivePlan,
  type BillingInterval,
} from '../lib/billingRules.js'
import { WHATSAPP_ADMIN_PHONE } from '../lib/rewardRules.js'
import { createAndPushNotifications } from './notificationService.js'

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

export interface AdminPlusUserItem {
  id: string
  displayName: string
  email: string | null
  avatarUrl: string | null
  referralCode: string | null
  plan: 'FREE' | 'PLUS'
  isPlus: boolean
  planInterval: BillingInterval | null
  planExpiresAt: string | null
  daysRemaining: number | null
  createdAt: string
  lastActiveAt: string | null
}

function serializeAdminPlusUser(
  row: {
    id: string
    displayName: string
    email: string | null
    avatarUrl: string | null
    referralCode: string | null
    plan: string
    planInterval: string | null
    planExpiresAt: Date | null
    createdAt: Date
    lastActiveAt: Date | null
  },
  now: Date,
): AdminPlusUserItem {
  const activePlan = resolveActivePlan(row.plan, row.planExpiresAt, now)
  const isPlus = activePlan === 'PLUS'
  return {
    id: row.id,
    displayName: row.displayName,
    email: row.email,
    avatarUrl: row.avatarUrl,
    referralCode: row.referralCode,
    plan: activePlan,
    isPlus,
    planInterval: isPlus ? (row.planInterval as BillingInterval | null) : null,
    planExpiresAt: isPlus && row.planExpiresAt ? row.planExpiresAt.toISOString() : null,
    daysRemaining: isPlus ? getDaysRemaining(row.planExpiresAt, now) : null,
    createdAt: row.createdAt.toISOString(),
    lastActiveAt: row.lastActiveAt ? row.lastActiveAt.toISOString() : null,
  }
}

export async function listAdminPlusUsers(params: {
  q?: string
  filter?: 'all' | 'plus'
  limit?: number
}): Promise<{
  items: AdminPlusUserItem[]
  activePlusCount: number
}> {
  const now = new Date()
  const q = params.q?.trim() ?? ''
  const filter = params.filter ?? 'all'
  const take = Math.min(Math.max(params.limit ?? 30, 1), 50)

  const whereParts: Prisma.UserWhereInput[] = []

  if (filter === 'plus') {
    whereParts.push({
      plan: { in: ['PLUS', 'PRO'] },
      OR: [{ planExpiresAt: null }, { planExpiresAt: { gt: now } }],
    })
  }

  if (q) {
    whereParts.push({
      OR: [
        { email: { contains: q, mode: 'insensitive' } },
        { displayName: { contains: q, mode: 'insensitive' } },
        { referralCode: { contains: q, mode: 'insensitive' } },
        { id: { equals: q } },
      ],
    })
  }

  const where: Prisma.UserWhereInput = whereParts.length > 0 ? { AND: whereParts } : {}

  const [rows, activePlusCount] = await Promise.all([
    prisma.user.findMany({
      where,
      take,
      orderBy:
        filter === 'plus'
          ? [{ planExpiresAt: 'asc' }, { updatedAt: 'desc' }]
          : [{ lastActiveAt: 'desc' }, { createdAt: 'desc' }],
      select: {
        id: true,
        displayName: true,
        email: true,
        avatarUrl: true,
        referralCode: true,
        plan: true,
        planInterval: true,
        planExpiresAt: true,
        createdAt: true,
        lastActiveAt: true,
      },
    }),
    prisma.user.count({
      where: {
        plan: { in: ['PLUS', 'PRO'] },
        OR: [{ planExpiresAt: null }, { planExpiresAt: { gt: now } }],
      },
    }),
  ])

  return {
    items: rows.map((row) => serializeAdminPlusUser(row, now)),
    activePlusCount,
  }
}

export async function grantAdminPlus(params: {
  userId: string
  interval: BillingInterval
  bonusDays?: number
}): Promise<{ user: AdminPlusUserItem; daysGranted: number }> {
  const now = new Date()
  const baseDays = PLUS_PLANS[params.interval].durationDays
  const extraDays = Math.min(Math.max(Math.floor(params.bonusDays ?? 0), 0), 30)
  const totalDays = baseDays + extraDays

  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.user.findUnique({
      where: { id: params.userId },
      select: {
        id: true,
        plan: true,
        planExpiresAt: true,
        locale: true,
      },
    })

    if (!existing) {
      throw new HttpError(404, 'User not found', 'NOT_FOUND')
    }

    const nextExpiresAt = computeGrantedPlanExpiry(
      existing.plan,
      existing.planExpiresAt,
      totalDays,
      now,
    )

    const saved = await tx.user.update({
      where: { id: existing.id },
      data: {
        plan: 'PLUS',
        planInterval: params.interval,
        planExpiresAt: nextExpiresAt,
        planExpiryReminderSentFor: null,
      },
      select: {
        id: true,
        displayName: true,
        email: true,
        avatarUrl: true,
        referralCode: true,
        plan: true,
        planInterval: true,
        planExpiresAt: true,
        createdAt: true,
        lastActiveAt: true,
      },
    })

    return { saved, locale: existing.locale, nextExpiresAt }
  })

  // Notify user outside the DB transaction (AGENTS.md Section 2.3)
  const notif = buildPlusActivatedNotification(updated.locale, updated.nextExpiresAt)
  try {
    await createAndPushNotifications([
      {
        userId: updated.saved.id,
        type: 'PLUS_ACTIVATED',
        title: notif.title,
        body: notif.body,
        targetUrl: notif.targetUrl,
      },
    ])
  } catch (err) {
    if (process.env.NODE_ENV !== 'test') {
      console.warn('[petdesk-api] failed to push PLUS_ACTIVATED notification:', err)
    }
  }

  return {
    user: serializeAdminPlusUser(updated.saved, now),
    daysGranted: totalDays,
  }
}

export async function revokeAdminPlus(userId: string): Promise<{ user: AdminPlusUserItem }> {
  const now = new Date()

  const saved = await prisma.$transaction(async (tx) => {
    const existing = await tx.user.findUnique({
      where: { id: userId },
      select: { id: true },
    })
    if (!existing) {
      throw new HttpError(404, 'User not found', 'NOT_FOUND')
    }

    return tx.user.update({
      where: { id: existing.id },
      data: {
        plan: 'FREE',
        planInterval: null,
        planExpiresAt: null,
        planExpiryReminderSentFor: null,
      },
      select: {
        id: true,
        displayName: true,
        email: true,
        avatarUrl: true,
        referralCode: true,
        plan: true,
        planInterval: true,
        planExpiresAt: true,
        createdAt: true,
        lastActiveAt: true,
      },
    })
  })

  return {
    user: serializeAdminPlusUser(saved, now),
  }
}
