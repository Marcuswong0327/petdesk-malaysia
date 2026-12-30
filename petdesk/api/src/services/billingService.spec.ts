import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockPrisma, mockCreateAndPushNotifications } = vi.hoisted(() => {
  const userMock = {
    findUnique: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
    update: vi.fn(),
  }
  const paymentReqMock = {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    findUniqueOrThrow: vi.fn(),
    count: vi.fn(),
    create: vi.fn(),
    updateMany: vi.fn(),
  }
  const prisma = {
    user: userMock,
    plusPaymentRequest: paymentReqMock,
    $transaction: vi.fn(
      async (
        fn: (tx: { user: typeof userMock; plusPaymentRequest: typeof paymentReqMock }) => Promise<unknown>,
      ) => fn({ user: userMock, plusPaymentRequest: paymentReqMock }),
    ),
  }
  return {
    mockPrisma: prisma,
    mockCreateAndPushNotifications: vi.fn().mockResolvedValue([]),
  }
})

vi.mock('../lib/prisma.js', () => ({
  prisma: mockPrisma,
}))

vi.mock('./notificationService.js', () => ({
  createAndPushNotifications: mockCreateAndPushNotifications,
}))

import { computeGrantedPlanExpiry, validateBillingReceiptKey } from '../lib/billingRules.js'
import {
  approveAdminPlusPaymentRequest,
  createPlusPaymentRequest,
  getBillingSummaryForUser,
  getPlansCatalog,
  grantAdminPlus,
  listAdminPlusUsers,
  rejectAdminPlusPaymentRequest,
  revokeAdminPlus,
} from './billingService.js'

