import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockPrisma } = vi.hoisted(() => {
  const prisma = {
    user: {
      findUnique: vi.fn(),
    },
  }
  return { mockPrisma: prisma }
})

vi.mock('../lib/prisma.js', () => ({
  prisma: mockPrisma,
}))

import { getBillingSummaryForUser, getPlansCatalog } from './billingService.js'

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
})
