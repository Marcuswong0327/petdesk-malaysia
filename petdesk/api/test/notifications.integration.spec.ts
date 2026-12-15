import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '../src/lib/prisma.js'
import { createTestApp, devAuthHeaders } from './app.js'

const MARKER = 'it-notif-v2'
const ADMIN = {
  uid: `${MARKER}-admin`,
  email: `${MARKER}-admin@petdesk.example.invalid`,
  name: 'Founder Marcus',
}
const ALICE = {
  uid: `${MARKER}-alice`,
  email: `${MARKER}-alice@petdesk.example.invalid`,
  name: 'Alice Tan',
}
const BOB = {
  uid: `${MARKER}-bob`,
  email: `${MARKER}-bob@petdesk.example.invalid`,
  name: 'Bob Lim',
}
const DORMANT = {
  uid: `${MARKER}-dormant`,
  email: `${MARKER}-dormant@petdesk.example.invalid`,
  name: 'Dormant Parent',
}

function adminHeaders() {
  return {
    ...devAuthHeaders(ADMIN),
    'x-dev-admin': 'true',
  }
}

async function cleanup() {
  await prisma.user.deleteMany({
    where: { firebaseUid: { in: [ADMIN.uid, ALICE.uid, BOB.uid, DORMANT.uid] } },
  })
}

