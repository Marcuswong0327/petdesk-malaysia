import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockPrisma, mockTx } = vi.hoisted(() => {
  const tx = {
    $queryRaw: vi.fn(),
    user: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
  }
  const prisma = {
    $transaction: vi.fn(async (cb: (client: typeof tx) => Promise<unknown>) => cb(tx)),
    $queryRaw: vi.fn(),
    user: {
      findUnique: vi.fn(),
    },
  }
  return { mockPrisma: prisma, mockTx: tx }
})

vi.mock('../lib/prisma.js', () => ({
  prisma: mockPrisma,
}))

vi.mock('./rewardsService.js', () => ({
  getFraudFlagsForUsers: vi.fn().mockResolvedValue(new Map()),
}))

import {
  applyReferralCode,
  getMyReferralSummary,
  tryAutoApplyPendingReferral,
} from './referralService.js'

describe('referralService new-account attribution guards', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('rejects manual referral apply with 403 REFERRAL_WINDOW_EXPIRED for an existing account older than 24 hours', async () => {
    const oldCreatedAt = new Date(Date.now() - 25 * 60 * 60 * 1000)
    mockTx.$queryRaw.mockResolvedValueOnce([
      { id: 'user-old', referred_by_id: null, created_at: oldCreatedAt },
    ])
    mockTx.user.findUnique.mockResolvedValueOnce({
      id: 'user-referrer',
      displayName: 'Sarah Tan',
      referralCode: 'SARAH100',
    })

    await expect(applyReferralCode('user-old', 'SARAH100')).rejects.toMatchObject({
      status: 403,
      code: 'REFERRAL_WINDOW_EXPIRED',
    })
    expect(mockTx.user.update).not.toHaveBeenCalled()
  })

  it('allows manual referral apply for a newly created account within 24 hours', async () => {
    const recentCreatedAt = new Date(Date.now() - 60 * 60 * 1000)
    mockTx.$queryRaw.mockResolvedValueOnce([
      { id: 'user-new', referred_by_id: null, created_at: recentCreatedAt },
    ])
    mockTx.user.findUnique.mockResolvedValueOnce({
      id: 'user-referrer',
      displayName: 'Sarah Tan',
      referralCode: 'SARAH100',
    })
    mockTx.user.update.mockResolvedValueOnce({ id: 'user-new' })

    const result = await applyReferralCode('user-new', 'sarah100')

    expect(result.referredBy).toEqual({
      id: 'user-referrer',
      displayName: 'Sarah Tan',
      referralCode: 'SARAH100',
    })
    expect(mockTx.user.update).toHaveBeenCalledWith({
      where: { id: 'user-new' },
      data: {
        referredById: 'user-referrer',
        referredAt: expect.any(Date),
      },
      select: { id: true },
    })
  })

  it('rejects re-applying a referral code with 409 REFERRAL_ALREADY_SET even for a new account', async () => {
    const recentCreatedAt = new Date(Date.now() - 5 * 60 * 1000)
    mockTx.$queryRaw.mockResolvedValueOnce([
      { id: 'user-new', referred_by_id: 'user-referrer', created_at: recentCreatedAt },
    ])

    await expect(applyReferralCode('user-new', 'OTHER101')).rejects.toMatchObject({
      status: 409,
      code: 'REFERRAL_ALREADY_SET',
    })
    expect(mockTx.user.update).not.toHaveBeenCalled()
  })

  it('swallows REFERRAL_WINDOW_EXPIRED as false in tryAutoApplyPendingReferral so login never fails', async () => {
    const oldCreatedAt = new Date(Date.now() - 48 * 60 * 60 * 1000)
    mockTx.$queryRaw.mockResolvedValueOnce([
      { id: 'user-old', referred_by_id: null, created_at: oldCreatedAt },
    ])
    mockTx.user.findUnique.mockResolvedValueOnce({
      id: 'user-referrer',
      displayName: 'Sarah Tan',
      referralCode: 'SARAH100',
    })
    mockTx.user.update.mockResolvedValueOnce({ id: 'user-old' })

    const applied = await tryAutoApplyPendingReferral('user-old', 'SARAH100')
    expect(applied).toBe(false)
    expect(mockTx.user.update).not.toHaveBeenCalled()
  })

  it('exposes canApplyReferral=false in getMyReferralSummary for accounts older than 24 hours', async () => {
    const oldCreatedAt = new Date(Date.now() - 30 * 60 * 60 * 1000)
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      referralCode: null,
      referredById: null,
      referredAt: null,
      createdAt: oldCreatedAt,
      referredBy: null,
    })
    mockPrisma.$queryRaw.mockResolvedValueOnce([
      {
        signups_count: 0,
        added_to_home_screen_count: 0,
        notifications_on_count: 0,
        created_pet_count: 0,
        shared_post_count: 0,
        commented_and_liked_count: 0,
        qualified_count: 0,
      },
    ])

    const summary = await getMyReferralSummary('user-old')
    expect(summary.canApplyReferral).toBe(false)
  })

  it('exposes canApplyReferral=true in getMyReferralSummary for unreferred accounts within 24 hours', async () => {
    const freshCreatedAt = new Date(Date.now() - 10 * 60 * 1000)
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      referralCode: null,
      referredById: null,
      referredAt: null,
      createdAt: freshCreatedAt,
      referredBy: null,
    })
    mockPrisma.$queryRaw.mockResolvedValueOnce([
      {
        signups_count: 0,
        added_to_home_screen_count: 0,
        notifications_on_count: 0,
        created_pet_count: 0,
        shared_post_count: 0,
        commented_and_liked_count: 0,
        qualified_count: 0,
      },
    ])

    const summary = await getMyReferralSummary('user-new')
    expect(summary.canApplyReferral).toBe(true)
  })

  it('exposes canApplyReferral=false when referredById is already set even within 24 hours', async () => {
    const freshCreatedAt = new Date(Date.now() - 10 * 60 * 1000)
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      referralCode: null,
      referredById: 'user-referrer',
      referredAt: freshCreatedAt,
      createdAt: freshCreatedAt,
      referredBy: {
        id: 'user-referrer',
        displayName: 'Sarah Tan',
        referralCode: 'SARAH100',
      },
    })
    mockPrisma.$queryRaw.mockResolvedValueOnce([
      {
        signups_count: 0,
        added_to_home_screen_count: 0,
        notifications_on_count: 0,
        created_pet_count: 0,
        shared_post_count: 0,
        commented_and_liked_count: 0,
        qualified_count: 0,
      },
    ])

    const summary = await getMyReferralSummary('user-linked')
    expect(summary.canApplyReferral).toBe(false)
  })
})
