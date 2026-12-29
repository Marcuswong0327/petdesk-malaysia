import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '../src/lib/prisma.js'
import { dispatchExpiringPlusReminders } from '../src/services/notificationService.js'
import { createTestApp, devAuthHeaders } from './app.js'

const MARKER = 'it-billing-v1'
const USER = {
  uid: `${MARKER}-user`,
  email: `${MARKER}-user@petdesk.example.invalid`,
  name: 'Plus Tester',
}

async function cleanup() {
  await prisma.user.deleteMany({
    where: { firebaseUid: USER.uid },
  })
}

describe('PetDesk Plus Plan Resolution, Real-Time Expiry & 3-Day Reminder (Postgres 16)', () => {
  const app = createTestApp()

  beforeAll(async () => {
    await cleanup()
  })

  afterAll(async () => {
    await cleanup()
    await prisma.$disconnect()
  })

  it('serves plan catalog, reflects active Plus passes, sends 3-day expiry reminder once, and reverts to FREE on expiry', async () => {
    const syncRes = await request(app)
      .post('/api/auth/sync')
      .set(devAuthHeaders(USER))
      .expect(200)
    const userId: string = syncRes.body.user.id

    // 1. Plan catalog exposes Monthly & Yearly pricing with checkout disabled
    const plansRes = await request(app).get('/api/billing/plans').expect(200)
    expect(plansRes.body.checkoutEnabled).toBe(false)
    expect(plansRes.body.plans.MONTHLY.amountCents).toBe(990)
    expect(plansRes.body.plans.YEARLY.amountCents).toBe(7900)

    // 2. Active Plus user sees Plus summary and triggers 3-day expiry reminder exactly once
    const expiresIn2Days = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000)
    await prisma.user.update({
      where: { id: userId },
      data: {
        plan: 'PLUS',
        planInterval: 'MONTHLY',
        planExpiresAt: expiresIn2Days,
        planExpiryReminderSentFor: null,
      },
    })

    const meActive = await request(app)
      .get('/api/billing/me')
      .set(devAuthHeaders(USER))
      .expect(200)
    expect(meActive.body.subscription.isPlus).toBe(true)
    expect(meActive.body.subscription.plan).toBe('PLUS')
    expect(meActive.body.subscription.interval).toBe('MONTHLY')

    const reminderRun1 = await dispatchExpiringPlusReminders()
    expect(reminderRun1.notifiedCount).toBeGreaterThanOrEqual(1)

    const reminderNotifs = await prisma.notification.findMany({
      where: { userId, type: 'PLUS_EXPIRING' },
      select: { id: true, targetUrl: true },
    })
    expect(reminderNotifs).toHaveLength(1)
    expect(reminderNotifs[0]?.targetUrl).toBe('/plus')

    // Second run must NOT send a duplicate reminder for the same expiry window
    const reminderRun2 = await dispatchExpiringPlusReminders()
    expect(reminderRun2.notifiedCount).toBe(0)

    // 3. Once planExpiresAt is in the past, effective plan automatically reverts to FREE
    await prisma.user.update({
      where: { id: userId },
      data: { planExpiresAt: new Date(Date.now() - 60_000) },
    })

    const meExpired = await request(app)
      .get('/api/users/me')
      .set(devAuthHeaders(USER))
      .expect(200)
    expect(meExpired.body.user.plan).toBe('FREE')
    expect(meExpired.body.user.planExpiresAt).toBeNull()
  })
})
