import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '../src/lib/prisma.js'
import { createTestApp, devAuthHeaders } from './app.js'

const MARKER = 'it-rewards-v1'
const ADMIN = {
  uid: `${MARKER}-admin`,
  email: `${MARKER}-admin@petdesk.example.invalid`,
  name: 'Admin Marcus',
}
const HOST = {
  uid: `${MARKER}-host`,
  email: `${MARKER}-host@petdesk.example.invalid`,
  name: 'Chloe Tan',
}
const REF_1 = {
  uid: `${MARKER}-ref-1`,
  email: `${MARKER}-ref1@petdesk.example.invalid`,
  name: 'Friend One',
}
const REF_2 = {
  uid: `${MARKER}-ref-2`,
  email: `${MARKER}-ref2@petdesk.example.invalid`,
  name: 'Friend Two',
}
const REF_3 = {
  uid: `${MARKER}-ref-3`,
  email: `${MARKER}-ref3@mailinator.com`, // Intentional disposable domain for soft-flag test
  name: 'Friend Three',
}

function adminHeaders() {
  return {
    ...devAuthHeaders(ADMIN),
    'x-dev-admin': 'true',
  }
}

async function cleanup() {
  const users = await prisma.user.findMany({
    where: {
      firebaseUid: { in: [ADMIN.uid, HOST.uid, REF_1.uid, REF_2.uid, REF_3.uid] },
    },
    select: { id: true },
  })
  const userIds = users.map((u) => u.id)
  if (userIds.length > 0) {
    await prisma.rewardRedemption.deleteMany({ where: { userId: { in: userIds } } })
    await prisma.pointLedger.deleteMany({ where: { userId: { in: userIds } } })
    await prisma.pushDeviceSighting.deleteMany({ where: { userId: { in: userIds } } })
  }
  await prisma.rewardItem.deleteMany({
    where: { slug: `${MARKER}-test-gift` },
  })
  await prisma.user.deleteMany({
    where: {
      firebaseUid: { in: [ADMIN.uid, HOST.uid, REF_1.uid, REF_2.uid, REF_3.uid] },
    },
  })
}

