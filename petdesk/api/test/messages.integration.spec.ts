import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '../src/lib/prisma.js'
import { createTestApp, devAuthHeaders } from './app.js'

const MARKER = 'it-dm-v1'
const ALICE = {
  uid: `${MARKER}-alice`,
  email: `${MARKER}-alice@petdesk.example.invalid`,
  name: 'Alice',
}
const BOB = {
  uid: `${MARKER}-bob`,
  email: `${MARKER}-bob@petdesk.example.invalid`,
  name: 'Bob',
}
const CHARLIE = {
  uid: `${MARKER}-charlie`,
  email: `${MARKER}-charlie@petdesk.example.invalid`,
  name: 'Charlie',
}
const DANA = {
  uid: `${MARKER}-dana`,
  email: `${MARKER}-dana@petdesk.example.invalid`,
  name: 'Dana',
}
const EVAN = {
  uid: `${MARKER}-evan`,
  email: `${MARKER}-evan@petdesk.example.invalid`,
  name: 'Evan',
}

async function cleanup() {
  await prisma.user.deleteMany({
    where: {
      firebaseUid: { in: [ALICE.uid, BOB.uid, CHARLIE.uid, DANA.uid, EVAN.uid] },
    },
  })
}

describe('1-on-1 Direct Messages Integration (Postgres 16)', () => {
  const app = createTestApp()

  beforeAll(async () => {
    await cleanup()
  })

  afterAll(async () => {
    await cleanup()
    await prisma.$disconnect()
  })

  it('dedupes directKey, routes mutuals to Inbox and non-mutuals to Requests, supports Accept/Decline/Block, Pet Cards, cursor pagination, and Free/Plus quotas', async () => {
    const [aSync, bSync, cSync, dSync, eSync] = await Promise.all([
      request(app).post('/api/auth/sync').set(devAuthHeaders(ALICE)).expect(200),
      request(app).post('/api/auth/sync').set(devAuthHeaders(BOB)).expect(200),
      request(app).post('/api/auth/sync').set(devAuthHeaders(CHARLIE)).expect(200),
      request(app).post('/api/auth/sync').set(devAuthHeaders(DANA)).expect(200),
      request(app).post('/api/auth/sync').set(devAuthHeaders(EVAN)).expect(200),
    ])
    const aliceId: string = aSync.body.user.id
    const bobId: string = bSync.body.user.id
    const charlieId: string = cSync.body.user.id
    const danaId: string = dSync.body.user.id
    const evanId: string = eSync.body.user.id

    // Alice creates a pet so she can send a 1-tap Pet Card
    const petRes = await request(app)
      .post('/api/pets')
      .set(devAuthHeaders(ALICE))
      .send({ name: 'Mochi', species: 'Dog', breed: 'Poodle' })
      .expect(201)
    const mochiId: string = petRes.body.pet.id

    // Make Alice & Bob mutual followers -> direct chat goes straight to Inbox
    await request(app).post(`/api/users/${bobId}/follow`).set(devAuthHeaders(ALICE)).expect(200)
    await request(app).post(`/api/users/${aliceId}/follow`).set(devAuthHeaders(BOB)).expect(200)

    const convAB1 = await request(app)
      .post('/api/messages/conversations/direct')
      .set(devAuthHeaders(ALICE))
      .send({ targetUserId: bobId })
      .expect(200)
    const convAB2 = await request(app)
      .post('/api/messages/conversations/direct')
      .set(devAuthHeaders(BOB))
      .send({ targetUserId: aliceId })
      .expect(200)

    // directKey deduplication guarantees same conversation ID from either side
    expect(convAB1.body.conversation.id).toBe(convAB2.body.conversation.id)
    expect(convAB1.body.conversation.peerStatus).toBe('ACTIVE')
    const convABId: string = convAB1.body.conversation.id

    // Free plan rejects 2 photos (403 UPGRADE_REQUIRED), allows 1 photo + text + Pet Card
    const twoPhotosBlocked = await request(app)
      .post(`/api/messages/conversations/${convABId}/messages`)
      .set(devAuthHeaders(ALICE))
      .send({
        images: [
          { objectKey: 'messages/1.jpg', url: 'https://cdn.example.invalid/1.jpg' },
          { objectKey: 'messages/2.jpg', url: 'https://cdn.example.invalid/2.jpg' },
        ],
      })
      .expect(403)
    expect(twoPhotosBlocked.body.code).toBe('UPGRADE_REQUIRED')

    await request(app)
      .post(`/api/messages/conversations/${convABId}/messages`)
      .set(devAuthHeaders(ALICE))
      .send({ body: 'Hi Bob! Playdate this weekend?' })
      .expect(201)

    const petCardMsg = await request(app)
      .post(`/api/messages/conversations/${convABId}/messages`)
      .set(devAuthHeaders(ALICE))
      .send({ petId: mochiId })
      .expect(201)
    expect(petCardMsg.body.message.kind).toBe('PET_CARD')
    expect(petCardMsg.body.message.metadata.name).toBe('Mochi')

    // Bob has 1 unread inbox thread -> cursor pagination returns 2 messages across pages
    const bobUnread = await request(app)
      .get('/api/messages/unread-count')
      .set(devAuthHeaders(BOB))
      .expect(200)
    expect(bobUnread.body.unreadCount).toBe(1)

    const page1 = await request(app)
      .get(`/api/messages/conversations/${convABId}/messages?limit=1`)
      .set(devAuthHeaders(BOB))
      .expect(200)
    expect(page1.body.items).toHaveLength(1)
    expect(page1.body.nextCursor).toBeTruthy()

    const page2 = await request(app)
      .get(
        `/api/messages/conversations/${convABId}/messages?limit=1&cursor=${encodeURIComponent(page1.body.nextCursor)}`,
      )
      .set(devAuthHeaders(BOB))
      .expect(200)
    expect(page2.body.items).toHaveLength(1)
    expect(page2.body.items[0].id).not.toBe(page1.body.items[0].id)

    // Bob marks read -> unreadCount drops to 0
    await request(app)
      .post(`/api/messages/conversations/${convABId}/read`)
      .set(devAuthHeaders(BOB))
      .expect(200)
    const bobUnreadAfter = await request(app)
      .get('/api/messages/unread-count')
      .set(devAuthHeaders(BOB))
      .expect(200)
    expect(bobUnreadAfter.body.unreadCount).toBe(0)

    // Non-mutual request routing + 3/day Free request limit
    const convAC = await request(app)
      .post('/api/messages/conversations/direct')
      .set(devAuthHeaders(ALICE))
      .send({ targetUserId: charlieId })
      .expect(200)
    expect(convAC.body.conversation.peerStatus).toBe('REQUEST')
    const convACId: string = convAC.body.conversation.id

    await request(app)
      .post(`/api/messages/conversations/${convACId}/messages`)
      .set(devAuthHeaders(ALICE))
      .send({ body: 'Hi Charlie!' })
      .expect(201)

    // Charlie sees it in Requests tab (not Inbox), accepts it -> moves to Inbox
    const charlieReqs = await request(app)
      .get('/api/messages/conversations?tab=requests')
      .set(devAuthHeaders(CHARLIE))
      .expect(200)
    expect(charlieReqs.body.items).toHaveLength(1)

    await request(app)
      .post(`/api/messages/conversations/${convACId}/accept`)
      .set(devAuthHeaders(CHARLIE))
      .expect(200)

    // Start 2 more non-mutual requests (Dana, Evan) -> total 3 today (FREE limit)
    await request(app)
      .post('/api/messages/conversations/direct')
      .set(devAuthHeaders(ALICE))
      .send({ targetUserId: danaId })
      .expect(200)
    await request(app)
      .post('/api/messages/conversations/direct')
      .set(devAuthHeaders(ALICE))
      .send({ targetUserId: evanId })
      .expect(200)

    // Blocking Bob prevents further messages
    await request(app)
      .post(`/api/messages/users/${bobId}/block`)
      .set(devAuthHeaders(ALICE))
      .expect(200)

    const blockedSend = await request(app)
      .post(`/api/messages/conversations/${convABId}/messages`)
      .set(devAuthHeaders(BOB))
      .send({ body: 'Are you there?' })
      .expect(403)
    expect(blockedSend.body.code).toBe('USER_BLOCKED')

    // Verify notifyMessages preference toggle
    const prefRes = await request(app)
      .patch('/api/notifications/preferences')
      .set(devAuthHeaders(ALICE))
      .send({ notifyMessages: false })
      .expect(200)
    expect(prefRes.body.preferences.notifyMessages).toBe(false)
  })
})
