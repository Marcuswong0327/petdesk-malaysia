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

describe('referralService attribution guards', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('allows manual referral apply for any unreferred account regardless of account age', async () => {
    mockTx.$queryRaw.mockResolvedValueOnce([
      { id: 'user-old', referred_by_id: null },
    ])
    mockTx.user.findUnique.mockResolvedValueOnce({
      id: 'user-referrer',
      displayName: 'Sarah Tan',
      referralCode: 'SARAH100',
    })
    mockTx.user.update.mockResolvedValueOnce({ id: 'user-old' })

    const result = await applyReferralCode('user-old', 'sarah100')

    expect(result.referredBy).toEqual({
      id: 'user-referrer',
      displayName: 'Sarah Tan',
      referralCode: 'SARAH100',
    })
    expect(mockTx.user.update).toHaveBeenCalledWith({
      where: { id: 'user-old' },
      data: {
        referredById: 'user-referrer',
        referredAt: expect.any(Date),
      },
      select: { id: true },
    })
  })

  it('rejects re-applying a referral code with 409 REFERRAL_ALREADY_SET', async () => {
    mockTx.$queryRaw.mockResolvedValueOnce([
      { id: 'user-new', referred_by_id: 'user-referrer' },
    ])

    await expect(applyReferralCode('user-new', 'OTHER101')).rejects.toMatchObject({
      status: 409,
      code: 'REFERRAL_ALREADY_SET',
    })
    expect(mockTx.user.update).not.toHaveBeenCalled()
  })

  it('swallows REFERRAL_ALREADY_SET as false in tryAutoApplyPendingReferral so login never fails', async () => {
    mockTx.$queryRaw.mockResolvedValueOnce([
      { id: 'user-linked', referred_by_id: 'user-existing-referrer' },
    ])

    const applied = await tryAutoApplyPendingReferral('user-linked', 'SARAH100')
    expect(applied).toBe(false)
    expect(mockTx.user.update).not.toHaveBeenCalled()
  })

  it('exposes canApplyReferral=true in getMyReferralSummary for unreferred accounts', async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      referralCode: null,
      referredById: null,
      referredAt: null,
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

    const summary = await getMyReferralSummary('user-unreferred')
    expect(summary.canApplyReferral).toBe(true)
  })

  it('exposes canApplyReferral=false when referredById is already set', async () => {
    const referredAt = new Date(Date.now() - 10 * 60 * 1000)
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      referralCode: null,
      referredById: 'user-referrer',
      referredAt,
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
