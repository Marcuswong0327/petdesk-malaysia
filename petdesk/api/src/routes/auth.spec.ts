import type { NextFunction, Request, Response } from 'express'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const {
  mockExtractVerifiedIdentity,
  mockUpsertUserFromIdentity,
  mockRecordUserClientStatus,
  mockTryAutoApplyPendingReferral,
  mockSyncUserStarterAndReferralRewards,
  mockPrisma,
} = vi.hoisted(() => ({
  mockExtractVerifiedIdentity: vi.fn(),
  mockUpsertUserFromIdentity: vi.fn(),
  mockRecordUserClientStatus: vi.fn(),
  mockTryAutoApplyPendingReferral: vi.fn(),
  mockSyncUserStarterAndReferralRewards: vi.fn(),
  mockPrisma: {
    user: { findUnique: vi.fn() },
    postStar: { count: vi.fn() },
    post: { aggregate: vi.fn() },
    follow: { count: vi.fn() },
  },
}))

vi.mock('../middleware/auth.js', () => ({
  extractVerifiedIdentity: mockExtractVerifiedIdentity,
  upsertUserFromIdentity: mockUpsertUserFromIdentity,
  toAuthedUser: (row: Record<string, unknown>, isAdmin: boolean) => ({ ...row, isAdmin }),
  USER_SELECT: { id: true },
}))

vi.mock('../services/referralService.js', () => ({
  recordUserClientStatus: mockRecordUserClientStatus,
  tryAutoApplyPendingReferral: mockTryAutoApplyPendingReferral,
}))

vi.mock('../services/rewardsService.js', () => ({
  syncUserStarterAndReferralRewards: mockSyncUserStarterAndReferralRewards,
}))

vi.mock('../lib/prisma.js', () => ({
  prisma: mockPrisma,
}))

import { authRouter } from './auth.js'

const BASE_USER = {
  id: 'user-1',
  firebaseUid: 'fb-1',
  email: 'existing@example.com',
  displayName: 'Existing User',
  avatarUrl: null,
  bio: null,
  postsCount: 0,
  followersCount: 0,
  followingCount: 0,
  plan: 'FREE',
  locale: 'en',
  theme: 'system',
  referralCode: null,
  referredById: null,
  pointsBalance: 0,
  currentStreak: 0,
  longestStreak: 0,
  lastStreakDate: null,
  isAdmin: false,
}

async function invokeSyncHandler(body: Record<string, unknown>) {
  const layer = authRouter.stack.find(
    (entry) => entry.route?.path === '/sync' && entry.route.stack.length > 0,
  )
  if (!layer?.route?.stack[0]) {
    throw new Error('POST /sync handler not registered on authRouter')
  }
  const handler = layer.route.stack[0].handle as (
    req: Request,
    res: Response,
    next: NextFunction,
  ) => Promise<void>

  let jsonPayload: unknown = undefined
  const req = { body } as Request
  const res = {
    json(payload: unknown) {
      jsonPayload = payload
      return this
    },
  } as unknown as Response
  const next = vi.fn() as unknown as NextFunction

  await handler(req, res, next)
  return { body: jsonPayload as Record<string, unknown>, next }
}

