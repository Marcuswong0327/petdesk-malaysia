import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '../src/lib/prisma.js'
import { dispatchDueReminders } from '../src/services/notificationService.js'
import { createTestApp, devAuthHeaders } from './app.js'

const MARKER = 'it-pet-sharing-v1'
const OWNER = {
  uid: `${MARKER}-owner`,
  email: `${MARKER}-owner@petdesk.example.invalid`,
  name: 'Owner Marcus',
}
const COPARENT_1 = {
  uid: `${MARKER}-coparent-1`,
  email: `${MARKER}-coparent-1@petdesk.example.invalid`,
  name: 'Partner Sarah',
}
const COPARENT_2 = {
  uid: `${MARKER}-coparent-2`,
  email: `${MARKER}-coparent-2@petdesk.example.invalid`,
  name: 'Sitter Amir',
}

async function cleanup() {
  await prisma.user.deleteMany({
    where: {
      firebaseUid: { in: [OWNER.uid, COPARENT_1.uid, COPARENT_2.uid] },
    },
  })
}

describe('Pet Co-Parenting & Family Sharing Integration (Postgres 16)', () => {
  const app = createTestApp()

  beforeAll(async () => {
    await cleanup()
  })

  afterAll(async () => {
    await cleanup()
    await prisma.$disconnect()
  })

  it('supports invite creation, acceptance, shared care/calendar/gallery/reminders, FREE vs PRO capacity, revocation, and leaving', async () => {
    const [ownerSync, cp1Sync, cp2Sync] = await Promise.all([
      request(app).post('/api/auth/sync').set(devAuthHeaders(OWNER)).expect(200),
      request(app).post('/api/auth/sync').set(devAuthHeaders(COPARENT_1)).expect(200),
      request(app).post('/api/auth/sync').set(devAuthHeaders(COPARENT_2)).expect(200),
    ])
    const ownerId: string = ownerSync.body.user.id
    const cp1Id: string = cp1Sync.body.user.id
    const cp2Id: string = cp2Sync.body.user.id

    // 1. Owner creates a pet
    const petRes = await request(app)
      .post('/api/pets')
      .set(devAuthHeaders(OWNER))
      .send({ name: 'Mochi', species: 'Dog', breed: 'Poodle' })
      .expect(201)
    const petId: string = petRes.body.pet.id

    // 2. Owner creates an invite link
    const inv1Res = await request(app)
      .post(`/api/pets/${petId}/invites`)
      .set(devAuthHeaders(OWNER))
      .send({ label: 'Partner' })
      .expect(201)
    const code1: string = inv1Res.body.invite.code

    // 3. Co-parent 1 previews and accepts invite
    const previewRes = await request(app)
      .get(`/api/pets/invites/${code1}`)
      .set(devAuthHeaders(COPARENT_1))
      .expect(200)
    expect(previewRes.body.invite.status).toBe('ACTIVE')
    expect(previewRes.body.invite.pet.name).toBe('Mochi')
    expect(previewRes.body.invite.owner.displayName).toBe('Owner Marcus')

    const acceptRes = await request(app)
      .post(`/api/pets/invites/${code1}/accept`)
      .set(devAuthHeaders(COPARENT_1))
      .expect(201)
    expect(acceptRes.body.pet.id).toBe(petId)
    expect(acceptRes.body.pet.accessRole).toBe('CAREGIVER')

    // Reusing the same invite by someone else fails with 410 INVITE_USED
    const reuseRes = await request(app)
      .post(`/api/pets/invites/${code1}/accept`)
      .set(devAuthHeaders(COPARENT_2))
      .expect(410)
    expect(reuseRes.body.code).toBe('INVITE_USED')

    // 4. Co-parent 1 sees shared pet in GET /api/pets, cannot edit pet profile
    const cp1Pets = await request(app)
      .get('/api/pets')
      .set(devAuthHeaders(COPARENT_1))
      .expect(200)
    expect(cp1Pets.body.items).toHaveLength(1)
    expect(cp1Pets.body.items[0]).toMatchObject({
      id: petId,
      accessRole: 'CAREGIVER',
      memberCount: 1,
    })

    await request(app)
      .patch(`/api/pets/${petId}`)
      .set(devAuthHeaders(COPARENT_1))
      .send({ name: 'Hacked' })
      .expect(404)

    // 5. Shared Care Logs, Reminders, Calendar & Gallery
    const logTime = '2026-12-26T08:00:00.000Z'
    const cp1Log = await request(app)
      .post('/api/care-logs')
      .set(devAuthHeaders(COPARENT_1))
      .send({
        categoryKey: 'food',
        petId,
        loggedAt: logTime,
        note: 'Fed breakfast',
      })
      .expect(201)
    expect(cp1Log.body.log.createdBy.displayName).toBe('Partner Sarah')

    // Owner creates a due reminder; Co-parent 1 sees both the log and reminder on Calendar
    const dueTime = new Date(Date.now() - 60_000).toISOString()
    const ownerRem = await request(app)
      .post('/api/reminders')
      .set(devAuthHeaders(OWNER))
      .send({
        category: 'medication',
        title: 'Heartworm Chew',
        petId,
        scheduleType: 'ONE_OFF',
        dueAt: dueTime,
      })
      .expect(201)

    // Dispatch due reminder -> notifies BOTH owner and co-parent 1
    const dispatchRes = await dispatchDueReminders(new Date())
    expect(dispatchRes.claimedCount).toBeGreaterThanOrEqual(1)
    const reminderNotifs = await prisma.notification.findMany({
      where: {
        type: 'REMINDER_DUE',
        userId: { in: [ownerId, cp1Id] },
      },
      select: { userId: true },
    })
    const notifiedUserIds = new Set(reminderNotifs.map((n) => n.userId))
    expect(notifiedUserIds.has(ownerId)).toBe(true)
    expect(notifiedUserIds.has(cp1Id)).toBe(true)

    // Co-parent 1 marks owner's reminder done
    const toggled = await request(app)
      .patch(`/api/reminders/${ownerRem.body.reminder.id}/toggle`)
      .set(devAuthHeaders(COPARENT_1))
      .expect(200)
    expect(toggled.body.reminder.completedAt).toBeTruthy()

    // Owner sees Co-parent 1's care log on calendar
    const ownerCal = await request(app)
      .get('/api/calendar?from=2026-12-20T00:00:00.000Z&to=2026-12-30T23:59:59.000Z&petId=' + petId)
      .set(devAuthHeaders(OWNER))
      .expect(200)
    expect(ownerCal.body.logs).toHaveLength(1)
    expect(ownerCal.body.logs[0].createdBy.displayName).toBe('Partner Sarah')

    // Co-parent 1 uploads a gallery photo and Owner can view it
    await request(app)
      .post('/api/gallery')
      .set(devAuthHeaders(COPARENT_1))
      .send({
        petId,
        takenAt: '2026-12-26',
        caption: 'Morning park walk',
        photos: [{ objectKey: 'gallery/shared-1.jpg', url: 'https://cdn.example.invalid/shared-1.jpg' }],
      })
      .expect(201)

    const ownerGallery = await request(app)
      .get(`/api/gallery?petId=${petId}`)
      .set(devAuthHeaders(OWNER))
      .expect(200)
    expect(ownerGallery.body.photos).toHaveLength(1)

    // 6. FREE plan enforces 1 co-parent limit (403 UPGRADE_REQUIRED)
    const freeBlocked = await request(app)
      .post(`/api/pets/${petId}/invites`)
      .set(devAuthHeaders(OWNER))
      .send({ label: 'Sitter' })
      .expect(403)
    expect(freeBlocked.body.code).toBe('UPGRADE_REQUIRED')

    // Upgrade owner to PRO -> can invite Co-parent 2, and can revoke invites
    await prisma.user.update({
      where: { id: ownerId },
      data: { plan: 'PRO' },
    })

    const revokedInvRes = await request(app)
      .post(`/api/pets/${petId}/invites`)
      .set(devAuthHeaders(OWNER))
      .send({ label: 'Temp' })
      .expect(201)
    await request(app)
      .delete(`/api/pets/${petId}/invites/${revokedInvRes.body.invite.id}`)
      .set(devAuthHeaders(OWNER))
      .expect(200)

    const acceptRevoked = await request(app)
      .post(`/api/pets/invites/${revokedInvRes.body.invite.code}/accept`)
      .set(devAuthHeaders(COPARENT_2))
      .expect(410)
    expect(acceptRevoked.body.code).toBe('INVITE_REVOKED')

    const inv2Res = await request(app)
      .post(`/api/pets/${petId}/invites`)
      .set(devAuthHeaders(OWNER))
      .send({ label: 'Sitter' })
      .expect(201)
    await request(app)
      .post(`/api/pets/invites/${inv2Res.body.invite.code}/accept`)
      .set(devAuthHeaders(COPARENT_2))
      .expect(201)

    // 7. Co-parent 2 leaves self; Owner removes Co-parent 1
    await request(app)
      .delete(`/api/pets/${petId}/members/${cp2Id}`)
      .set(devAuthHeaders(COPARENT_2))
      .expect(200)

    await request(app)
      .delete(`/api/pets/${petId}/members/${cp1Id}`)
      .set(devAuthHeaders(OWNER))
      .expect(200)

    const cp1PetsAfter = await request(app)
      .get('/api/pets')
      .set(devAuthHeaders(COPARENT_1))
      .expect(200)
    expect(cp1PetsAfter.body.items).toHaveLength(0)
  })
})
