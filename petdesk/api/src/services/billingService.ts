import type { Prisma } from '@prisma/client'
import { prisma } from '../lib/prisma.js'
import { HttpError } from '../lib/errors.js'
import { runPostResponseTask } from '../lib/backgroundTasks.js'
import {
  buildPlusActivatedNotification,
  computeGrantedPlanExpiry,
  getDaysRemaining,
  MAX_PENDING_PAYMENT_REQUESTS_PER_USER,
  PLUS_PLANS,
  resolveActivePlan,
  validateBillingReceiptKey,
  type BillingInterval,
  type PaymentRequestStatus,
} from '../lib/billingRules.js'
import { parseAdminEmails } from '../lib/notificationRules.js'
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

export interface UserPaymentRequestItem {
  id: string
  interval: BillingInterval
  amountCents: number
  currency: string
  receiptUrl: string
  note: string | null
  status: PaymentRequestStatus
  adminNote: string | null
  reviewedAt: string | null
  createdAt: string
}

export interface AdminPaymentRequestItem extends UserPaymentRequestItem {
  user: {
    id: string
    displayName: string
    email: string | null
    avatarUrl: string | null
    referralCode: string | null
    plan: 'FREE' | 'PLUS'
    isPlus: boolean
    planExpiresAt: string | null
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

function serializeUserPaymentRequest(row: {
  id: string
  interval: string
  amountCents: number
  currency: string
  receiptUrl: string
  note: string | null
  status: string
  adminNote: string | null
  reviewedAt: Date | null
  createdAt: Date
}): UserPaymentRequestItem {
  return {
    id: row.id,
    interval: (row.interval === 'MONTHLY' ? 'MONTHLY' : 'YEARLY') as BillingInterval,
    amountCents: row.amountCents,
    currency: row.currency,
    receiptUrl: row.receiptUrl,
    note: row.note,
    status: row.status as PaymentRequestStatus,
    adminNote: row.adminNote,
    reviewedAt: row.reviewedAt ? row.reviewedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  }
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

export async function getBillingSummaryForUser(userId: string) {
  const [userRow, recentRequests] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        plan: true,
        planInterval: true,
        planExpiresAt: true,
      },
    }),
    prisma.plusPaymentRequest.findMany({
      where: { userId },
      take: 10,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        interval: true,
        amountCents: true,
        currency: true,
        receiptUrl: true,
        note: true,
        status: true,
        adminNote: true,
        reviewedAt: true,
        createdAt: true,
      },
    }),
  ])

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
    paymentRequests: recentRequests.map(serializeUserPaymentRequest),
    catalog: getPlansCatalog(),
  }
}

async function notifyAdminsOfPaymentRequest(params: {
  requesterName: string
  interval: BillingInterval
  amountDecimal: string
}): Promise<void> {
  const adminEmails = Array.from(parseAdminEmails(process.env.ADMIN_EMAILS))
  if (adminEmails.length === 0) return

  const adminUsers = await prisma.user.findMany({
    where: {
      email: { in: adminEmails, mode: 'insensitive' },
    },
    take: 20,
    select: { id: true },
  })
  if (adminUsers.length === 0) return

  const planLabel = params.interval === 'YEARLY' ? 'Yearly Pass' : 'Monthly Pass'
  await createAndPushNotifications(
    adminUsers.map((admin) => ({
      userId: admin.id,
      type: 'PLUS_ACTIVATED' as const,
      title: `New Plus receipt (RM ${params.amountDecimal})`,
      body: `${params.requesterName} submitted a DuitNow receipt for ${planLabel}.`,
      targetUrl: '/admin/plus',
    })),
  )
}

