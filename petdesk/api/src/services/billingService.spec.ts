import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockPrisma, mockCreateAndPushNotifications } = vi.hoisted(() => {
  const userMock = {
    findUnique: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
    update: vi.fn(),
  }
  const prisma = {
    user: userMock,
    $transaction: vi.fn(async (fn: (tx: { user: typeof userMock }) => Promise<unknown>) =>
      fn({ user: userMock }),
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

import { computeGrantedPlanExpiry } from '../lib/billingRules.js'
import {
  getBillingSummaryForUser,
  getPlansCatalog,
  grantAdminPlus,
  listAdminPlusUsers,
  revokeAdminPlus,
} from './billingService.js'

describe('billingService', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('returns plans catalog with WhatsApp checkout phone', () => {
    const catalog = getPlansCatalog()
    expect(catalog.currency).toBe('MYR')
    expect(catalog.checkoutEnabled).toBe(false)
    expect(catalog.whatsappPhone).toBe('601116190327')
    expect(catalog.plans.MONTHLY.amountCents).toBe(990)
    expect(catalog.plans.YEARLY.amountCents).toBe(7900)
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
    expect(summary.catalog.checkoutEnabled).toBe(false)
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

  it('stacks granted duration on top of remaining active Plus days', () => {
    const now = new Date('2026-12-29T00:00:00.000Z')
    const currentExpiry = new Date('2027-01-08T00:00:00.000Z')
    const stacked = computeGrantedPlanExpiry('PLUS', currentExpiry, 30, now)
    expect(stacked.toISOString()).toBe('2027-02-07T00:00:00.000Z')

    const fresh = computeGrantedPlanExpiry('FREE', null, 365, now)
    expect(fresh.toISOString()).toBe('2027-12-29T00:00:00.000Z')

    const expired = computeGrantedPlanExpiry(
      'PLUS',
      new Date('2026-12-01T00:00:00.000Z'),
      30,
      now,
    )
    expect(expired.toISOString()).toBe('2027-01-28T00:00:00.000Z')
  })

  it('grants Plus in a transaction and pushes a PLUS_ACTIVATED notification', async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: 'usr_10',
      plan: 'FREE',
      planExpiresAt: null,
      locale: 'en',
    })
    const expectedExpiry = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
    mockPrisma.user.update.mockResolvedValueOnce({
      id: 'usr_10',
      displayName: 'Aina',
      email: 'aina@example.com',
      avatarUrl: null,
      referralCode: 'AINA10',
      plan: 'PLUS',
      planInterval: 'YEARLY',
      planExpiresAt: expectedExpiry,
      createdAt: new Date('2026-12-01T00:00:00.000Z'),
      lastActiveAt: new Date('2026-12-29T00:00:00.000Z'),
    })

    const res = await grantAdminPlus({ userId: 'usr_10', interval: 'YEARLY', bonusDays: 7 })
    expect(res.daysGranted).toBe(372)
    expect(res.user.isPlus).toBe(true)
    expect(res.user.planInterval).toBe('YEARLY')
    expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1)
    expect(mockCreateAndPushNotifications).toHaveBeenCalledWith([
      expect.objectContaining({
        userId: 'usr_10',
        type: 'PLUS_ACTIVATED',
        targetUrl: '/plus',
      }),
    ])
  })

  it('revokes Plus back to FREE cleanly', async () => {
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

    const res = await revokeAdminPlus('usr_10')
    expect(res.user.plan).toBe('FREE')
    expect(res.user.isPlus).toBe(false)
    expect(res.user.planExpiresAt).toBeNull()
  })

  it('lists users with activePlusCount and search filters', async () => {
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
    expect(res.items[0].isPlus).toBe(true)
  })
})