describe('billingService', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mockCreateAndPushNotifications.mockResolvedValue([])
    mockPrisma.plusPaymentRequest.findMany.mockResolvedValue([])
    mockPrisma.$transaction.mockImplementation(async (fn) =>
      fn({ user: mockPrisma.user, plusPaymentRequest: mockPrisma.plusPaymentRequest }),
    )
  })

  it('returns plans catalog with WhatsApp phone and checkout disabled', () => {
    const catalog = getPlansCatalog()
    expect(catalog.currency).toBe('MYR')
    expect(catalog.checkoutEnabled).toBe(false)
    expect(catalog.whatsappPhone).toBe('601116190327')
    expect(catalog.plans.MONTHLY.amountCents).toBe(990)
    expect(catalog.plans.YEARLY.amountCents).toBe(7900)
  })

  it('validates receipt upload keys strictly belong to the user billing scope', () => {
    expect(validateBillingReceiptKey('usr_1', 'billing/usr_1/2026-12-29/abc.png')).toBe(true)
    expect(validateBillingReceiptKey('usr_1', 'billing/usr_2/2026-12-29/abc.png')).toBe(false)
    expect(validateBillingReceiptKey('usr_1', 'posts/usr_1/2026-12-29/abc.png')).toBe(false)
    expect(validateBillingReceiptKey('usr_1', 'billing/usr_1/../usr_2/abc.png')).toBe(false)
  })

  it('returns active Plus status and remaining days for a user with an active pass', async () => {
    const expiresAt = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000)
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: 'usr_1',
      plan: 'PLUS',
      planInterval: 'YEARLY',
      planExpiresAt: expiresAt,
    })

    const summary = await getBillingSummaryForUser('usr_1')
    expect(summary.subscription.plan).toBe('PLUS')
    expect(summary.subscription.isPlus).toBe(true)
    expect(summary.subscription.interval).toBe('YEARLY')
    expect(summary.subscription.daysRemaining).toBe(10)
    expect(summary.paymentRequests).toEqual([])
  })

  it('reverts expired Plus users to FREE in summary', async () => {
    const expiredAt = new Date(Date.now() - 60_000)
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: 'usr_2',
      plan: 'PLUS',
      planInterval: 'MONTHLY',
      planExpiresAt: expiredAt,
    })

    const summary = await getBillingSummaryForUser('usr_2')
    expect(summary.subscription).toEqual({
      plan: 'FREE',
      isPlus: false,
      interval: null,
      expiresAt: null,
      daysRemaining: null,
    })
  })

  it('creates a PENDING payment request and rejects mismatched receipt keys or >3 pending', async () => {
    await expect(
      createPlusPaymentRequest({
        userId: 'usr_1',
        interval: 'YEARLY',
        receipt: {
          objectKey: 'billing/other/file.png',
          url: 'https://cdn.example.com/file.png',
        },
      }),
    ).rejects.toThrow('Invalid receipt upload key')

    mockPrisma.user.findUnique.mockResolvedValueOnce({ id: 'usr_1', displayName: 'Aina' })
    mockPrisma.plusPaymentRequest.count.mockResolvedValueOnce(3)

    await expect(
      createPlusPaymentRequest({
        userId: 'usr_1',
        interval: 'YEARLY',
        receipt: {
          objectKey: 'billing/usr_1/2026-12-29/r.png',
          url: 'https://cdn.example.com/r.png',
        },
      }),
    ).rejects.toThrow('already have pending payment submissions')

    mockPrisma.user.findUnique.mockResolvedValueOnce({ id: 'usr_1', displayName: 'Aina' })
    mockPrisma.plusPaymentRequest.count.mockResolvedValueOnce(0)
    mockPrisma.plusPaymentRequest.create.mockResolvedValueOnce({
      id: 'req_1',
      interval: 'YEARLY',
      amountCents: 7900,
      currency: 'MYR',
      receiptUrl: 'https://cdn.example.com/r.png',
      note: null,
      status: 'PENDING',
      adminNote: null,
      reviewedAt: null,
      createdAt: new Date('2026-12-29T07:00:00.000Z'),
    })

    const created = await createPlusPaymentRequest({
      userId: 'usr_1',
      interval: 'YEARLY',
      receipt: {
        objectKey: 'billing/usr_1/2026-12-29/r.png',
        url: 'https://cdn.example.com/r.png',
      },
    })
    expect(created.request.status).toBe('PENDING')
    expect(created.request.amountCents).toBe(7900)
  })

  it('atomically approves a pending payment request, grants Plus, and blocks double approval', async () => {
    mockPrisma.plusPaymentRequest.updateMany.mockResolvedValueOnce({ count: 1 })
    mockPrisma.plusPaymentRequest.findUniqueOrThrow.mockResolvedValueOnce({
      id: 'req_1',
      userId: 'usr_10',
      interval: 'YEARLY',
      amountCents: 7900,
      currency: 'MYR',
      receiptUrl: 'https://cdn.example.com/r.png',
      note: null,
      status: 'APPROVED',
      adminNote: null,
      reviewedAt: new Date('2026-12-29T08:00:00.000Z'),
      createdAt: new Date('2026-12-29T07:00:00.000Z'),
    })
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: 'usr_10',
      plan: 'FREE',
      planExpiresAt: null,
      locale: 'en',
    })
    mockPrisma.user.update.mockResolvedValueOnce({
      id: 'usr_10',
      displayName: 'Aina',
      email: 'aina@example.com',
      avatarUrl: null,
      referralCode: null,
      plan: 'PLUS',
      planInterval: 'YEARLY',
      planExpiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      createdAt: new Date('2026-12-01T00:00:00.000Z'),
      lastActiveAt: null,
    })

    const approved = await approveAdminPlusPaymentRequest({
      requestId: 'req_1',
      adminUserId: 'admin_1',
    })
    expect(approved.request.status).toBe('APPROVED')
    expect(approved.user.isPlus).toBe(true)
    expect(approved.daysGranted).toBe(365)
    expect(mockCreateAndPushNotifications).toHaveBeenCalledWith([
      expect.objectContaining({
        userId: 'usr_10',
        type: 'PLUS_ACTIVATED',
      }),
    ])

    // Concurrent second approval fails with 409
    mockPrisma.plusPaymentRequest.updateMany.mockResolvedValueOnce({ count: 0 })
    mockPrisma.plusPaymentRequest.findUnique.mockResolvedValueOnce({
      id: 'req_1',
      status: 'APPROVED',
    })
    await expect(
      approveAdminPlusPaymentRequest({ requestId: 'req_1', adminUserId: 'admin_1' }),
    ).rejects.toThrow('already approved')
  })

  it('rejects a pending payment request with optional admin note', async () => {
    mockPrisma.plusPaymentRequest.updateMany.mockResolvedValueOnce({ count: 1 })
    mockPrisma.plusPaymentRequest.findUniqueOrThrow.mockResolvedValueOnce({
      id: 'req_2',
      interval: 'MONTHLY',
      amountCents: 990,
      currency: 'MYR',
      receiptUrl: 'https://cdn.example.com/r2.png',
      note: null,
      status: 'REJECTED',
      adminNote: 'Blurry screenshot',
      reviewedAt: new Date('2026-12-29T08:00:00.000Z'),
      createdAt: new Date('2026-12-29T07:00:00.000Z'),
    })

    const res = await rejectAdminPlusPaymentRequest({
      requestId: 'req_2',
      adminUserId: 'admin_1',
      adminNote: 'Blurry screenshot',
    })
    expect(res.request.status).toBe('REJECTED')
    expect(res.request.adminNote).toBe('Blurry screenshot')
  })

  it('stacks granted duration on top of remaining active Plus days', () => {
    const now = new Date('2026-12-29T00:00:00.000Z')
    const currentExpiry = new Date('2027-01-08T00:00:00.000Z')
    const stacked = computeGrantedPlanExpiry('PLUS', currentExpiry, 30, now)
    expect(stacked.toISOString()).toBe('2027-02-07T00:00:00.000Z')

    const fresh = computeGrantedPlanExpiry('FREE', null, 365, now)
    expect(fresh.toISOString()).toBe('2027-12-29T00:00:00.000Z')
  })

  it('grants Plus directly in a transaction and revokes back to FREE', async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: 'usr_10',
      plan: 'FREE',
      planExpiresAt: null,
      locale: 'en',
    })
    mockPrisma.user.update.mockResolvedValueOnce({
      id: 'usr_10',
      displayName: 'Aina',
      email: 'aina@example.com',
      avatarUrl: null,
      referralCode: 'AINA10',
      plan: 'PLUS',
      planInterval: 'YEARLY',
      planExpiresAt: new Date(Date.now() + 372 * 24 * 60 * 60 * 1000),
      createdAt: new Date('2026-12-01T00:00:00.000Z'),
      lastActiveAt: new Date('2026-12-29T00:00:00.000Z'),
    })

    const res = await grantAdminPlus({ userId: 'usr_10', interval: 'YEARLY', bonusDays: 7 })
    expect(res.daysGranted).toBe(372)
    expect(res.user.isPlus).toBe(true)

    mockPrisma.user.findUnique.mockResolvedValueOnce({ id: 'usr_10' })
    mockPrisma.user.update.mockResolvedValueOnce({
      id: 'usr_10',
      displayName: 'Aina',
      email: 'aina@example.com',
      avatarUrl: null,
      referralCode: null,
      plan: 'FREE',
      planInterval: null,
      planExpiresAt: null,
      createdAt: new Date('2026-12-01T00:00:00.000Z'),
      lastActiveAt: null,
    })

    const revoked = await revokeAdminPlus('usr_10')
    expect(revoked.user.plan).toBe('FREE')
    expect(revoked.user.isPlus).toBe(false)
  })

  it('lists users with activePlusCount', async () => {
    mockPrisma.user.findMany.mockResolvedValueOnce([
      {
        id: 'usr_1',
        displayName: 'Marcus',
        email: 'marcus@example.com',
        avatarUrl: null,
        referralCode: 'MARCUS',
        plan: 'PLUS',
        planInterval: 'YEARLY',
        planExpiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        createdAt: new Date('2026-12-01T00:00:00.000Z'),
        lastActiveAt: new Date('2026-12-29T00:00:00.000Z'),
      },
    ])
    mockPrisma.user.count.mockResolvedValueOnce(4)

    const res = await listAdminPlusUsers({ q: 'marcus', filter: 'plus', limit: 20 })
    expect(res.activePlusCount).toBe(4)
    expect(res.items).toHaveLength(1)
  })
})
