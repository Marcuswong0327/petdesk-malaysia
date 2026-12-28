import { prisma } from '../lib/prisma.js'
import { HttpError } from '../lib/errors.js'
import {
  assertOrderPaymentMatches,
  buildPlusActivatedNotification,
  computeExtendedPeriod,
  getAllowedPaymentMethodsForInterval,
  getDaysRemaining,
  parseDecimalAmountToCents,
  PLUS_PLANS,
  resolveActivePlan,
  type BillingInterval,
  type HitPayPaymentMethod,
} from '../lib/billingRules.js'
import {
  createHitPayPaymentRequest,
  getHitPayPaymentRequest,
  isHitPayConfigured,
  isHitPaySandbox,
} from '../lib/hitpay.js'
import { createAndPushNotifications } from './notificationService.js'

const ORDER_SELECT = {
  id: true,
  userId: true,
  planCode: true,
  interval: true,
  amountCents: true,
  currency: true,
  status: true,
  provider: true,
  allowedMethods: true,
  paymentMethod: true,
  hitpayRequestId: true,
  hitpayPaymentId: true,
  checkoutUrl: true,
  periodStartAt: true,
  periodEndAt: true,
  paidAt: true,
  createdAt: true,
} as const

export interface SerializedBillingOrder {
  id: string
  planCode: string
  interval: BillingInterval
  amountCents: number
  currency: string
  status: string
  provider: string
  allowedMethods: string[]
  paymentMethod: string | null
  periodStartAt: string | null
  periodEndAt: string | null
  paidAt: string | null
  createdAt: string
}

function serializeOrder(row: {
  id: string
  planCode: string
  interval: string
  amountCents: number
  currency: string
  status: string
  provider: string
  allowedMethods: string[]
  paymentMethod: string | null
  periodStartAt: Date | null
  periodEndAt: Date | null
  paidAt: Date | null
  createdAt: Date
}): SerializedBillingOrder {
  return {
    id: row.id,
    planCode: row.planCode,
    interval: row.interval === 'YEARLY' ? 'YEARLY' : 'MONTHLY',
    amountCents: row.amountCents,
    currency: row.currency,
    status: row.status,
    provider: row.provider,
    allowedMethods: row.allowedMethods,
    paymentMethod: row.paymentMethod,
    periodStartAt: row.periodStartAt ? row.periodStartAt.toISOString() : null,
    periodEndAt: row.periodEndAt ? row.periodEndAt.toISOString() : null,
    paidAt: row.paidAt ? row.paidAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  }
}

export function getPlansCatalog() {
  const envOverrides = {
    HITPAY_MONTHLY_METHODS: process.env.HITPAY_MONTHLY_METHODS,
    HITPAY_YEARLY_METHODS: process.env.HITPAY_YEARLY_METHODS,
  }

  return {
    currency: 'MYR' as const,
    provider: 'HITPAY' as const,
    hitpayConfigured: isHitPayConfigured(),
    hitpaySandbox: isHitPaySandbox(),
    devSimulationAvailable: !isHitPayConfigured() && process.env.NODE_ENV !== 'production',
    plans: {
      MONTHLY: {
        ...PLUS_PLANS.MONTHLY,
        paymentMethods: getAllowedPaymentMethodsForInterval('MONTHLY', envOverrides),
      },
      YEARLY: {
        ...PLUS_PLANS.YEARLY,
        paymentMethods: getAllowedPaymentMethodsForInterval('YEARLY', envOverrides),
      },
    },
  }
}

export async function getBillingSummaryForUser(userId: string) {
  const [userRow, orderRows] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        plan: true,
        planInterval: true,
        planExpiresAt: true,
      },
    }),
    prisma.subscriptionOrder.findMany({
      where: { userId },
      select: ORDER_SELECT,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 20,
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
    catalog: getPlansCatalog(),
    orders: orderRows.map(serializeOrder),
  }
}