export async function createPlusPaymentRequest(input: {
  userId: string
  interval: BillingInterval
  receipt: { objectKey: string; url: string }
  note?: string | null
}): Promise<{ request: UserPaymentRequestItem }> {
  if (!validateBillingReceiptKey(input.userId, input.receipt.objectKey)) {
    throw new HttpError(400, 'Invalid receipt upload key', 'VALIDATION_ERROR')
  }

  const plan = PLUS_PLANS[input.interval]
  const cleanNote = input.note?.trim() || null

  const { created, requesterName } = await prisma.$transaction(async (tx) => {
    const userRow = await tx.user.findUnique({
      where: { id: input.userId },
      select: { id: true, displayName: true },
    })
    if (!userRow) {
      throw new HttpError(404, 'User not found', 'NOT_FOUND')
    }

    const pendingCount = await tx.plusPaymentRequest.count({
      where: { userId: input.userId, status: 'PENDING' },
    })
    if (pendingCount >= MAX_PENDING_PAYMENT_REQUESTS_PER_USER) {
      throw new HttpError(
        409,
        'You already have pending payment submissions under review.',
        'TOO_MANY_PENDING',
      )
    }

    const saved = await tx.plusPaymentRequest.create({
      data: {
        userId: input.userId,
        interval: input.interval,
        amountCents: plan.amountCents,
        currency: plan.currency,
        receiptObjectKey: input.receipt.objectKey.trim(),
        receiptUrl: input.receipt.url.trim(),
        note: cleanNote,
        status: 'PENDING',
      },
      select: {
        id: true,
        interval: true,
        amountCents: true,
        currency: true,
        receiptUrl: true,
        note: true,
        status: true,
        adminNote: true,
        reviewedAt: true,
        createdAt: true,
      },
    })

    return { created: saved, requesterName: userRow.displayName }
  })

  // Notify admins outside the DB transaction (AGENTS.md Section 2.3)
  void runPostResponseTask('billing.paymentRequest.notifyAdmins', () =>
    notifyAdminsOfPaymentRequest({
      requesterName,
      interval: input.interval,
      amountDecimal: plan.amountDecimal,
    }),
  )

  return {
    request: serializeUserPaymentRequest(created),
  }
}

export async function getAdminPlusPendingCount(): Promise<number> {
  return prisma.plusPaymentRequest.count({
    where: { status: 'PENDING' },
  })
}

export async function listAdminPlusPaymentRequests(params: {
  status?: 'ALL' | PaymentRequestStatus
  limit?: number
}): Promise<{
  items: AdminPaymentRequestItem[]
  pendingCount: number
}> {
  const now = new Date()
  const status = params.status ?? 'PENDING'
  const take = Math.min(Math.max(params.limit ?? 40, 1), 50)

  const where: Prisma.PlusPaymentRequestWhereInput =
    status === 'ALL' ? {} : { status }

  const [rows, pendingCount] = await Promise.all([
    prisma.plusPaymentRequest.findMany({
      where,
      take,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        interval: true,
        amountCents: true,
        currency: true,
        receiptUrl: true,
        note: true,
        status: true,
        adminNote: true,
        reviewedAt: true,
        createdAt: true,
        user: {
          select: {
            id: true,
            displayName: true,
            email: true,
            avatarUrl: true,
            referralCode: true,
            plan: true,
            planExpiresAt: true,
          },
        },
      },
    }),
    prisma.plusPaymentRequest.count({
      where: { status: 'PENDING' },
    }),
  ])

  return {
    items: rows.map((row) => {
      const activePlan = resolveActivePlan(row.user.plan, row.user.planExpiresAt, now)
      const isPlus = activePlan === 'PLUS'
      return {
        ...serializeUserPaymentRequest(row),
        user: {
          id: row.user.id,
          displayName: row.user.displayName,
          email: row.user.email,
          avatarUrl: row.user.avatarUrl,
          referralCode: row.user.referralCode,
          plan: activePlan,
          isPlus,
          planExpiresAt:
            isPlus && row.user.planExpiresAt ? row.user.planExpiresAt.toISOString() : null,
        },
      }
    }),
    pendingCount,
  }
}

