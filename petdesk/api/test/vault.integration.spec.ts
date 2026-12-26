import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '../src/lib/prisma.js'
import { createTestApp, devAuthHeaders } from './app.js'

const MARKER = 'it-vault-v1'
const OWNER = {
  uid: `${MARKER}-owner`,
  email: `${MARKER}-owner@petdesk.example.invalid`,
  name: 'Vault Owner',
}
const OTHER = {
  uid: `${MARKER}-other`,
  email: `${MARKER}-other@petdesk.example.invalid`,
  name: 'Stranger',
}

async function cleanup() {
  await prisma.user.deleteMany({
    where: {
      firebaseUid: { in: [OWNER.uid, OTHER.uid] },
    },
  })
}

describe('Health Records & Expense Vault Integration (Postgres 16)', () => {
  const app = createTestApp()

  beforeAll(async () => {
    await cleanup()
  })

  afterAll(async () => {
    await cleanup()
    await prisma.$disconnect()
  })

  it('stores health records & RM expenses, enforces FREE vs PRO limits, computes breakdowns, and soft-deletes cleanly', async () => {
    const [ownerSync] = await Promise.all([
      request(app).post('/api/auth/sync').set(devAuthHeaders(OWNER)).expect(200),
      request(app).post('/api/auth/sync').set(devAuthHeaders(OTHER)).expect(200),
    ])
    const ownerId: string = ownerSync.body.user.id

    const petRes = await request(app)
      .post('/api/pets')
      .set(devAuthHeaders(OWNER))
      .send({ name: 'Mochi', species: 'Dog', breed: 'Poodle' })
      .expect(201)
    const petId: string = petRes.body.pet.id

    // Stranger cannot access vault
    await request(app)
      .get(`/api/vault/pets/${petId}/records`)
      .set(devAuthHeaders(OTHER))
      .expect(404)

    // Create 5 health records (FREE cap = 5)
    let firstRecordId = ''
    for (let i = 1; i <= 5; i++) {
      const res = await request(app)
        .post(`/api/vault/pets/${petId}/records`)
        .set(devAuthHeaders(OWNER))
        .send({
          recordType: i === 1 ? 'MICROCHIP' : 'VACCINE',
          title: `Record ${i}`,
          providerName: 'Dr. Tan Vet Clinic',
          referenceNo: i === 1 ? '900118001234567' : null,
          recordedAt: '2026-12-20',
          expiresAt: '2027-12-20',
        })
        .expect(201)
      if (i === 1) firstRecordId = res.body.record.id
    }

    // 6th record blocked on FREE
    const rec6Blocked = await request(app)
      .post(`/api/vault/pets/${petId}/records`)
      .set(devAuthHeaders(OWNER))
      .send({
        recordType: 'LAB_RESULT',
        title: 'Blood Test',
        recordedAt: '2026-12-21',
      })
      .expect(403)
    expect(rec6Blocked.body.code).toBe('UPGRADE_REQUIRED')

    // Edit 1st record before deleting
    const editedRec = await request(app)
      .patch(`/api/vault/pets/${petId}/records/${firstRecordId}`)
      .set(devAuthHeaders(OWNER))
      .send({ title: 'Microchip Registration Updated', referenceNo: '900118009999999' })
      .expect(200)
    expect(editedRec.body.record.title).toBe('Microchip Registration Updated')
    expect(editedRec.body.record.referenceNo).toBe('900118009999999')

    // Soft-delete 1st record frees up a slot
    await request(app)
      .delete(`/api/vault/pets/${petId}/records/${firstRecordId}`)
      .set(devAuthHeaders(OWNER))
      .expect(200)

    const listRecs = await request(app)
      .get(`/api/vault/pets/${petId}/records`)
      .set(devAuthHeaders(OWNER))
      .expect(200)
    expect(listRecs.body.items).toHaveLength(4)
    expect(listRecs.body.quota.canAddMore).toBe(true)

    // Expenses: add 2 expenses in 2026-12 and check RM breakdown
    const exp1 = await request(app)
      .post(`/api/vault/pets/${petId}/expenses`)
      .set(devAuthHeaders(OWNER))
      .send({
        category: 'VET',
        title: 'Annual Vaccination',
        amountCents: 18500,
        spentAt: '2026-12-10',
        vendorName: 'Dr. Tan Vet Clinic',
      })
      .expect(201)

    await request(app)
      .post(`/api/vault/pets/${petId}/expenses`)
      .set(devAuthHeaders(OWNER))
      .send({
        category: 'FOOD',
        title: 'Royal Canin 4kg',
        amountCents: 12990,
        spentAt: '2026-12-15',
        vendorName: 'Shopee',
      })
      .expect(201)

    const monthExp = await request(app)
      .get(`/api/vault/pets/${petId}/expenses?month=2026-12&period=month`)
      .set(devAuthHeaders(OWNER))
      .expect(200)
    expect(monthExp.body.totalCents).toBe(31490)
    expect(monthExp.body.byCategory[0]).toMatchObject({ category: 'VET', totalCents: 18500 })
    expect(monthExp.body.byCategory[1]).toMatchObject({ category: 'FOOD', totalCents: 12990 })

    // Yearly breakdown blocked on FREE
    const yearBlocked = await request(app)
      .get(`/api/vault/pets/${petId}/expenses?month=2026-12&period=year`)
      .set(devAuthHeaders(OWNER))
      .expect(403)
    expect(yearBlocked.body.code).toBe('UPGRADE_REQUIRED')

    // Upgrade to PRO unlocks yearly breakdown
    await prisma.user.update({
      where: { id: ownerId },
      data: { plan: 'PRO' },
    })

    const yearExp = await request(app)
      .get(`/api/vault/pets/${petId}/expenses?month=2026-12&period=year`)
      .set(devAuthHeaders(OWNER))
      .expect(200)
    expect(yearExp.body.totalCents).toBe(31490)

    // Edit 1st expense amount and verify updated value
    const editedExp = await request(app)
      .patch(`/api/vault/pets/${petId}/expenses/${exp1.body.expense.id}`)
      .set(devAuthHeaders(OWNER))
      .send({ title: 'Annual Vaccination + Deworm', amountCents: 21000 })
      .expect(200)
    expect(editedExp.body.expense.amountCents).toBe(21000)

    // Delete 1 expense and verify total updates
    await request(app)
      .delete(`/api/vault/pets/${petId}/expenses/${exp1.body.expense.id}`)
      .set(devAuthHeaders(OWNER))
      .expect(200)

    const afterDelete = await request(app)
      .get(`/api/vault/pets/${petId}/expenses?month=2026-12&period=month`)
      .set(devAuthHeaders(OWNER))
      .expect(200)
    expect(afterDelete.body.totalCents).toBe(12990)
  })
})