function resolvePrimaryWebOrigin(): string {
  const raw = process.env.WEB_ORIGIN || 'http://localhost:5173'
  const first = raw
    .split(',')
    .map((s) => s.trim())
    .find(Boolean)
  return (first || 'http://localhost:5173').replace(/\/+$/, '')
}

export async function createPlusCheckout(
  userId: string,
  interval: BillingInterval,
): Promise<{
  order: SerializedBillingOrder
  checkoutUrl: string | null
  devMode: boolean
  paymentMethods: HitPayPaymentMethod[]
}> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, displayName: true },
  })
  if (!user) {
    throw new HttpError(404, 'User not found', 'NOT_FOUND')
  }

  const planDef = PLUS_PLANS[interval]
  const paymentMethods = getAllowedPaymentMethodsForInterval(interval, {
    HITPAY_MONTHLY_METHODS: process.env.HITPAY_MONTHLY_METHODS,
    HITPAY_YEARLY_METHODS: process.env.HITPAY_YEARLY_METHODS,
  })

  const hitpayReady = isHitPayConfigured()
  const allowDevSimulation = !hitpayReady && process.env.NODE_ENV !== 'production'
  if (!hitpayReady && !allowDevSimulation) {
    throw new HttpError(
      503,
      'Online payments are temporarily unavailable. Please try again shortly.',
      'BILLING_NOT_CONFIGURED',
    )
  }

  const pendingOrder = await prisma.subscriptionOrder.create({
    data: {
      userId,
      planCode: 'PLUS',
      interval,
      amountCents: planDef.amountCents,
      currency: planDef.currency,
      status: 'PENDING',
      provider: hitpayReady ? 'HITPAY' : 'HITPAY_DEV',
      allowedMethods: paymentMethods,
    },
    select: ORDER_SELECT,
  })

  if (!hitpayReady) {
    return {
      order: serializeOrder(pendingOrder),
      checkoutUrl: null,
      devMode: true,
      paymentMethods,
    }
  }

  const webOrigin = resolvePrimaryWebOrigin()
  const redirectUrl = `${webOrigin}/plus?order=${encodeURIComponent(pendingOrder.id)}`
  const apiBase = process.env.API_PUBLIC_BASE_URL?.trim().replace(/\/+$/, '')
  const webhookUrl = apiBase ? `${apiBase}/api/billing/hitpay/webhook` : null
  const purpose =
    interval === 'YEARLY'
      ? 'PetDesk Plus — Yearly Pass (365 days)'
      : 'PetDesk Plus — Monthly Pass (30 days)'

  try {
    // External HitPay call strictly outside any DB transaction (AGENTS.md Section 2.3)
    const hpRes = await createHitPayPaymentRequest({
      amountDecimal: planDef.amountDecimal,
      currency: planDef.currency,
      paymentMethods,
      referenceNumber: pendingOrder.id,
      purpose,
      email: user.email,
      name: user.displayName,
      redirectUrl,
      webhookUrl,
    })

    const updatedOrder = await prisma.subscriptionOrder.update({
      where: { id: pendingOrder.id },
      data: {
        hitpayRequestId: hpRes.id,
        checkoutUrl: hpRes.url,
      },
      select: ORDER_SELECT,
    })

    return {
      order: serializeOrder(updatedOrder),
      checkoutUrl: hpRes.url,
      devMode: false,
      paymentMethods,
    }
  } catch (err) {
    await prisma.subscriptionOrder
      .update({
        where: { id: pendingOrder.id },
        data: { status: 'FAILED' },
        select: { id: true },
      })
      .catch(() => {})
    throw err
  }
}

export interface FulfillOrderInput {
  orderId?: string | null
  hitpayRequestId?: string | null
  hitpayPaymentId?: string | null
  paidAmountCents: number | null
  currency: string | null | undefined
  paymentMethod?: string | null
}

/**
 * Atomically & idempotently marks a SubscriptionOrder as PAID and extends the user's
 * PetDesk Plus pass. Locks both order and user rows (`FOR UPDATE`) so concurrent
 * webhook + return-URL verify calls can never double-extend `planExpiresAt`.
 */
