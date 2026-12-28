import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockPrisma, mockTx, mockNotify } = vi.hoisted(() => {
  const tx = {
    $queryRaw: vi.fn(),
    subscriptionOrder: {
      findUniqueOrThrow: vi.fn(),
      update: vi.fn(),
    },
    user: {
      findUniqueOrThrow: vi.fn(),
      update: vi.fn(),
    },
  }
  const prisma = {
    $transaction: vi.fn(async (cb: (client: typeof tx) => Promise<unknown>) => cb(tx)),
    user: {
      findUnique: vi.fn(),
    },
    subscriptionOrder: {
      create: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
    },
  }
  const notify = vi.fn().mockResolvedValue([])
  return { mockPrisma: prisma, mockTx: tx, mockNotify: notify }
})

vi.mock('../lib/prisma.js', () => ({
  prisma: mockPrisma,
}))

vi.mock('./notificationService.js', () => ({
  createAndPushNotifications: mockNotify,
}))

import { fulfillSubscriptionOrder } from './billingService.js'

describe('billingService fulfillment', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('fulfills a PENDING yearly order atomically and sends activation notification post-commit', async () => {
    mockTx.$queryRaw
      .mockResolvedValueOnce([
        {
          id: 'ord_yearly_1',
          user_id: 'usr_1',
          interval: 'YEARLY',
          amount_cents: 7900,
          currency: 'MYR',
          status: 'PENDING',
          period_end_at: null,
        },
      ])
      .mockResolvedValueOnce([
        {
          id: 'usr_1',
          plan_expires_at: null,
          locale: 'en',
        },
      ])

    const paidAt = new Date()
    const periodEndAt = new Date(paidAt.getTime() + 365 * 24 * 60 * 60 * 1000)

    mockTx.subscriptionOrder.update.mockResolvedValueOnce({
      id: 'ord_yearly_1',
      userId: 'usr_1',
      planCode: 'PLUS',
      interval: 'YEARLY',
      amountCents: 7900,
      currency: 'MYR',
      status: 'PAID',
      provider: 'HITPAY',
      allowedMethods: ['duitnow', 'touch_n_go', 'grabpay_direct', 'fpx', 'card'],
      paymentMethod: 'duitnow',
      hitpayRequestId: 'hp_req_1',
      hitpayPaymentId: 'hp_pay_1',
      checkoutUrl: 'https://checkout.hit-pay.com/1',
      periodStartAt: paidAt,
      periodEndAt,
      paidAt,
      createdAt: paidAt,
    })
    mockTx.user.update.mockResolvedValueOnce({ id: 'usr_1' })

    const result = await fulfillSubscriptionOrder({
      orderId: 'ord_yearly_1',
      hitpayRequestId: 'hp_req_1',
      hitpayPaymentId: 'hp_pay_1',
      paidAmountCents: 7900,
      currency: 'MYR',
      paymentMethod: 'duitnow',
    })

    expect(result.alreadyPaid).toBe(false)
    expect(result.plan).toBe('PLUS')
    expect(result.planInterval).toBe('YEARLY')
    expect(mockTx.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'usr_1' },
        data: expect.objectContaining({
          plan: 'PLUS',
          planInterval: 'YEARLY',
        }),
      }),
    )
    expect(mockNotify).toHaveBeenCalledTimes(1)
  })

  it('is idempotent when webhook and return-verify race on an already-PAID order', async () => {
    const existingEnd = new Date('2027-12-28T00:00:00.000Z')
    mockTx.$queryRaw.mockResolvedValueOnce([
      {
        id: 'ord_paid_1',
        user_id: 'usr_1',
        interval: 'MONTHLY',
        amount_cents: 990,
        currency: 'MYR',
        status: 'PAID',
        period_end_at: existingEnd,
      },
    ])
    mockTx.subscriptionOrder.findUniqueOrThrow.mockResolvedValueOnce({
      id: 'ord_paid_1',
      userId: 'usr_1',
      planCode: 'PLUS',
      interval: 'MONTHLY',
      amountCents: 990,
      currency: 'MYR',
      status: 'PAID',
      provider: 'HITPAY',
      allowedMethods: ['duitnow', 'touch_n_go', 'grabpay_direct'],
      paymentMethod: 'touch_n_go',
      hitpayRequestId: 'hp_req_2',
      hitpayPaymentId: 'hp_pay_2',
      checkoutUrl: null,
      periodStartAt: new Date('2027-11-28T00:00:00.000Z'),
      periodEndAt: existingEnd,
      paidAt: new Date('2027-11-28T00:00:00.000Z'),
      createdAt: new Date('2027-11-28T00:00:00.000Z'),
    })
    mockTx.user.findUniqueOrThrow.mockResolvedValueOnce({
      planExpiresAt: existingEnd,
      planInterval: 'MONTHLY',
    })

    const result = await fulfillSubscriptionOrder({
      orderId: 'ord_paid_1',
      paidAmountCents: 990,
      currency: 'MYR',
    })

    expect(result.alreadyPaid).toBe(true)
    expect(mockTx.user.update).not.toHaveBeenCalled()
    expect(mockNotify).not.toHaveBeenCalled()
  })

  it('rejects amount mismatch without updating user plan', async () => {
    mockTx.$queryRaw.mockResolvedValueOnce([
      {
        id: 'ord_mismatch',
        user_id: 'usr_1',
        interval: 'YEARLY',
        amount_cents: 7900,
        currency: 'MYR',
        status: 'PENDING',
        period_end_at: null,
      },
    ])

    await expect(
      fulfillSubscriptionOrder({
        orderId: 'ord_mismatch',
        paidAmountCents: 990,
        currency: 'MYR',
      }),
    ).rejects.toMatchObject({
      status: 400,
      code: 'AMOUNT_MISMATCH',
    })
    expect(mockTx.user.update).not.toHaveBeenCalled()
  })
})
