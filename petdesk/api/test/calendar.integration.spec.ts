import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '../src/lib/prisma.js'
import { createTestApp, devAuthHeaders } from './app.js'

const MARKER = 'it-calendar-v2'
const USER = {
  uid: `${MARKER}-owner`,
  email: `${MARKER}-owner@petdesk.example.invalid`,
  name: 'Marcus & Pets',
}

async function cleanup() {
  await prisma.user.deleteMany({ where: { firebaseUid: USER.uid } })
}

describe('Phase 2 Calendar, Pets, Quick Logs & Reminders Integration (Postgres 16)', () => {
  const app = createTestApp()

  beforeAll(async () => {
    await cleanup()
  })

  afterAll(async () => {
    await cleanup()
    await prisma.$disconnect()
  })

  it('creates pets, custom log types, per-pet care logs (enforcing 1 free photo), repeating reminders, and filters calendar by pet', async () => {
    await request(app).post('/api/auth/sync').set(devAuthHeaders(USER)).expect(200)

    // 0. Reject care log & reminder creation before any pet profile exists
    const noPetLogRes = await request(app)
      .post('/api/care-logs')
      .set(devAuthHeaders(USER))
      .send({ categoryKey: 'food', note: 'Before pet profile' })
      .expect(400)
    expect(noPetLogRes.body.code).toBe('PET_REQUIRED')

    const noPetRemRes = await request(app)
      .post('/api/reminders')
      .set(devAuthHeaders(USER))
      .send({
        category: 'vaccine',
        title: 'Annual Booster',
        scheduleType: 'ONE_OFF',
        dueAt: '2026-12-09T09:00:00.000Z',
      })
      .expect(400)
    expect(noPetRemRes.body.code).toBe('PET_REQUIRED')

    // 1. Create two pets
    const pet1 = await request(app)
      .post('/api/pets')
      .set(devAuthHeaders(USER))
      .send({ name: 'Mochi', species: 'Dog', breed: 'Poodle' })
      .expect(201)
    const mochiId: string = pet1.body.pet.id

    const pet2 = await request(app)
      .post('/api/pets')
      .set(devAuthHeaders(USER))
      .send({ name: 'Oyen', species: 'Cat' })
      .expect(201)
    const oyenId: string = pet2.body.pet.id

    // Free plan caps owned pets at 2 (3rd pet returns 403 UPGRADE_REQUIRED)
    const pet3Blocked = await request(app)
      .post('/api/pets')
      .set(devAuthHeaders(USER))
      .send({ name: 'Biscuit', species: 'Dog' })
      .expect(403)
    expect(pet3Blocked.body.code).toBe('UPGRADE_REQUIRED')

    // 2. Create custom log types + verify duplicate 409 guard and 3-category FREE cap
    const customType = await request(app)
      .post('/api/care-logs/types')
      .set(devAuthHeaders(USER))
      .send({ name: 'Ear Drops', iconKey: 'droplet', color: '#F5842B' })
      .expect(201)

    await request(app)
      .post('/api/care-logs/types')
      .set(devAuthHeaders(USER))
      .send({ name: 'Ear Drops' })
      .expect(409)

    await request(app)
      .post('/api/care-logs/types')
      .set(devAuthHeaders(USER))
      .send({ name: 'Tooth Brushing', iconKey: 'sparkles', color: '#52B2AA' })
      .expect(201)

    await request(app)
      .post('/api/care-logs/types')
      .set(devAuthHeaders(USER))
      .send({ name: 'Eye Wipes', iconKey: 'droplet', color: '#3B82F6' })
      .expect(201)

    const type4Blocked = await request(app)
      .post('/api/care-logs/types')
      .set(devAuthHeaders(USER))
      .send({ name: 'Physio', iconKey: 'footprints', color: '#8B5CF6' })
      .expect(403)
    expect(type4Blocked.body.code).toBe('UPGRADE_REQUIRED')

    // 3. Free tier allows 1 image and blocks 2 images
    const nowIso = '2026-12-09T08:00:00.000Z'
    await request(app)
      .post('/api/care-logs')
      .set(devAuthHeaders(USER))
      .send({
        categoryKey: 'walk',
        petId: mochiId,
        loggedAt: nowIso,
        note: 'Evening walk',
        images: [
          { objectKey: 'logs/1.jpg', url: 'https://cdn.example.invalid/1.jpg' },
          { objectKey: 'logs/2.jpg', url: 'https://cdn.example.invalid/2.jpg' },
        ],
      })
      .expect(403)

    await request(app)
      .post('/api/care-logs')
      .set(devAuthHeaders(USER))
      .send({
        categoryKey: 'custom',
        customTypeId: customType.body.type.id,
        petId: mochiId,
        loggedAt: nowIso,
        note: '2 drops left ear',
        images: [{ objectKey: 'logs/1.jpg', url: 'https://cdn.example.invalid/1.jpg' }],
      })
      .expect(201)

    // 4. Create repeating reminder for Oyen and mark done -> rolls forward next occurrence
    const rem = await request(app)
      .post('/api/reminders')
      .set(devAuthHeaders(USER))
      .send({
        category: 'vaccine',
        title: 'Annual Booster',
        petId: oyenId,
        scheduleType: 'REPEATING',
        repeatInterval: 'WEEKLY',
        dueAt: '2026-12-09T09:00:00.000Z',
      })
      .expect(201)
    expect(rem.body.reminder.notificationLabel).toBe('Annual Booster - Oyen')

    const toggled = await request(app)
      .patch(`/api/reminders/${rem.body.reminder.id}/toggle`)
      .set(devAuthHeaders(USER))
      .expect(200)
    expect(toggled.body.reminder.completedAt).toBeTruthy()
    expect(toggled.body.nextReminder.dueAt).toBe('2026-12-16T09:00:00.000Z')

    // 5. Calendar query filtered per pet returns strictly that pet's entries
    const mochiCal = await request(app)
      .get('/api/calendar?from=2026-12-01T00:00:00.000Z&to=2026-12-31T23:59:59.000Z&petId=' + mochiId)
      .set(devAuthHeaders(USER))
      .expect(200)
    expect(mochiCal.body.logs).toHaveLength(1)
    expect(mochiCal.body.reminders).toHaveLength(0)

    const oyenCal = await request(app)
      .get('/api/calendar?from=2026-12-01T00:00:00.000Z&to=2026-12-31T23:59:59.000Z&petId=' + oyenId)
      .set(devAuthHeaders(USER))
      .expect(200)
    expect(oyenCal.body.logs).toHaveLength(0)
    expect(oyenCal.body.reminders).toHaveLength(2)
  })
})
