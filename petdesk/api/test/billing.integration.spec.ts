import crypto from 'node:crypto'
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

describe('PetDesk Plus HitPay Billing, Real-Time Expiry & 3-Day Reminder (Postgres 16)', () => {
  const app = createTestApp()
  const originalWebhookSalt = process.env.HITPAY_WEBHOOK_SALT

  beforeAll(async () => {
    process.env.HITPAY_WEBHOOK_SALT = 'it-hitpay-webhook-salt'
    await cleanup()
  })

  afterAll(async () => {
    if (originalWebhookSalt === undefined) {
      delete process.env.HITPAY_WEBHOOK_SALT
    } else {
      process.env.HITPAY_WEBHOOK_SALT = originalWebhookSalt
    }
    await cleanup()
    await prisma.$disconnect()
  })

  it('creates fee-optimized orders, fulfills via HMAC webhook idempotently, unlocks Plus features, sends 3-day expiry reminder once, and reverts to FREE on expiry', async () => {
    const syncRes = await request(app)
      .post('/api/auth/sync')
      .set(devAuthHeaders(USER))
      .expect(200)
    const userId: string = syncRes.body.user.id

    // 1. Plan catalog returns fee-optimized payment methods per plan
    const plansRes = await request(app).get('/api/billing/plans').expect(200)
    expect(plansRes.body.plans.MONTHLY.amountCents).toBe(990)
    expect(plansRes.body.plans.MONTHLY.paymentMethods).not.toContain('fpx')
    expect(plansRes.body.plans.MONTHLY.paymentMethods).not.toContain('card')
    expect(plansRes.body.plans.YEARLY.amountCents).toBe(7900)
    expect(plansRes.body.plans.YEARLY.paymentMethods).toContain('fpx')
    expect(plansRes.body.plans.YEARLY.paymentMethods).toContain('card')

    // 2. Create a MONTHLY checkout order (dev mode since HITPAY_API_KEY is unset in test)
    const checkoutRes = await request(app)
      .post('/api/billing/checkout')
      .set(devAuthHeaders(USER))
      .send({ interval: 'MONTHLY' })
      .expect(201)
    const orderId: string = checkoutRes.body.order.id
    expect(checkoutRes.body.order.amountCents).toBe(990)

    // 3. Reject invalid HMAC signature on webhook
    const payloadObj = {
      reference_number: orderId,
      payment_request_id: `${MARKER}-hp-req-1`,
      payment_id: `${MARKER}-hp-pay-1`,
      status: 'completed',
      amount: '9.90',
      currency: 'MYR',
      payment_type: 'duitnow',
    }
    const rawJson = JSON.stringify(payloadObj)

    await request(app)
      .post('/api/billing/hitpay/webhook')
      .set('Content-Type', 'application/json')
      .set('Hitpay-Signature', 'invalid-signature')
      .send(rawJson)
      .expect(401)

    // 4. Valid HMAC webhook fulfills order & activates Plus
    const validSig = crypto
      .createHmac('sha256', 'it-hitpay-webhook-salt')
      .update(Buffer.from(rawJson, 'utf8'))
      .digest('hex')

    await request(app)
      .post('/api/billing/hitpay/webhook')
      .set('Content-Type', 'application/json')
      .set('Hitpay-Signature', validSig)
      .send(rawJson)
      .expect(200)

    const meAfterPaid = await request(app)
      .get('/api/billing/me')
      .set(devAuthHeaders(USER))
      .expect(200)
    expect(meAfterPaid.body.subscription.isPlus).toBe(true)
    expect(meAfterPaid.body.subscription.plan).toBe('PLUS')
    expect(meAfterPaid.body.subscription.interval).toBe('MONTHLY')
    const firstExpiresAt: string = meAfterPaid.body.subscription.expiresAt

    // 5. Duplicate webhook is idempotent (must NOT double-extend planExpiresAt)
    await request(app)
      .post('/api/billing/hitpay/webhook')
      .set('Content-Type', 'application/json')
      .set('Hitpay-Signature', validSig)
      .send(rawJson)
      .expect(200)

    const meAfterDup = await request(app)
      .get('/api/billing/me')
      .set(devAuthHeaders(USER))
      .expect(200)
    expect(meAfterDup.body.subscription.expiresAt).toBe(firstExpiresAt)

    // 6. 3-day expiry reminder dispatches exactly once when expiring within 3 days
    const expiresIn2Days = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000)
    await prisma.user.update({
      where: { id: userId },
      data: { planExpiresAt: expiresIn2Days, planExpiryReminderSentFor: null },
    })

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

    // 7. Once planExpiresAt is in the past, effective plan automatically reverts to FREE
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