describe('POST /api/auth/sync pending referral attribution', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockExtractVerifiedIdentity.mockResolvedValue({
      firebaseUid: 'fb-1',
      email: 'existing@example.com',
      displayName: 'Existing User',
      avatarUrl: null,
    })
    mockRecordUserClientStatus.mockResolvedValue({})
    mockSyncUserStarterAndReferralRewards.mockResolvedValue({ starterPointsAwarded: 0 })
    mockPrisma.postStar.count.mockResolvedValue(0)
    mockPrisma.post.aggregate.mockResolvedValue({ _sum: { likeCount: 2, starCount: 1 } })
    mockPrisma.follow.count.mockImplementation(
      async ({ where }: { where: Record<string, string> }) => {
        if (where.followingId === 'user-1') return 5
        if (where.followerId === 'user-1') return 2
        return 0
      },
    )
  })

  it('does NOT auto-apply pendingReferralCode when an existing account logs in again (isNewUser=false)', async () => {
    mockUpsertUserFromIdentity.mockResolvedValueOnce({
      user: BASE_USER,
      isNewUser: false,
    })
    mockTryAutoApplyPendingReferral.mockResolvedValueOnce(true)

    const { body, next } = await invokeSyncHandler({ pendingReferralCode: 'SARAH100' })

    expect(next).not.toHaveBeenCalled()
    expect(mockTryAutoApplyPendingReferral).not.toHaveBeenCalled()
    expect(body.isNewUser).toBe(false)
    expect(body.referralApplied).toBe(false)
    expect(body.user).toMatchObject({
      followersCount: 5,
      followingCount: 2,
      likesAndCollectionsCount: 3,
    })
  })

  it('auto-applies pendingReferralCode when a brand-new account signs in for the first time (isNewUser=true)', async () => {
    mockUpsertUserFromIdentity.mockResolvedValueOnce({
      user: BASE_USER,
      isNewUser: true,
    })
    mockTryAutoApplyPendingReferral.mockResolvedValueOnce(true)
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      ...BASE_USER,
      referredById: 'referrer-1',
    })

    const { body, next } = await invokeSyncHandler({ pendingReferralCode: 'SARAH100' })

    expect(next).not.toHaveBeenCalled()
    expect(mockTryAutoApplyPendingReferral).toHaveBeenCalledWith('user-1', 'SARAH100')
    expect(body.isNewUser).toBe(true)
    expect(body.referralApplied).toBe(true)
  })

  it('forwards preferredLocale and preferredTheme to upsertUserFromIdentity for new-user seeding', async () => {
    mockUpsertUserFromIdentity.mockResolvedValueOnce({
      user: { ...BASE_USER, locale: 'zh', theme: 'dark' },
      isNewUser: true,
    })

    const { body, next } = await invokeSyncHandler({
      preferredLocale: 'zh',
      preferredTheme: 'dark',
    })

    expect(next).not.toHaveBeenCalled()
    expect(mockUpsertUserFromIdentity).toHaveBeenCalledWith(
      expect.objectContaining({ firebaseUid: 'fb-1' }),
      expect.anything(),
      { locale: 'zh', theme: 'dark' },
    )
    expect((body.user as { locale: string; theme: string }).locale).toBe('zh')
    expect((body.user as { locale: string; theme: string }).theme).toBe('dark')
  })

  it('ignores invalid preferredLocale / preferredTheme values safely on sync', async () => {
    mockUpsertUserFromIdentity.mockResolvedValueOnce({
      user: BASE_USER,
      isNewUser: false,
    })

    const { next } = await invokeSyncHandler({
      preferredLocale: 'fr',
      preferredTheme: 'neon',
    })

    expect(next).not.toHaveBeenCalled()
    expect(mockUpsertUserFromIdentity).toHaveBeenCalledWith(
      expect.objectContaining({ firebaseUid: 'fb-1' }),
      expect.anything(),
      undefined,
    )
  })

  it('defers client status and starter reward sync via post-response task for returning users', async () => {
    mockUpsertUserFromIdentity.mockResolvedValueOnce({
      user: BASE_USER,
      isNewUser: false,
    })

    const { body, next } = await invokeSyncHandler({
      isStandalone: true,
      clientEnv: 'ios-pwa',
      pushPermission: 'granted',
    })

    expect(next).not.toHaveBeenCalled()
    expect(body.isNewUser).toBe(false)
    expect(mockRecordUserClientStatus).toHaveBeenCalledWith('user-1', {
      isStandalone: true,
      clientEnv: 'ios-pwa',
      pushPermission: 'granted',
    })
    expect(mockSyncUserStarterAndReferralRewards).toHaveBeenCalledWith('user-1')
  })
})
