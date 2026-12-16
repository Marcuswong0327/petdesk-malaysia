import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '../src/lib/prisma.js'
import { createTestApp, devAuthHeaders } from './app.js'

const MARKER = 'it-feedback-v1'
const ADMIN = {
  uid: `${MARKER}-admin`,
  email: `${MARKER}-admin@petdesk.example.invalid`,
  name: 'Admin Marcus',
}
const MEMBER = {
  uid: `${MARKER}-member`,
  email: `${MARKER}-member@petdesk.example.invalid`,
  name: 'Aiman PetParent',
}
const MEMBER_TWO = {
  uid: `${MARKER}-member-2`,
  email: `${MARKER}-member2@petdesk.example.invalid`,
  name: 'Mei Ling',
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
      firebaseUid: { in: [ADMIN.uid, MEMBER.uid, MEMBER_TWO.uid] },
    },
    select: { id: true },
  })
  const userIds = users.map((u) => u.id)
  if (userIds.length > 0) {
    await prisma.appFeedback.deleteMany({ where: { userId: { in: userIds } } })
  }
  await prisma.user.deleteMany({
    where: {
      firebaseUid: { in: [ADMIN.uid, MEMBER.uid, MEMBER_TWO.uid] },
    },
  })
}

describe('App Feedback User Submission & Admin Inbox (Postgres 16)', () => {
  const app = createTestApp()

  beforeAll(async () => {
    await cleanup()
  })

  afterAll(async () => {
    await cleanup()
    await prisma.$disconnect()
  })

  it('allows a signed-in user to submit feedback with optional screenshot and enforces rate limits', async () => {
    const syncRes = await request(app).post('/api/auth/sync').set(devAuthHeaders(MEMBER)).expect(200)
    const memberId = syncRes.body.user.id as string

    const bugRes = await request(app)
      .post('/api/feedback')
      .set(devAuthHeaders(MEMBER))
      .send({
        category: 'BUG',
        message: 'Dark mode badge hard to read on calendar',
        screenshot: {
          objectKey: `feedback/${memberId}/2026-12-16/shot-1.png`,
          url: `https://cdn.example.invalid/feedback/${memberId}/2026-12-16/shot-1.png`,
        },
        pagePath: '/calendar?tab=month',
        locale: 'en',
        clientEnv: 'mobile-pwa',
      })
      .expect(201)

    expect(bugRes.body.feedback).toMatchObject({
      category: 'BUG',
      message: 'Dark mode badge hard to read on calendar',
      pagePath: '/calendar',
      locale: 'en',
      clientEnv: 'mobile-pwa',
      status: 'UNREAD',
    })
    expect(bugRes.body.feedback.screenshotUrl).toContain('shot-1.png')

    // Submit 4 more to hit the 5-per-10-min limit
    for (let i = 0; i < 4; i += 1) {
      await request(app)
        .post('/api/feedback')
        .set(devAuthHeaders(MEMBER))
        .send({
          category: i % 2 === 0 ? 'IDEA' : 'OTHER',
          message: `Quick feedback item ${i + 2}`,
          pagePath: '/feed',
        })
        .expect(201)
    }

    // 6th rapid submission is rate-limited
    const limited = await request(app)
      .post('/api/feedback')
      .set(devAuthHeaders(MEMBER))
      .send({
        category: 'IDEA',
        message: 'Should be rate limited',
      })
      .expect(429)

    expect(limited.body.code).toBe('RATE_LIMITED')
  })

  it('blocks non-admin access to admin feedback endpoints', async () => {
    await request(app).get('/api/admin/feedback').set(devAuthHeaders(MEMBER)).expect(403)
    await request(app)
      .get('/api/admin/feedback/unread-count')
      .set(devAuthHeaders(MEMBER))
      .expect(403)
  })

  it('supports admin summary counters, filtering, cursor pagination, and Read/Archive transitions', async () => {
    // Add one more from a second member so we have 6 total rows across users
    await request(app)
      .post('/api/feedback')
      .set(devAuthHeaders(MEMBER_TWO))
      .send({
        category: 'IDEA',
        message: 'Add cat weight chart in gallery',
        pagePath: '/gallery',
        locale: 'zh',
        clientEnv: 'mobile-web',
      })
      .expect(201)

    const unreadRes = await request(app)
      .get('/api/admin/feedback/unread-count')
      .set(adminHeaders())
      .expect(200)
    expect(unreadRes.body.unreadCount).toBeGreaterThanOrEqual(6)

    // Cursor pagination stability (limit=2)
    const page1 = await request(app)
      .get('/api/admin/feedback?status=UNREAD&limit=2')
      .set(adminHeaders())
      .expect(200)

    expect(page1.body.items).toHaveLength(2)
    expect(page1.body.nextCursor).toBeTruthy()
    expect(page1.body.summary.bugs).toBeGreaterThanOrEqual(1)
    expect(page1.body.summary.ideas).toBeGreaterThanOrEqual(3)

    const page2 = await request(app)
      .get(`/api/admin/feedback?status=UNREAD&limit=2&cursor=${encodeURIComponent(page1.body.nextCursor)}`)
      .set(adminHeaders())
      .expect(200)

    expect(page2.body.items).toHaveLength(2)
    const page1Ids = new Set(page1.body.items.map((item: { id: string }) => item.id))
    for (const item of page2.body.items as Array<{ id: string }>) {
      expect(page1Ids.has(item.id)).toBe(false)
    }

    // Category filter
    const bugsOnly = await request(app)
      .get('/api/admin/feedback?status=ALL&category=BUG')
      .set(adminHeaders())
      .expect(200)
    expect(bugsOnly.body.items.length).toBeGreaterThanOrEqual(1)
    expect(
      bugsOnly.body.items.every((item: { category: string }) => item.category === 'BUG'),
    ).toBe(true)

    const targetId = page1.body.items[0].id as string
    const beforeUnread = page1.body.summary.unread as number

    // Mark READ
    const readRes = await request(app)
      .patch(`/api/admin/feedback/${targetId}`)
      .set(adminHeaders())
      .send({ status: 'READ' })
      .expect(200)

    expect(readRes.body.feedback.status).toBe('READ')
    expect(readRes.body.feedback.readAt).toBeTruthy()
    expect(readRes.body.feedback.archivedAt).toBeNull()
    expect(readRes.body.unreadCount).toBe(beforeUnread - 1)

    // Archive
    const archivedRes = await request(app)
      .patch(`/api/admin/feedback/${targetId}`)
      .set(adminHeaders())
      .send({ status: 'ARCHIVED' })
      .expect(200)

    expect(archivedRes.body.feedback.status).toBe('ARCHIVED')
    expect(archivedRes.body.feedback.archivedAt).toBeTruthy()
    expect(archivedRes.body.feedback.readAt).toBe(readRes.body.feedback.readAt)
    expect(archivedRes.body.unreadCount).toBe(beforeUnread - 1)

    // Mark back to UNREAD
    const unreadAgainRes = await request(app)
      .patch(`/api/admin/feedback/${targetId}`)
      .set(adminHeaders())
      .send({ status: 'UNREAD' })
      .expect(200)

    expect(unreadAgainRes.body.feedback.status).toBe('UNREAD')
    expect(unreadAgainRes.body.feedback.readAt).toBeNull()
    expect(unreadAgainRes.body.feedback.archivedAt).toBeNull()
    expect(unreadAgainRes.body.unreadCount).toBe(beforeUnread)
  })
})
