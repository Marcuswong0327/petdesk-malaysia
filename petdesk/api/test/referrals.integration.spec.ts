import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '../src/lib/prisma.js'
import { createTestApp, devAuthHeaders } from './app.js'

const MARKER = 'it-referrals-v1'
const ADMIN = {
  uid: `${MARKER}-admin`,
  email: `${MARKER}-admin@petdesk.example.invalid`,
  name: 'Founder Marcus',
}
const PROMOTER = {
  uid: `${MARKER}-promoter`,
  email: `${MARKER}-promoter@petdesk.example.invalid`,
  name: 'Sarah Tan',
}
const FRIEND_A = {
  uid: `${MARKER}-friend-a`,
  email: `${MARKER}-frienda@petdesk.example.invalid`,
  name: 'Daniel Lim',
}
const FRIEND_B = {
  uid: `${MARKER}-friend-b`,
  email: `${MARKER}-friendb@petdesk.example.invalid`,
  name: 'Aina Malik',
}
const EXISTING_USER = {
  uid: `${MARKER}-existing-user`,
  email: `${MARKER}-existing@petdesk.example.invalid`,
  name: 'Older Account',
}

function adminHeaders() {
  return {
    ...devAuthHeaders(ADMIN),
    'x-dev-admin': 'true',
  }
}

async function cleanup() {
  await prisma.user.deleteMany({
    where: {
      firebaseUid: {
        in: [ADMIN.uid, PROMOTER.uid, FRIEND_A.uid, FRIEND_B.uid, EXISTING_USER.uid],
      },
    },
  })
}