describe('Rewards Points Ledger, Starter Quests, Referrals, Daily Habits, WhatsApp Redemptions & Fraud Soft-Flags (Postgres 16)', () => {
  const app = createTestApp()

  beforeAll(async () => {
    await cleanup()
  })

  afterAll(async () => {
    await cleanup()
    await prisma.$disconnect()
  })

  it('seeds the 6 starter Shopee MY & RM 15 Touch n Go catalog items via migration', async () => {
    await request(app).post('/api/auth/sync').set(devAuthHeaders(HOST)).expect(200)
    const overview = await request(app)
      .get('/api/rewards/overview')
      .set(devAuthHeaders(HOST))
      .expect(200)

    const slugs = overview.body.catalog.map((i: { slug: string }) => i.slug)
    expect(slugs).toContain('ciao-churu-4pack')
    expect(slugs).toContain('dog-dental-chews')
    expect(slugs).toContain('catnip-feather-toy')
    expect(slugs).toContain('pet-grooming-brush')
    expect(slugs).toContain('poop-bag-box')
    expect(slugs).toContain('rm15-tng-evoucher')

    const tng = overview.body.catalog.find(
      (i: { slug: string }) => i.slug === 'rm15-tng-evoucher',
    )
    expect(tng.title).toBe("RM 15 Touch 'n Go e-Voucher")
    expect(tng.pointsCost).toBe(1000)
  })

  it('awards idempotent Starter Kit (+70), 5-step Referral (+100 each) + 3-friend milestone (+50), Daily Habits + Streak, atomic WhatsApp Redemption + Admin Refund, and soft fraud flags', async () => {
    await request(app).post('/api/auth/sync').set(adminHeaders()).expect(200)
    const hostSync = await request(app).post('/api/auth/sync').set(devAuthHeaders(HOST)).expect(200)
    const hostId: string = hostSync.body.user.id

    const genRes = await request(app)
      .post('/api/referrals/generate')
      .set(devAuthHeaders(HOST))
      .expect(201)
    const hostCode: string = genRes.body.referralCode

    // Host creates a community post (text only) so referred friends have another user's post to comment/like
    // This also awards HOST +20 pts for their "Share first post" starter task!
    const hostPostRes = await request(app)
      .post('/api/posts')
      .set(devAuthHeaders(HOST))
      .send({ content: 'Welcome to PetDesk Malaysia!' })
      .expect(201)
    const hostPostId: string = hostPostRes.body.post.id
    expect(hostPostRes.body.starterPointsAwarded).toBe(20)

    // Helper: bring a referred friend through all 5 starter tasks
    const sharedPushToken = `${MARKER}-shared-push-token-abcdef1234567890`

    async function completeAll5ForFriend(
      friend: typeof REF_1,
      token: string,
    ): Promise<{ userId: string }> {
      const syncRes = await request(app)
        .post('/api/auth/sync')
        .set(devAuthHeaders(friend))
        .send({
          isStandalone: true,
          clientEnv: 'ios-pwa',
          pendingReferralCode: hostCode,
        })
        .expect(200)

      await request(app)
        .post('/api/notifications/devices')
        .set(devAuthHeaders(friend))
        .send({ token, platform: 'web-ios' })
        .expect(201)

      await request(app)
        .post('/api/pets')
        .set(devAuthHeaders(friend))
        .send({ name: `${friend.name} Pet`, species: 'Cat' })
        .expect(201)

      await request(app)
        .post('/api/posts')
        .set(devAuthHeaders(friend))
        .send({
          content: `Meet ${friend.name}'s cat!`,
        })
        .expect(201)

      // Liking alone should NOT award the 20-pt "Comment & Like" task yet
      const likeRes = await request(app)
        .post(`/api/posts/${hostPostId}/like`)
        .set(devAuthHeaders(friend))
        .expect(200)
      expect(likeRes.body.starterPointsAwarded).toBe(0)

      // Commenting completes the "Comment & Like" task (+20 pts) and qualifies the referral!
      const commentRes = await request(app)
        .post(`/api/posts/${hostPostId}/comments`)
        .set(devAuthHeaders(friend))
        .send({ content: `Hi from ${friend.name}!` })
        .expect(201)
      expect(commentRes.body.starterPointsAwarded).toBe(20)

      return { userId: syncRes.body.user.id }
    }

    // REF_1 and REF_2 share the exact same PushDevice token -> triggers SHARED_PUSH_DEVICE sighting
    // REF_3 uses @mailinator.com -> triggers DISPOSABLE_EMAIL soft flag
    await completeAll5ForFriend(REF_1, sharedPushToken)
    await completeAll5ForFriend(REF_2, sharedPushToken)
    await completeAll5ForFriend(REF_3, `${MARKER}-unique-token-ref3-1234567890`)

    // Verify REF_1 received 70 starter pts only (10+10+10+20+20, no completion bonus)
    const ref1Overview1 = await request(app)
      .get('/api/rewards/overview')
      .set(devAuthHeaders(REF_1))
      .expect(200)
    expect(ref1Overview1.body.starterKit.completedCount).toBe(5)
    expect(ref1Overview1.body.starterKit.bonusAwarded).toBe(false)
    expect(ref1Overview1.body.starterKit.bonusPoints).toBe(0)
    expect(ref1Overview1.body.starterKit.totalPossiblePoints).toBe(70)
    expect(ref1Overview1.body.pointsBalance).toBe(70)
    expect(ref1Overview1.body.streak.currentStreak).toBe(0)
    expect(ref1Overview1.body.streak.activeToday).toBe(false)
    expect(ref1Overview1.body.dailyHabits.items.map((h: { key: string }) => h.key)).toEqual([
      'CARE_LOG',
      'REMINDER',
    ])
    expect(ref1Overview1.body.dailyHabits.maxDailyPoints).toBe(10)

    // Repeated overview calls never double-credit
    const ref1Overview2 = await request(app)
      .get('/api/rewards/overview')
      .set(devAuthHeaders(REF_1))
      .expect(200)
    expect(ref1Overview2.body.pointsBalance).toBe(70)

    // Verify HOST received 20 (first post) + 3 * 100 (qualified referrals) + 50 (3-friend milestone) = 370 pts
    const hostOverview1 = await request(app)
      .get('/api/rewards/overview')
      .set(devAuthHeaders(HOST))
      .expect(200)
    expect(hostOverview1.body.referralProgress.qualifiedCount).toBe(3)
    expect(hostOverview1.body.referralProgress.milestones[0].achieved).toBe(true)
    expect(hostOverview1.body.pointsBalance).toBe(370)

    // Verify Daily Habits + Habit-Gated Streak on HOST:
    // Create a pet profile for HOST first (+10 starter pts) since logs & reminders require a pet
    const hostPetRes = await request(app)
      .post('/api/pets')
      .set(devAuthHeaders(HOST))
      .send({ name: 'Biscuit', species: 'Dog' })
      .expect(201)
    const hostPetId: string = hostPetRes.body.pet.id
    expect(hostPetRes.body.starterPointsAwarded).toBe(10)

    // 1) CareLog (+5) + Day-1 Streak (+2) = +7 pts
    const careRes = await request(app)
      .post('/api/care-logs')
      .set(devAuthHeaders(HOST))
      .send({ categoryKey: 'food', petId: hostPetId, note: 'Morning kibble' })
      .expect(201)
    expect(careRes.body.rewardEarned.habitPoints).toBe(5)
    expect(careRes.body.rewardEarned.streakPoints).toBe(2)
    expect(careRes.body.rewardEarned.currentStreak).toBe(1)

    // Repeat CareLog same day -> 0 points
    const careRes2 = await request(app)
      .post('/api/care-logs')
      .set(devAuthHeaders(HOST))
      .send({ categoryKey: 'food', petId: hostPetId, note: 'Lunch kibble' })
      .expect(201)
    expect(careRes2.body.rewardEarned).toBeNull()

    // 2) Reminder (+5, streak already lit today so +0 streak)
    const remRes = await request(app)
      .post('/api/reminders')
      .set(devAuthHeaders(HOST))
      .send({
        category: 'vaccine',
        title: 'Annual booster',
        petId: hostPetId,
        scheduleType: 'ONE_OFF',
        dueAt: new Date(Date.now() + 86_400_000).toISOString(),
      })
      .expect(201)
    expect(remRes.body.rewardEarned.habitPoints).toBe(5)
    expect(remRes.body.rewardEarned.streakPoints).toBe(0)

    // 3) Commenting on another user's post earns NO daily habit points and does NOT extend streak
    const ref1Posts = await prisma.post.findMany({
      where: { author: { firebaseUid: REF_1.uid }, deletedAt: null },
      select: { id: true },
    })
    const otherCommentRes = await request(app)
      .post(`/api/posts/${ref1Posts[0].id}/comments`)
      .set(devAuthHeaders(HOST))
      .send({ content: 'So adorable!' })
      .expect(201)
    expect(otherCommentRes.body.rewardEarned).toBeNull()
    expect(otherCommentRes.body.starterPointsAwarded).toBe(0)

    // Also verify commenting again does NOT light REF_1's streak or double-credit starter points
    const ref1CommentRes = await request(app)
      .post(`/api/posts/${hostPostId}/comments`)
      .set(devAuthHeaders(REF_1))
      .send({ content: 'Thanks for inviting me!' })
      .expect(201)
    expect(ref1CommentRes.body.rewardEarned).toBeNull()
    expect(ref1CommentRes.body.starterPointsAwarded).toBe(0)
    const ref1OverviewAfterComment = await request(app)
      .get('/api/rewards/overview')
      .set(devAuthHeaders(REF_1))
      .expect(200)
    expect(ref1OverviewAfterComment.body.pointsBalance).toBe(70)
    expect(ref1OverviewAfterComment.body.streak.currentStreak).toBe(0)
    expect(ref1OverviewAfterComment.body.streak.activeToday).toBe(false)

    // HOST balance should now be 370 + 10 (create pet starter) + 5 + 2 + 5 = 392 pts
    const hostOverviewAfterHabits = await request(app)
      .get('/api/rewards/overview')
      .set(devAuthHeaders(HOST))
      .expect(200)
    expect(hostOverviewAfterHabits.body.pointsBalance).toBe(392)
    expect(hostOverviewAfterHabits.body.streak.currentStreak).toBe(1)
    expect(hostOverviewAfterHabits.body.streak.activeToday).toBe(true)

    // Verify Admin Referrals surfaces soft fraud flags:
    // REF_1 & REF_2 -> SHARED_PUSH_DEVICE, REF_3 -> DISPOSABLE_EMAIL
    const adminRefUsers = await request(app)
      .get(`/api/admin/referrals/${hostId}/users`)
      .set(adminHeaders())
      .expect(200)
    const u1 = adminRefUsers.body.users.find((u: { displayName: string }) => u.displayName === 'Friend One')
    const u2 = adminRefUsers.body.users.find((u: { displayName: string }) => u.displayName === 'Friend Two')
    const u3 = adminRefUsers.body.users.find((u: { displayName: string }) => u.displayName === 'Friend Three')
    expect(u1.fraudFlags).toContain('SHARED_PUSH_DEVICE')
    expect(u2.fraudFlags).toContain('SHARED_PUSH_DEVICE')
    expect(u3.fraudFlags).toContain('DISPOSABLE_EMAIL')

    // Admin creates a low-cost test gift (300 pts, stock 1) so HOST (392 pts) can redeem & verify atomic stock + refund
    const createdGiftRes = await request(app)
      .post('/api/admin/rewards/items')
      .set(adminHeaders())
      .send({
        slug: `${MARKER}-test-gift`,
        title: 'Test Cat Treat Pack',
        description: 'Integration test Shopee gift',
        category: 'CAT',
        pointsCost: 300,
        monthlyCap: 1,
        stockRemaining: 1,
      })
      .expect(201)
    const testGiftId: string = createdGiftRes.body.item.id

    // REF_1 (70 pts) cannot redeem 300-pt gift -> 400 INSUFFICIENT_POINTS
    await request(app)
      .post('/api/rewards/redeem')
      .set(devAuthHeaders(REF_1))
      .send({ rewardItemId: testGiftId })
      .expect(400)

    // HOST (392 pts) redeems -> balance drops to 92, stock drops to 0, WhatsApp URL pre-filled
    const redeemRes = await request(app)
      .post('/api/rewards/redeem')
      .set(devAuthHeaders(HOST))
      .send({ rewardItemId: testGiftId })
      .expect(201)
    expect(redeemRes.body.pointsBalance).toBe(92)
    expect(redeemRes.body.stockRemaining).toBe(0)
    expect(redeemRes.body.redemption.code).toMatch(/^PD-[A-Z2-9]{5}$/)
    expect(redeemRes.body.whatsappUrl).toContain('https://wa.me/601116190327?text=')
    expect(decodeURIComponent(redeemRes.body.whatsappUrl)).toContain('Test Cat Treat Pack')
    expect(decodeURIComponent(redeemRes.body.whatsappUrl)).toContain(redeemRes.body.redemption.code)

    // Second redemption attempt while stock = 0 fails cleanly (409 OUT_OF_STOCK after balance check or 400)
    await prisma.user.update({ where: { id: hostId }, data: { pointsBalance: 500 } })
    await request(app)
      .post('/api/rewards/redeem')
      .set(devAuthHeaders(HOST))
      .send({ rewardItemId: testGiftId })
      .expect(409)
    // Restore exact 92 balance before testing refund
    await prisma.user.update({ where: { id: hostId }, data: { pointsBalance: 92 } })

    // Admin rejects redemption -> atomically refunds +300 pts (back to 392) and restores stock to 1
    const redemptionId: string = redeemRes.body.redemption.id
    const rejectRes = await request(app)
      .patch(`/api/admin/rewards/redemptions/${redemptionId}`)
      .set(adminHeaders())
      .send({ status: 'REJECTED', adminNote: 'Cancelled per WhatsApp request' })
      .expect(200)
    expect(rejectRes.body.redemption.status).toBe('REJECTED')
    expect(rejectRes.body.redemption.refunded).toBe(true)

    // Double-reject is rejected with 409 (no double refund)
    await request(app)
      .patch(`/api/admin/rewards/redemptions/${redemptionId}`)
      .set(adminHeaders())
      .send({ status: 'REJECTED' })
      .expect(409)

    const [hostAfterRefund, giftAfterRefund] = await Promise.all([
      prisma.user.findUnique({ where: { id: hostId }, select: { pointsBalance: true } }),
      prisma.rewardItem.findUnique({ where: { id: testGiftId }, select: { stockRemaining: true } }),
    ])
    expect(hostAfterRefund?.pointsBalance).toBe(392)
    expect(giftAfterRefund?.stockRemaining).toBe(1)

    // Re-redeem and test Admin SHIPPED flow + tracking number
    const redeem2 = await request(app)
      .post('/api/rewards/redeem')
      .set(devAuthHeaders(HOST))
      .send({ rewardItemId: testGiftId })
      .expect(201)
    const shipRes = await request(app)
      .patch(`/api/admin/rewards/redemptions/${redeem2.body.redemption.id}`)
      .set(adminHeaders())
      .send({ status: 'SHIPPED', trackingNumber: 'SPXMY123456789' })
      .expect(200)
    expect(shipRes.body.redemption.status).toBe('SHIPPED')
    expect(shipRes.body.redemption.trackingNumber).toBe('SPXMY123456789')
  })
})