export async function fulfillSubscriptionOrder(input: FulfillOrderInput): Promise<{
  alreadyPaid: boolean
  order: SerializedBillingOrder
  plan: 'PLUS'
  planInterval: BillingInterval
  planExpiresAt: string
}> {
  const now = new Date()

  const txResult = await prisma.$transaction(async (tx) => {
    let lockedOrderRows: Array<{
      id: string
      user_id: string
      interval: string
      amount_cents: number
      currency: string
      status: string
      period_end_at: Date | null
    }>

    if (input.orderId) {
      lockedOrderRows = await tx.$queryRaw`
        SELECT id, user_id, interval, amount_cents, currency, status, period_end_at
        FROM "subscription_orders"
        WHERE id = ${input.orderId}
        FOR UPDATE
      `
    } else if (input.hitpayRequestId) {
      lockedOrderRows = await tx.$queryRaw`
        SELECT id, user_id, interval, amount_cents, currency, status, period_end_at
        FROM "subscription_orders"
        WHERE hitpay_request_id = ${input.hitpayRequestId}
        FOR UPDATE
      `
    } else {
      throw new HttpError(400, 'Missing order reference', 'VALIDATION_ERROR')
    }

    const lockedOrder = lockedOrderRows[0]
    if (!lockedOrder) {
      throw new HttpError(404, 'Subscription order not found', 'NOT_FOUND')
    }

    const interval: BillingInterval = lockedOrder.interval === 'YEARLY' ? 'YEARLY' : 'MONTHLY'

    if (lockedOrder.status === 'PAID') {
      const existingOrder = await tx.subscriptionOrder.findUniqueOrThrow({
        where: { id: lockedOrder.id },
        select: ORDER_SELECT,
      })
      const existingUser = await tx.user.findUniqueOrThrow({
        where: { id: lockedOrder.user_id },
        select: { planExpiresAt: true, planInterval: true },
      })
      return {
        alreadyPaid: true,
        order: existingOrder,
        userId: lockedOrder.user_id,
        userLocale: 'en',
        interval: (existingUser.planInterval === 'YEARLY' ? 'YEARLY' : interval) as BillingInterval,
        periodEndAt: existingUser.planExpiresAt ?? lockedOrder.period_end_at ?? now,
      }
    }

    assertOrderPaymentMatches({
      expectedAmountCents: lockedOrder.amount_cents,
      paidAmountCents: input.paidAmountCents,
      currency: input.currency,
    })

    const lockedUserRows = await tx.$queryRaw<
      Array<{ id: string; plan_expires_at: Date | null; locale: string }>
    >`
      SELECT id, plan_expires_at, locale
      FROM "users"
      WHERE id = ${lockedOrder.user_id}
      FOR UPDATE
    `
    const lockedUser = lockedUserRows[0]
    if (!lockedUser) {
      throw new HttpError(404, 'User not found', 'NOT_FOUND')
    }

    const planDef = PLUS_PLANS[interval]
    const { periodStartAt, periodEndAt } = computeExtendedPeriod(
      lockedUser.plan_expires_at,
      planDef.durationDays,
      now,
    )

    const [updatedOrder] = await Promise.all([
      tx.subscriptionOrder.update({
        where: { id: lockedOrder.id },
        data: {
          status: 'PAID',
          paidAt: now,
          periodStartAt,
          periodEndAt,
          ...(input.hitpayPaymentId ? { hitpayPaymentId: input.hitpayPaymentId } : {}),
          ...(input.paymentMethod ? { paymentMethod: input.paymentMethod } : {}),
        },
        select: ORDER_SELECT,
      }),
      tx.user.update({
        where: { id: lockedUser.id },
        data: {
          plan: 'PLUS',
          planInterval: interval,
          planExpiresAt: periodEndAt,
        },
        select: { id: true },
      }),
    ])

    return {
      alreadyPaid: false,
      order: updatedOrder,
      userId: lockedUser.id,
      userLocale: lockedUser.locale,
      interval,
      periodEndAt,
    }
  })

  // Post-commit confirmation notification (never inside $transaction)
  if (!txResult.alreadyPaid) {
    const copy = buildPlusActivatedNotification(
      txResult.userLocale,
      txResult.interval,
      txResult.periodEndAt,
    )
    void createAndPushNotifications([
      {
        userId: txResult.userId,
        actorId: null,
        type: 'PLUS_ACTIVATED',
        title: copy.title,
        body: copy.body,
        targetUrl: copy.targetUrl,
      },
    ]).catch((err) => {
      if (process.env.NODE_ENV !== 'test') {
        console.warn('[petdesk-api] failed to send PLUS_ACTIVATED notification:', err)
      }
    })
  }

  return {
    alreadyPaid: txResult.alreadyPaid,
    order: serializeOrder(txResult.order),
    plan: 'PLUS',
    planInterval: txResult.interval,
    planExpiresAt: txResult.periodEndAt.toISOString(),
  }
}