describe('Referral Codes, PWA Behavioral Tracking & Admin Commission Stats (Postgres 16)', () => {
  const app = createTestApp()

  beforeAll(async () => {
    await cleanup()
  })

  afterAll(async () => {
    await cleanup()
    await prisma.$disconnect()
  })

  it('mints unique sequential codes, enforces referral guards, computes live 5-action qualification, and serves admin stats & CSV', async () => {
    // 1. Sync admin and promoter
    await request(app).post('/api/auth/sync').set(adminHeaders()).expect(200)
    const promoterSync = await request(app)
      .post('/api/auth/sync')
      .set(devAuthHeaders(PROMOTER))
      .expect(200)
    const promoterId: string = promoterSync.body.user.id

    // 2. Promoter generates code (sequential 3+ digits starting >= 100) and re-generation is idempotent
    const gen1 = await request(app)
      .post('/api/referrals/generate')
      .set(devAuthHeaders(PROMOTER))
      .expect(201)
    const promoterCode: string = gen1.body.referralCode
    expect(promoterCode).toMatch(/^SARAH\d{3,}$/)
    const seq1 = Number(promoterCode.replace(/^SARAH/, ''))
    expect(seq1).toBeGreaterThanOrEqual(100)

    const gen2 = await request(app)
      .post('/api/referrals/generate')
      .set(devAuthHeaders(PROMOTER))
      .expect(200)
    expect(gen2.body.referralCode).toBe(promoterCode)
    expect(gen2.body.created).toBe(false)

    // Public lookup returns display name only
    const lookup = await request(app)
      .get(`/api/referrals/lookup/${promoterCode.toLowerCase()}`)
      .expect(200)
    expect(lookup.body).toEqual({ code: promoterCode, referrerName: 'Sarah Tan' })

    // Self-referral rejected
    await request(app)
      .post('/api/referrals/apply')
      .set(devAuthHeaders(PROMOTER))
      .send({ code: promoterCode })
      .expect(400)

    // 3. Friend A arrives via referral link -> auto-applied on /api/auth/sync + standalone PWA stamped
    const friendASync = await request(app)
      .post('/api/auth/sync')
      .set(devAuthHeaders(FRIEND_A))
      .send({
        isStandalone: true,
        clientEnv: 'ios-pwa',
        pushPermission: 'default',
        pendingReferralCode: promoterCode,
      })
      .expect(200)
    expect(friendASync.body.referralApplied).toBe(true)

    // Re-applying a second code is rejected (409 locked)
    await request(app)
      .post('/api/referrals/apply')
      .set(devAuthHeaders(FRIEND_A))
      .send({ code: promoterCode })
      .expect(409)

    // Friend A generates their own code -> sequential next number
    const friendAGen = await request(app)
      .post('/api/referrals/generate')
      .set(devAuthHeaders(FRIEND_A))
      .expect(201)
    const friendACode: string = friendAGen.body.referralCode
    expect(friendACode).toMatch(/^DANIE\d{3,}$/)
    const seq2 = Number(friendACode.replace(/^DANIE/, ''))
    expect(seq2).toBeGreaterThan(seq1)

    // 4. Friend B signs up normally, then manually enters Promoter's code in Profile Settings
    await request(app).post('/api/auth/sync').set(devAuthHeaders(FRIEND_B)).expect(200)
    const friendBMeBefore = await request(app)
      .get('/api/referrals/me')
      .set(devAuthHeaders(FRIEND_B))
      .expect(200)
    expect(friendBMeBefore.body.canApplyReferral).toBe(true)

    const manualApply = await request(app)
      .post('/api/referrals/apply')
      .set(devAuthHeaders(FRIEND_B))
      .send({ code: promoterCode.toLowerCase() })
      .expect(200)
    expect(manualApply.body.referredBy.referralCode).toBe(promoterCode)

    const friendBMeAfter = await request(app)
      .get('/api/referrals/me')
      .set(devAuthHeaders(FRIEND_B))
      .expect(200)
    expect(friendBMeAfter.body.canApplyReferral).toBe(false)

    // 4b. Existing user who already logged in before (referred_by_id is still null):
    // (a) Opening a referral link and signing in again must NOT auto-apply (isNewUser=false)
    const existingFirstSync = await request(app)
      .post('/api/auth/sync')
      .set(devAuthHeaders(EXISTING_USER))
      .expect(200)
    expect(existingFirstSync.body.isNewUser).toBe(true)
    const existingUserId: string = existingFirstSync.body.user.id

    const existingSecondSync = await request(app)
      .post('/api/auth/sync')
      .set(devAuthHeaders(EXISTING_USER))
      .send({ pendingReferralCode: promoterCode })
      .expect(200)
    expect(existingSecondSync.body.isNewUser).toBe(false)
    expect(existingSecondSync.body.referralApplied).toBe(false)
    expect(existingSecondSync.body.user.referredById).toBeNull()

    // (b) Existing unreferred account older than 24 hours can still manually apply a referral code once
    await prisma.user.update({
      where: { id: existingUserId },
      data: { createdAt: new Date(Date.now() - 25 * 60 * 60 * 1000) },
    })

    const existingMe = await request(app)
      .get('/api/referrals/me')
      .set(devAuthHeaders(EXISTING_USER))
      .expect(200)
    expect(existingMe.body.canApplyReferral).toBe(true)

    const manualApplyOlder = await request(app)
      .post('/api/referrals/apply')
      .set(devAuthHeaders(EXISTING_USER))
      .send({ code: friendACode })
      .expect(200)
    expect(manualApplyOlder.body.referredBy.referralCode).toBe(friendACode)

    const existingMeAfter = await request(app)
      .get('/api/referrals/me')
      .set(devAuthHeaders(EXISTING_USER))
      .expect(200)
    expect(existingMeAfter.body.canApplyReferral).toBe(false)

    // 5. Qualification check for Friend A:
    // Currently has Home Screen ONLY -> NOT qualified yet
    await request(app)
      .post('/api/pets')
      .set(devAuthHeaders(FRIEND_A))
      .send({ name: 'Teddy', species: 'Dog', breed: 'Poodle' })
      .expect(201)

    // Any non-deleted post (even text-only) now counts for "Share First Post"!
    const firstPost = await request(app)
      .post('/api/posts')
      .set(devAuthHeaders(FRIEND_A))
      .send({ content: 'Hello everyone!' })
      .expect(201)
    const firstPostId: string = firstPost.body.post.id

    // Still needs Notifications ON and Comment & Like a Community Post
    const myUsersBeforePush = await request(app)
      .get('/api/referrals/me/users')
      .set(devAuthHeaders(PROMOTER))
      .expect(200)
    expect(myUsersBeforePush.body.users).toHaveLength(2)
    const myFriendA = myUsersBeforePush.body.users.find(
      (u: { displayName: string }) => u.displayName === 'Daniel Lim',
    )
    const myFriendB = myUsersBeforePush.body.users.find(
      (u: { displayName: string }) => u.displayName === 'Aina Malik',
    )
    expect(myFriendA).toBeDefined()
    expect(myFriendA.email).toBeUndefined()
    expect(myFriendA.addedToHomeScreen).toBe(true)
    expect(myFriendA.createdPet).toBe(true)
    expect(myFriendA.sharedPost).toBe(true)
    expect(myFriendA.notificationsOn).toBe(false)
    expect(myFriendA.commentedPost).toBe(false)
    expect(myFriendA.likedPost).toBe(false)
    expect(myFriendA.commentedAndLikedPost).toBe(false)
    expect(myFriendA.completedTasksCount).toBe(3)
    expect(myFriendA.isQualified).toBe(false)
    expect(myFriendB).toBeDefined()
    expect(myFriendB.addedToHomeScreen).toBe(false)
    expect(myFriendB.notificationsOn).toBe(false)
    expect(myFriendB.likedPost).toBe(false)
    expect(myFriendB.commentedPost).toBe(false)
    expect(myFriendB.completedTasksCount).toBe(0)
    expect(myFriendB.isQualified).toBe(false)

    // Strict isolation: each user only sees their own referred users, never Promoter's
    const [friendAOwnReferrals, friendBOwnReferrals] = await Promise.all([
      request(app)
        .get('/api/referrals/me/users')
        .set(devAuthHeaders(FRIEND_A))
        .expect(200),
      request(app)
        .get('/api/referrals/me/users')
        .set(devAuthHeaders(FRIEND_B))
        .expect(200),
    ])
    expect(friendAOwnReferrals.body.users).toHaveLength(1)
    expect(friendAOwnReferrals.body.users[0]).toMatchObject({
      id: existingUserId,
      displayName: 'Older Account',
      completedTasksCount: 0,
      isQualified: false,
    })
    expect(friendAOwnReferrals.body.users[0].email).toBeUndefined()
    expect(friendBOwnReferrals.body.users).toEqual([])

    // Register push device AND like a post -> still 4/5 until Friend A also comments!
    await request(app)
      .post('/api/notifications/devices')
      .set(devAuthHeaders(FRIEND_A))
      .send({
        token: `${MARKER}-fcm-token-friend-a-1234567890`,
        platform: 'web-ios',
      })
      .expect(201)

    await request(app)
      .post(`/api/posts/${firstPostId}/like`)
      .set(devAuthHeaders(FRIEND_A))
      .expect(200)

    const beforeCommentStats = await request(app)
      .get(`/api/admin/referrals/${promoterId}/users`)
      .set(adminHeaders())
      .expect(200)
    const friendABeforeComment = beforeCommentStats.body.users.find(
      (u: { displayName: string }) => u.displayName === 'Daniel Lim',
    )
    expect(friendABeforeComment.likedPost).toBe(true)
    expect(friendABeforeComment.commentedPost).toBe(false)
    expect(friendABeforeComment.commentedAndLikedPost).toBe(false)
    expect(friendABeforeComment.completedTasksCount).toBe(4)
    expect(friendABeforeComment.isQualified).toBe(false)

    // Now Friend A comments on a post -> completes all 5 tasks and becomes QUALIFIED!
    await request(app)
      .post(`/api/posts/${firstPostId}/comments`)
      .set(devAuthHeaders(FRIEND_A))
      .send({ content: 'Excited to be here!' })
      .expect(201)

    // Admin overview reflects 2 signups, 1 Home Screen, 1 Notifications, 1 Pet, 1 Post, 1 Comment & Like, 1 Qualified
    const adminOverview = await request(app)
      .get(`/api/admin/referrals?q=${encodeURIComponent(promoterCode)}`)
      .set(adminHeaders())
      .expect(200)
    expect(adminOverview.body.items).toHaveLength(1)
    const row = adminOverview.body.items[0]
    expect(row.referralCode).toBe(promoterCode)
    expect(row.signupsCount).toBe(2)
    expect(row.addedToHomeScreenCount).toBe(1)
    expect(row.notificationsOnCount).toBe(1)
    expect(row.createdPetCount).toBe(1)
    expect(row.sharedPostCount).toBe(1)
    expect(row.commentedPostCount).toBe(1)
    expect(row.likedPostCount).toBe(1)
    expect(row.commentedAndLikedCount).toBe(1)
    expect(row.qualifiedCount).toBe(1)

    // CSV export succeeds for admin & rejects non-admin
    await request(app)
      .get('/api/admin/referrals/export.csv')
      .set(devAuthHeaders(PROMOTER))
      .expect(403)

    const csvRes = await request(app)
      .get(`/api/admin/referrals/export.csv?q=${encodeURIComponent(promoterCode)}`)
      .set(adminHeaders())
      .expect(200)
    expect(csvRes.headers['content-type']).toContain('text/csv')
    expect(csvRes.text).toContain(promoterCode)
    expect(csvRes.text).toContain('Shared First Post')
    expect(csvRes.text).toContain('Comment & Like Post')

    const [mySummaryAfterAll5, myUsersAfterAll5] = await Promise.all([
      request(app).get('/api/referrals/me').set(devAuthHeaders(PROMOTER)).expect(200),
      request(app).get('/api/referrals/me/users').set(devAuthHeaders(PROMOTER)).expect(200),
    ])
    expect(mySummaryAfterAll5.body.stats.notificationsOnCount).toBe(1)
    expect(mySummaryAfterAll5.body.stats.createdPetCount).toBe(1)
    expect(mySummaryAfterAll5.body.stats.sharedPostCount).toBe(1)
    expect(mySummaryAfterAll5.body.stats.commentedAndLikedCount).toBe(1)
    expect(mySummaryAfterAll5.body.stats.qualifiedCount).toBe(1)
    const myFriendAAfterAll5 = myUsersAfterAll5.body.users.find(
      (u: { displayName: string }) => u.displayName === 'Daniel Lim',
    )
    expect(myFriendAAfterAll5.notificationsOn).toBe(true)
    expect(myFriendAAfterAll5.commentedPost).toBe(true)
    expect(myFriendAAfterAll5.likedPost).toBe(true)
    expect(myFriendAAfterAll5.commentedAndLikedPost).toBe(true)
    expect(myFriendAAfterAll5.completedTasksCount).toBe(5)
    expect(myFriendAAfterAll5.isQualified).toBe(true)

    // Soft-deleting the post dynamically disqualifies Friend A (prevents post-and-delete gaming)
    await request(app)
      .delete(`/api/posts/${firstPostId}`)
      .set(devAuthHeaders(FRIEND_A))
      .expect(200)

    const afterDeleteStats = await request(app)
      .get(`/api/admin/referrals/${promoterId}/users`)
      .set(adminHeaders())
      .expect(200)
    const friendAAfterDelete = afterDeleteStats.body.users.find(
      (u: { displayName: string }) => u.displayName === 'Daniel Lim',
    )
    expect(friendAAfterDelete.sharedPost).toBe(false)
    expect(friendAAfterDelete.isQualified).toBe(false)
  })
})
