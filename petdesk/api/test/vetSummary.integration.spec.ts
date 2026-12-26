import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '../src/lib/prisma.js'
import { createTestApp, devAuthHeaders } from './app.js'

const MARKER = 'it-vet-summary-v1'
const OWNER = {
  uid: `${MARKER}-owner`,
  email: `${MARKER}-owner@petdesk.example.invalid`,
  name: 'Owner Lim',
}
const OTHER = {
  uid: `${MARKER}-other`,
  email: `${MARKER}-other@petdesk.example.invalid`,
  name: 'Stranger Tan',
}

async function cleanup() {
  await prisma.user.deleteMany({
    where: {
      firebaseUid: { in: [OWNER.uid, OTHER.uid] },
    },
  })
}

describe('Vet-Ready Health Summary & Public Link Integration (Postgres 16)', () => {
  const app = createTestApp()

  beforeAll(async () => {
    await cleanup()
  })

  afterAll(async () => {
    await cleanup()
    await prisma.$disconnect()
  })

  it('generates vet summary, enforces FREE vs PRO range & link limits, serves public link without auth, increments views, and revokes cleanly', async () => {
    const [ownerSync] = await Promise.all([
      request(app).post('/api/auth/sync').set(devAuthHeaders(OWNER)).expect(200),
      request(app).post('/api/auth/sync').set(devAuthHeaders(OTHER)).expect(200),
    ])
    const ownerId: string = ownerSync.body.user.id

    const petRes = await request(app)
      .post('/api/pets')
      .set(devAuthHeaders(OWNER))
      .send({ name: 'Biscuit', species: 'Dog', breed: 'Corgi', birthdate: '2024-05-10' })
      .expect(201)
    const petId: string = petRes.body.pet.id

    // Add a symptom log + a normal care log + an upcoming vaccine reminder
    const recentIso = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString()
    await request(app)
      .post('/api/care-logs')
      .set(devAuthHeaders(OWNER))
      .send({
        categoryKey: 'vomit',
        petId,
        loggedAt: recentIso,
        note: 'Yellow bile once before breakfast',
        images: [{ objectKey: 'logs/v1.jpg', url: 'https://cdn.example.invalid/v1.jpg' }],
      })
      .expect(201)

    await request(app)
      .post('/api/care-logs')
      .set(devAuthHeaders(OWNER))
      .send({
        categoryKey: 'food',
        petId,
        loggedAt: recentIso,
        note: 'Ate boiled chicken well',
      })
      .expect(201)

    const futureIso = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()
    await request(app)
      .post('/api/reminders')
      .set(devAuthHeaders(OWNER))
      .send({
        category: 'vaccine',
        title: 'Annual DHPPi Booster',
        petId,
        scheduleType: 'ONE_OFF',
        dueAt: futureIso,
      })
      .expect(201)

    // Stranger cannot access pet summary
    await request(app)
      .get(`/api/vet-summary/pets/${petId}`)
      .set(devAuthHeaders(OTHER))
      .expect(404)

    // Owner gets 14d summary cleanly, but 30d+ is gated on FREE
    const sumRes = await request(app)
      .get(`/api/vet-summary/pets/${petId}?rangeDays=14`)
      .set(devAuthHeaders(OWNER))
      .expect(200)
    expect(sumRes.body.summary.stats).toMatchObject({
      totalLogs: 2,
      symptomCount: 1,
      upcomingRemindersCount: 1,
    })
    expect(sumRes.body.summary.categoryBreakdown[0]).toMatchObject({
      categoryKey: 'vomit',
      isSymptom: true,
    })

    const gatedRangeRes = await request(app)
      .get(`/api/vet-summary/pets/${petId}?rangeDays=30`)
      .set(devAuthHeaders(OWNER))
      .expect(403)
    expect(gatedRangeRes.body.code).toBe('UPGRADE_REQUIRED')

    // Create 1st public link (FREE allows 1, 14d max)
    const link1Res = await request(app)
      .post(`/api/vet-summary/pets/${petId}/links`)
      .set(devAuthHeaders(OWNER))
      .send({ label: 'Dr. Tan Vet Clinic', rangeDays: 14, includePhotos: true })
      .expect(201)
    const link1Id: string = link1Res.body.link.id
    const link1Token: string = link1Res.body.link.token

    // 2nd active link blocked on FREE
    const link2Blocked = await request(app)
      .post(`/api/vet-summary/pets/${petId}/links`)
      .set(devAuthHeaders(OWNER))
      .send({ label: 'Boarding Hotel', rangeDays: 14 })
      .expect(403)
    expect(link2Blocked.body.code).toBe('UPGRADE_REQUIRED')

    // Public link works WITHOUT any auth headers and increments viewCount
    const publicRes = await request(app)
      .get(`/api/vet-summary/public/${link1Token}`)
      .expect(200)
    expect(publicRes.body.shareMeta.label).toBe('Dr. Tan Vet Clinic')
    expect(publicRes.body.summary.pet.name).toBe('Biscuit')
    expect(publicRes.body.summary.pet.ownerName).toBe('Owner Lim')
    expect(publicRes.body.summary.careLogs).toHaveLength(2)

    const afterView = await prisma.vetShareLink.findUnique({
      where: { id: link1Id },
      select: { viewCount: true, lastViewedAt: true },
    })
    expect(afterView?.viewCount).toBe(1)
    expect(afterView?.lastViewedAt).toBeTruthy()

    // Revoking link causes public endpoint to return 410 LINK_REVOKED
    await request(app)
      .delete(`/api/vet-summary/pets/${petId}/links/${link1Id}`)
      .set(devAuthHeaders(OWNER))
      .expect(200)

    const revokedPublic = await request(app)
      .get(`/api/vet-summary/public/${link1Token}`)
      .expect(410)
    expect(revokedPublic.body.code).toBe('LINK_REVOKED')

    // Upgrading to PRO unlocks 365d summary and multiple active links
    await prisma.user.update({
      where: { id: ownerId },
      data: { plan: 'PRO' },
    })

    await request(app)
      .get(`/api/vet-summary/pets/${petId}?rangeDays=365`)
      .set(devAuthHeaders(OWNER))
      .expect(200)

    await request(app)
      .post(`/api/vet-summary/pets/${petId}/links`)
      .set(devAuthHeaders(OWNER))
      .send({ label: 'Clinic A', rangeDays: 365 })
      .expect(201)
    await request(app)
      .post(`/api/vet-summary/pets/${petId}/links`)
      .set(devAuthHeaders(OWNER))
      .send({ label: 'Clinic B', rangeDays: 30 })
      .expect(201)
  })
})