describe('Notifications, Push Devices, Manual Broadcasts & Reminder Dispatch (Postgres 16)', () => {
  const app = createTestApp()

  beforeAll(async () => {
    await cleanup()
  })

  afterAll(async () => {
    await cleanup()
    await prisma.$disconnect()
  })

  it('triggers welcome, actor-named social alerts, preferences, read tracking, push devices, broadcasts, and idempotent reminder dispatch', async () => {
    // 1. First-time signup triggers WELCOME exactly once
    const adminSync1 = await request(app).post('/api/auth/sync').set(adminHeaders()).expect(200)
    expect(adminSync1.body.isNewUser).toBe(true)
    expect(adminSync1.body.user.isAdmin).toBe(true)

    const adminSync2 = await request(app).post('/api/auth/sync').set(adminHeaders()).expect(200)
    expect(adminSync2.body.isNewUser).toBe(false)

    const aliceSync = await request(app).post('/api/auth/sync').set(devAuthHeaders(ALICE)).expect(200)
    const bobSync = await request(app).post('/api/auth/sync').set(devAuthHeaders(BOB)).expect(200)
    const dormantSync = await request(app)
      .post('/api/auth/sync')
      .set(devAuthHeaders(DORMANT))
      .expect(200)

    const aliceId: string = aliceSync.body.user.id
    const bobId: string = bobSync.body.user.id
    const dormantId: string = dormantSync.body.user.id

    const aliceInboxAfterSignup = await request(app)
      .get('/api/notifications')
      .set(devAuthHeaders(ALICE))
      .expect(200)
    expect(aliceInboxAfterSignup.body.unreadCount).toBe(1)
    expect(aliceInboxAfterSignup.body.items).toHaveLength(1)
    expect(aliceInboxAfterSignup.body.items[0].type).toBe('WELCOME')

    // 2. Social events: post like, comment, reply, comment like, follow
    const postRes = await request(app)
      .post('/api/posts')
      .set(devAuthHeaders(ALICE))
      .send({ content: 'Milo tried homemade pumpkin treats today!' })
      .expect(201)
    const postId: string = postRes.body.post.id

    // Self-like should not notify Alice
    await request(app).post(`/api/posts/${postId}/like`).set(devAuthHeaders(ALICE)).expect(200)

    // Bob likes Alice's post -> actor-named POST_LIKE
    await request(app).post(`/api/posts/${postId}/like`).set(devAuthHeaders(BOB)).expect(200)
    // Unlike & re-like rapidly should be deduplicated
    await request(app).delete(`/api/posts/${postId}/like`).set(devAuthHeaders(BOB)).expect(200)
    await request(app).post(`/api/posts/${postId}/like`).set(devAuthHeaders(BOB)).expect(200)

    // Bob comments on Alice's post -> actor-named POST_COMMENT
    const commentRes = await request(app)
      .post(`/api/posts/${postId}/comments`)
      .set(devAuthHeaders(BOB))
      .send({ content: 'Recipe please! My corgi would love this.' })
      .expect(201)
    const commentId: string = commentRes.body.comment.id

    // Alice likes Bob's comment -> actor-named COMMENT_LIKE
    await request(app)
      .post(`/api/comments/${commentId}/like`)
      .set(devAuthHeaders(ALICE))
      .expect(200)

    // Alice replies to Bob's comment -> actor-named COMMENT_REPLY for Bob
    await request(app)
      .post(`/api/posts/${postId}/comments`)
      .set(devAuthHeaders(ALICE))
      .send({ content: 'Just steamed pumpkin + oat flour!', parentId: commentId })
      .expect(201)

    // Bob follows Alice -> actor-named NEW_FOLLOWER
    await request(app).post(`/api/users/${aliceId}/follow`).set(devAuthHeaders(BOB)).expect(200)

    const aliceInbox = await request(app)
      .get('/api/notifications?limit=20')
      .set(devAuthHeaders(ALICE))
      .expect(200)
    const aliceTypes = aliceInbox.body.items.map((n: { type: string }) => n.type)
    // Expect WELCOME + 1 deduped POST_LIKE + POST_COMMENT + NEW_FOLLOWER
    expect(aliceTypes.filter((t: string) => t === 'POST_LIKE')).toHaveLength(1)
    expect(aliceTypes).toContain('POST_COMMENT')
    expect(aliceTypes).toContain('NEW_FOLLOWER')
    const likeNotif = aliceInbox.body.items.find((n: { type: string }) => n.type === 'POST_LIKE')
    expect(likeNotif.title).toContain('Bob Lim')
    expect(likeNotif.actor.id).toBe(bobId)

    const bobInbox = await request(app)
      .get('/api/notifications?limit=20')
      .set(devAuthHeaders(BOB))
      .expect(200)
    const bobReply = bobInbox.body.items.find((n: { type: string }) => n.type === 'COMMENT_REPLY')
    const bobCommentLike = bobInbox.body.items.find(
      (n: { type: string }) => n.type === 'COMMENT_LIKE',
    )
    expect(bobReply.title).toContain('Alice Tan')
    expect(bobCommentLike.title).toContain('Alice Tan')

    // 3. Mark single read + mark all read + pagination
    const firstPage = await request(app)
      .get('/api/notifications?limit=2')
      .set(devAuthHeaders(ALICE))
      .expect(200)
    expect(firstPage.body.items).toHaveLength(2)
    expect(firstPage.body.nextCursor).toBeTruthy()

    const singleRead = await request(app)
      .post(`/api/notifications/${firstPage.body.items[0].id}/read`)
      .set(devAuthHeaders(ALICE))
      .expect(200)
    expect(singleRead.body.unreadCount).toBe(aliceInbox.body.unreadCount - 1)

    const markAll = await request(app)
      .post('/api/notifications/read-all')
      .set(devAuthHeaders(ALICE))
      .expect(200)
    expect(markAll.body.unreadCount).toBe(0)

    // 4. Push device upsert, ownership reassignment across accounts, and deletion
    const sharedToken = `${MARKER}-fcm-token-1234567890abcdef`
    await request(app)
      .post('/api/notifications/devices')
      .set(devAuthHeaders(ALICE))
      .send({ token: sharedToken, platform: 'web-ios' })
      .expect(201)

    // Same browser signs into Bob -> token transfers cleanly without duplicate constraint error
    const bobDeviceRes = await request(app)
      .post('/api/notifications/devices')
      .set(devAuthHeaders(BOB))
      .send({ token: sharedToken, platform: 'web-android' })
      .expect(201)
    expect(bobDeviceRes.body.registeredDeviceCount).toBe(1)

    const alicePrefs = await request(app)
      .get('/api/notifications/preferences')
      .set(devAuthHeaders(ALICE))
      .expect(200)
    expect(alicePrefs.body.registeredDeviceCount).toBe(0)

    await request(app)
      .delete('/api/notifications/devices')
      .set(devAuthHeaders(BOB))
      .send({ token: sharedToken })
      .expect(200)

    // 5. Preferences opt-out (Bob opts out of promotions)
    await request(app)
      .patch('/api/notifications/preferences')
      .set(devAuthHeaders(BOB))
      .send({ notifyPromotions: false })
      .expect(200)

    // Make DORMANT inactive for 5 days
    await prisma.user.update({
      where: { id: dormantId },
      data: { lastActiveAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000) },
    })

    // 6. Admin Broadcasts: non-admin rejected with 403
    await request(app)
      .post('/api/admin/broadcasts')
      .set(devAuthHeaders(ALICE))
      .send({
        category: 'PROMO',
        title: 'Unauthorized Promo',
        body: 'Should fail',
        targetUrl: '/feed',
        audience: 'TEST_SELF',
      })
      .expect(403)

    // Admin TEST_SELF broadcast
    const testBroadcast = await request(app)
      .post('/api/admin/broadcasts')
      .set(adminHeaders())
      .send({
        category: 'GIFT',
        title: 'Free Sample Pack for Pet Parents!',
        body: 'Claim your complimentary pet treat box this weekend.',
        targetUrl: '/feed',
        audience: 'TEST_SELF',
      })
      .expect(201)
    expect(testBroadcast.body.campaign.recipientCount).toBe(1)

    // Admin INACTIVE_3D broadcast reaches DORMANT but not active ALICE or opted-out BOB
    const previewInactive = await request(app)
      .get('/api/admin/broadcasts/audience-preview?audience=INACTIVE_3D')
      .set(adminHeaders())
      .expect(200)
    expect(previewInactive.body.userCount).toBeGreaterThanOrEqual(1)

    await request(app)
      .post('/api/admin/broadcasts')
      .set(adminHeaders())
      .send({
        category: 'DEAL',
        title: 'We miss you! 20% off pet grooming',
        body: 'Come back to PetDesk Malaysia for this weekend deal.',
        targetUrl: '/feed',
        audience: 'INACTIVE_3D',
      })
      .expect(201)

    const dormantInbox = await request(app)
      .get('/api/notifications')
      .set(devAuthHeaders(DORMANT))
      .expect(200)
    expect(dormantInbox.body.items.some((n: { type: string }) => n.type === 'DEAL')).toBe(true)

    const bobAfterPromo = await request(app)
      .get('/api/notifications')
      .set(devAuthHeaders(BOB))
      .expect(200)
    expect(bobAfterPromo.body.items.some((n: { type: string }) => n.type === 'DEAL')).toBe(false)

    // Broadcast history lists both sent campaigns
    const history = await request(app)
      .get('/api/admin/broadcasts')
      .set(adminHeaders())
      .expect(200)
    expect(history.body.items.length).toBeGreaterThanOrEqual(2)

    // 7. Due Care Reminder dispatch + idempotency
    const dueReminder = await prisma.reminder.create({
      data: {
        userId: aliceId,
        category: 'medication',
        title: 'Heartworm Chew',
        note: 'Give with dinner',
        dueAt: new Date(Date.now() - 60_000),
      },
      select: { id: true },
    })

    const firstDispatch = await request(app)
      .post('/api/admin/reminders/dispatch')
      .set(adminHeaders())
      .expect(200)
    expect(firstDispatch.body.notifiedCount).toBeGreaterThanOrEqual(1)

    const secondDispatch = await request(app)
      .post('/api/admin/reminders/dispatch')
      .set(adminHeaders())
      .expect(200)
    expect(secondDispatch.body.claimedCount).toBe(0)

    const updatedReminder = await prisma.reminder.findUnique({
      where: { id: dueReminder.id },
      select: { notifiedAt: true },
    })
    expect(updatedReminder?.notifiedAt).not.toBeNull()

    const aliceAfterReminder = await request(app)
      .get('/api/notifications')
      .set(devAuthHeaders(ALICE))
      .expect(200)
    expect(
      aliceAfterReminder.body.items.some(
        (n: { type: string; title: string }) =>
          n.type === 'REMINDER_DUE' && n.title.includes('Heartworm Chew'),
      ),
    ).toBe(true)

    // 8. Localized manual broadcast (EN / ZH / MS) with ?action=quick-log deep link & localeBreakdown preview
    await prisma.user.update({ where: { id: aliceId }, data: { locale: 'zh' } })
    await prisma.user.update({ where: { id: dormantId }, data: { locale: 'ms' } })

    const previewAll = await request(app)
      .get('/api/admin/broadcasts/audience-preview?audience=ALL_OPTED_IN')
      .set(adminHeaders())
      .expect(200)
    expect(previewAll.body.localeBreakdown).toBeDefined()
    expect(previewAll.body.localeBreakdown.zh).toBeGreaterThanOrEqual(1)
    expect(previewAll.body.localeBreakdown.ms).toBeGreaterThanOrEqual(1)

    await request(app)
      .post('/api/admin/broadcasts')
      .set(adminHeaders())
      .send({
        category: 'NEWS',
        title: 'Log a quick care entry (+5 pts)',
        body: 'Tap to open Quick Logs for your furbaby today.',
        translations: {
          zh: {
            title: '5秒打卡毛孩日常（+5 积分）',
            body: '点击立即记录今天的一餐或散步，累积奖励积分。',
          },
          ms: {
            title: 'Catat penjagaan si bulus (+5 mata)',
            body: 'Ketik untuk rekod rutin hari ini dan kumpul mata ganjaran.',
          },
        },
        targetUrl: '/calendar?action=quick-log',
        audience: 'ALL_OPTED_IN',
      })
      .expect(201)

    const aliceLocalizedInbox = await request(app)
      .get('/api/notifications?limit=5')
      .set(devAuthHeaders(ALICE))
      .expect(200)
    const aliceQuickLogNotif = aliceLocalizedInbox.body.items.find(
      (n: { targetUrl: string }) => n.targetUrl === '/calendar?action=quick-log',
    )
    expect(aliceQuickLogNotif).toBeDefined()
    expect(aliceQuickLogNotif.title).toBe('5秒打卡毛孩日常（+5 积分）')

    const dormantLocalizedInbox = await request(app)
      .get('/api/notifications?limit=5')
      .set(devAuthHeaders(DORMANT))
      .expect(200)
    const dormantQuickLogNotif = dormantLocalizedInbox.body.items.find(
      (n: { targetUrl: string }) => n.targetUrl === '/calendar?action=quick-log',
    )
    expect(dormantQuickLogNotif).toBeDefined()
    expect(dormantQuickLogNotif.title).toBe('Catat penjagaan si bulus (+5 mata)')

    // TEST_SELF with testLocale override previews Chinese directly on admin account
    await request(app)
      .post('/api/admin/broadcasts')
      .set(adminHeaders())
      .send({
        category: 'NEWS',
        title: 'Set a reminder (+5 pts)',
        body: 'Never miss meds or grooming.',
        translations: {
          zh: {
            title: '设一个毛孩提醒（+5 积分）',
            body: '驱虫、美容、打疫苗不再忘记。',
          },
        },
        testLocale: 'zh',
        targetUrl: '/calendar?action=reminder',
        audience: 'TEST_SELF',
      })
      .expect(201)

    const adminInbox = await request(app)
      .get('/api/notifications?limit=5')
      .set(adminHeaders())
      .expect(200)
    const adminReminderTest = adminInbox.body.items.find(
      (n: { targetUrl: string }) => n.targetUrl === '/calendar?action=reminder',
    )
    expect(adminReminderTest).toBeDefined()
    expect(adminReminderTest.title).toBe('设一个毛孩提醒（+5 积分）')

    // 9. TEST_GROUP (Beta / Specific Emails) targets listed non-admin emails only, flags unmatched emails, and delivers in each user's saved locale
    const missingEmail = `${MARKER}-missing@petdesk.example.invalid`
    const betaPreview = await request(app)
      .get(
        `/api/admin/broadcasts/audience-preview?audience=TEST_GROUP&testEmails=${encodeURIComponent(`${BOB.email.toUpperCase()},${DORMANT.email},${missingEmail}`)}`,
      )
      .set(adminHeaders())
      .expect(200)
    expect(betaPreview.body.userCount).toBe(2)
    expect(betaPreview.body.unmatchedEmails).toEqual([missingEmail])
    expect(betaPreview.body.localeBreakdown.ms).toBe(1)

    // Sending to TEST_GROUP with only unmatched emails fails cleanly with 400
    await request(app)
      .post('/api/admin/broadcasts')
      .set(adminHeaders())
      .send({
        category: 'NEWS',
        title: 'Beta empty check',
        body: 'Should not create an empty campaign.',
        targetUrl: '/calendar?action=quick-log',
        audience: 'TEST_GROUP',
        testEmails: [missingEmail],
      })
      .expect(400)

    // Sending to Bob (opted out of promotions, en) and Dormant (ms) delivers ONLY to them in their own locales
    const betaSend = await request(app)
      .post('/api/admin/broadcasts')
      .set(adminHeaders())
      .send({
        category: 'NEWS',
        title: 'Beta Exclusive Care Log Check',
        body: 'Testing quick log sheet on beta phones.',
        translations: {
          ms: {
            title: 'Ujian Beta Catatan Penjagaan',
            body: 'Menguji helaian catatan pantas pada telefon beta.',
          },
        },
        targetUrl: '/calendar?action=quick-log',
        audience: 'TEST_GROUP',
        testEmails: [BOB.email.toUpperCase(), DORMANT.email],
      })
      .expect(201)
    expect(betaSend.body.campaign.recipientCount).toBe(2)

    const bobBetaInbox = await request(app)
      .get('/api/notifications?limit=5')
      .set(devAuthHeaders(BOB))
      .expect(200)
    expect(
      bobBetaInbox.body.items.some(
        (n: { title: string; targetUrl: string }) =>
          n.title === 'Beta Exclusive Care Log Check' && n.targetUrl === '/calendar?action=quick-log',
      ),
    ).toBe(true)

    const dormantBetaInbox = await request(app)
      .get('/api/notifications?limit=5')
      .set(devAuthHeaders(DORMANT))
      .expect(200)
    expect(
      dormantBetaInbox.body.items.some(
        (n: { title: string }) => n.title === 'Ujian Beta Catatan Penjagaan',
      ),
    ).toBe(true)

    const aliceBetaCheck = await request(app)
      .get('/api/notifications?limit=5')
      .set(devAuthHeaders(ALICE))
      .expect(200)
    expect(
      aliceBetaCheck.body.items.some(
        (n: { title: string }) => n.title === 'Beta Exclusive Care Log Check',
      ),
    ).toBe(false)
  })
})
