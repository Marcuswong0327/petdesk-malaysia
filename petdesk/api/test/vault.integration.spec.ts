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

describe('Pet Expense Tracker Integration (Postgres 16)', () => {
  const app = createTestApp()

  beforeAll(async () => {
    await cleanup()
  })

  afterAll(async () => {
    await cleanup()
    await prisma.$disconnect()
  })

  it('stores RM expenses, enforces FREE vs PRO limits, edits, computes breakdowns, and soft-deletes cleanly', async () => {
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

    // Stranger cannot access pet expenses
    await request(app)
      .get(`/api/vault/pets/${petId}/expenses?month=2026-12&period=month`)
      .set(devAuthHeaders(OTHER))
      .expect(404)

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