export async function approveAdminPlusPaymentRequest(params: {
  requestId: string
  adminUserId?: string | null
  bonusDays?: number
  adminNote?: string | null
}): Promise<{
  request: UserPaymentRequestItem
  user: AdminPlusUserItem
  daysGranted: number
}> {
  const now = new Date()
  const extraDays = Math.min(Math.max(Math.floor(params.bonusDays ?? 0), 0), 30)
  const cleanAdminNote = params.adminNote?.trim() || null

  const txResult = await prisma.$transaction(async (tx) => {
    // Atomic claim: prevents double-grant if admin taps Approve twice concurrently
    const claimed = await tx.plusPaymentRequest.updateMany({
      where: { id: params.requestId, status: 'PENDING' },
      data: {
        status: 'APPROVED',
        adminNote: cleanAdminNote,
        reviewedById: params.adminUserId ?? null,
        reviewedAt: now,
      },
    })

    if (claimed.count === 0) {
      const existingReq = await tx.plusPaymentRequest.findUnique({
        where: { id: params.requestId },
        select: { id: true, status: true },
      })
      if (!existingReq) {
        throw new HttpError(404, 'Payment request not found', 'NOT_FOUND')
      }
      throw new HttpError(
        409,
        `Payment request was already ${existingReq.status.toLowerCase()}.`,
        'ALREADY_REVIEWED',
      )
    }

    const reqRow = await tx.plusPaymentRequest.findUniqueOrThrow({
      where: { id: params.requestId },
      select: {
        id: true,
        userId: true,
        interval: true,
        amountCents: true,
        currency: true,
        receiptUrl: true,
        note: true,
        status: true,
        adminNote: true,
        reviewedAt: true,
        createdAt: true,
      },
    })

    const userRow = await tx.user.findUnique({
      where: { id: reqRow.userId },
      select: {
        id: true,
        plan: true,
        planExpiresAt: true,
        locale: true,
      },
    })
    if (!userRow) {
      throw new HttpError(404, 'User not found', 'NOT_FOUND')
    }

    const interval: BillingInterval = reqRow.interval === 'MONTHLY' ? 'MONTHLY' : 'YEARLY'
    const totalDays = PLUS_PLANS[interval].durationDays + extraDays
    const nextExpiresAt = computeGrantedPlanExpiry(
      userRow.plan,
      userRow.planExpiresAt,
      totalDays,
      now,
    )

    const updatedUser = await tx.user.update({
      where: { id: userRow.id },
      data: {
        plan: 'PLUS',
        planInterval: interval,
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

    return {
      reqRow,
      updatedUser,
      locale: userRow.locale,
      nextExpiresAt,
      totalDays,
    }
  })

  // Notify user outside the DB transaction (AGENTS.md Section 2.3)
  const notif = buildPlusActivatedNotification(txResult.locale, txResult.nextExpiresAt)
  try {
    await createAndPushNotifications([
      {
        userId: txResult.updatedUser.id,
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
    request: serializeUserPaymentRequest(txResult.reqRow),
    user: serializeAdminPlusUser(txResult.updatedUser, now),
    daysGranted: txResult.totalDays,
  }
}

export async function rejectAdminPlusPaymentRequest(params: {
  requestId: string
  adminUserId?: string | null
  adminNote?: string | null
}): Promise<{ request: UserPaymentRequestItem }> {
  const now = new Date()
  const cleanAdminNote = params.adminNote?.trim() || null

  const reqRow = await prisma.$transaction(async (tx) => {
    const claimed = await tx.plusPaymentRequest.updateMany({
      where: { id: params.requestId, status: 'PENDING' },
      data: {
        status: 'REJECTED',
        adminNote: cleanAdminNote,
        reviewedById: params.adminUserId ?? null,
        reviewedAt: now,
      },
    })

    if (claimed.count === 0) {
      const existingReq = await tx.plusPaymentRequest.findUnique({
        where: { id: params.requestId },
        select: { id: true, status: true },
      })
      if (!existingReq) {
        throw new HttpError(404, 'Payment request not found', 'NOT_FOUND')
      }
      throw new HttpError(
        409,
        `Payment request was already ${existingReq.status.toLowerCase()}.`,
        'ALREADY_REVIEWED',
      )
    }

    return tx.plusPaymentRequest.findUniqueOrThrow({
      where: { id: params.requestId },
      select: {
        id: true,
        interval: true,
        amountCents: true,
        currency: true,
        receiptUrl: true,
        note: true,
        status: true,
        adminNote: true,
        reviewedAt: true,
        createdAt: true,
      },
    })
  })

  return {
    request: serializeUserPaymentRequest(reqRow),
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