export async function verifyAndSyncOrder(userId: string, orderId: string) {
  const order = await prisma.subscriptionOrder.findFirst({
    where: { id: orderId, userId },
    select: ORDER_SELECT,
  })
  if (!order) {
    throw new HttpError(404, 'Order not found', 'NOT_FOUND')
  }

  if (order.status === 'PAID') {
    const summary = await getBillingSummaryForUser(userId)
    return {
      paid: true,
      order: serializeOrder(order),
      subscription: summary.subscription,
    }
  }

  if (!order.hitpayRequestId || !isHitPayConfigured()) {
    const summary = await getBillingSummaryForUser(userId)
    return {
      paid: false,
      order: serializeOrder(order),
      subscription: summary.subscription,
    }
  }

  // Server-to-server verification with HitPay outside any transaction
  const hpStatus = await getHitPayPaymentRequest(order.hitpayRequestId)
  if (hpStatus.status === 'completed' || hpStatus.status === 'succeeded') {
    const fulfilled = await fulfillSubscriptionOrder({
      orderId: order.id,
      hitpayRequestId: order.hitpayRequestId,
      hitpayPaymentId: hpStatus.paymentId,
      paidAmountCents: parseDecimalAmountToCents(hpStatus.amount),
      currency: hpStatus.currency,
      paymentMethod: hpStatus.paymentMethod,
    })
    const summary = await getBillingSummaryForUser(userId)
    return {
      paid: true,
      order: fulfilled.order,
      subscription: summary.subscription,
    }
  }

  const summary = await getBillingSummaryForUser(userId)
  return {
    paid: false,
    order: serializeOrder(order),
    subscription: summary.subscription,
  }
}

export async function completeDevOrderForUser(
  userId: string,
  orderId: string,
  paymentMethod: string = 'duitnow',
) {
  if (process.env.NODE_ENV === 'production' || isHitPayConfigured()) {
    throw new HttpError(403, 'Dev checkout simulation is disabled', 'FORBIDDEN')
  }

  const order = await prisma.subscriptionOrder.findFirst({
    where: { id: orderId, userId },
    select: { id: true, amountCents: true, currency: true, allowedMethods: true },
  })
  if (!order) {
    throw new HttpError(404, 'Order not found', 'NOT_FOUND')
  }

  const method = order.allowedMethods.includes(paymentMethod)
    ? paymentMethod
    : (order.allowedMethods[0] ?? 'duitnow')

  const fulfilled = await fulfillSubscriptionOrder({
    orderId: order.id,
    hitpayPaymentId: `dev_${order.id}`,
    paidAmountCents: order.amountCents,
    currency: order.currency,
    paymentMethod: method,
  })
  const summary = await getBillingSummaryForUser(userId)
  return {
    paid: true,
    order: fulfilled.order,
    subscription: summary.subscription,
  }
}
