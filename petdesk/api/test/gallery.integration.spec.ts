import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '../src/lib/prisma.js'
import { createTestApp, devAuthHeaders } from './app.js'

const MARKER = 'it-gallery-v2'
const OWNER = {
  uid: `${MARKER}-owner`,
  email: `${MARKER}-owner@petdesk.example.invalid`,
  name: 'Gallery Owner',
}
const OTHER = {
  uid: `${MARKER}-other`,
  email: `${MARKER}-other@petdesk.example.invalid`,
  name: 'Other User',
}

async function cleanup() {
  await prisma.user.deleteMany({
    where: { firebaseUid: { in: [OWNER.uid, OTHER.uid] } },
  })
}

describe('Phase 2 Monthly Growth Gallery Integration (Postgres 16)', () => {
  const app = createTestApp()

  beforeEach(async () => {
    await cleanup()
  })

  afterAll(async () => {
    await cleanup()
    await prisma.$disconnect()
  })

  it('enforces private ownership, 3-photo/pet/month Free quota, soft-delete slot release, cross-month move, and pet birthdate updates', async () => {
    await request(app).post('/api/auth/sync').set(devAuthHeaders(OWNER)).expect(200)
    await request(app).post('/api/auth/sync').set(devAuthHeaders(OTHER)).expect(200)

    // 1. Create two pets (one with birthdate, one updated via PATCH)
    const pet1Res = await request(app)
      .post('/api/pets')
      .set(devAuthHeaders(OWNER))
      .send({ name: 'Mochi', species: 'Dog', birthdate: '2026-06-15' })
      .expect(201)
    const mochiId: string = pet1Res.body.pet.id
    expect(pet1Res.body.pet.birthdate).toBe('2026-06-15')

    const pet2Res = await request(app)
      .post('/api/pets')
      .set(devAuthHeaders(OWNER))
      .send({ name: 'Oyen', species: 'Cat' })
      .expect(201)
    const oyenId: string = pet2Res.body.pet.id
    expect(pet2Res.body.pet.birthdate).toBeNull()

    const patchedPet = await request(app)
      .patch(`/api/pets/${oyenId}`)
      .set(devAuthHeaders(OWNER))
      .send({ birthdate: '2026-08-01' })
      .expect(200)
    expect(patchedPet.body.pet.birthdate).toBe('2026-08-01')

    // 2. Upload 3 photos for Mochi in Dec 2026 -> allowed on FREE
    const batch = await request(app)
      .post('/api/gallery')
      .set(devAuthHeaders(OWNER))
      .send({
        petId: mochiId,
        takenAt: '2026-12-09',
        caption: 'First beach walk!',
        photos: [
          { objectKey: 'gallery/u/1.jpg', url: 'https://cdn.example.invalid/g1.jpg' },
          { objectKey: 'gallery/u/2.jpg', url: 'https://cdn.example.invalid/g2.jpg' },
          { objectKey: 'gallery/u/3.jpg', url: 'https://cdn.example.invalid/g3.jpg' },
        ],
      })
      .expect(201)
    expect(batch.body.photos).toHaveLength(3)
    expect(batch.body.monthKey).toBe('2026-12')
    expect(batch.body.monthCount).toBe(3)

    // 3. 4th photo in Dec 2026 for Mochi -> blocked (403 UPGRADE_REQUIRED)
    const blocked = await request(app)
      .post('/api/gallery')
      .set(devAuthHeaders(OWNER))
      .send({
        petId: mochiId,
        takenAt: '2026-12-20',
        photos: [{ objectKey: 'gallery/u/4.jpg', url: 'https://cdn.example.invalid/g4.jpg' }],
      })
      .expect(403)
    expect(blocked.body.code).toBe('UPGRADE_REQUIRED')

    // 4. Backfilling a DIFFERENT month (Nov 2026) for Mochi succeeds (independent quota)
    const novUpload = await request(app)
      .post('/api/gallery')
      .set(devAuthHeaders(OWNER))
      .send({
        petId: mochiId,
        takenAt: '2026-11-12',
        caption: 'Puppy coat',
        photos: [{ objectKey: 'gallery/u/nov1.jpg', url: 'https://cdn.example.invalid/nov1.jpg' }],
      })
      .expect(201)
    const novPhotoId: string = novUpload.body.photos[0].id

    // 5. Different pet (Oyen) in Dec 2026 also has its own independent 3-photo quota
    await request(app)
      .post('/api/gallery')
      .set(devAuthHeaders(OWNER))
      .send({
        petId: oyenId,
        takenAt: '2026-12-09',
        photos: [{ objectKey: 'gallery/u/oyen1.jpg', url: 'https://cdn.example.invalid/o1.jpg' }],
      })
      .expect(201)

    // 6. Privacy: OTHER user cannot read, edit, or delete OWNER's gallery
    await request(app)
      .get(`/api/gallery?petId=${mochiId}`)
      .set(devAuthHeaders(OTHER))
      .expect(404)
    await request(app)
      .patch(`/api/gallery/${novPhotoId}`)
      .set(devAuthHeaders(OTHER))
      .send({ caption: 'Hacked' })
      .expect(404)
    await request(app)
      .delete(`/api/gallery/${novPhotoId}`)
      .set(devAuthHeaders(OTHER))
      .expect(404)

    // 7. Moving Nov photo into full Dec 2026 is rejected (403)
    await request(app)
      .patch(`/api/gallery/${novPhotoId}`)
      .set(devAuthHeaders(OWNER))
      .send({ takenAt: '2026-12-15' })
      .expect(403)

    // 8. Soft-deleting 1 Dec photo releases the slot -> moving Nov photo into Dec succeeds
    const decPhotoToDelete: string = batch.body.photos[0].id
    await request(app)
      .delete(`/api/gallery/${decPhotoToDelete}`)
      .set(devAuthHeaders(OWNER))
      .expect(200)

    const moved = await request(app)
      .patch(`/api/gallery/${novPhotoId}`)
      .set(devAuthHeaders(OWNER))
      .send({ takenAt: '2026-12-15', caption: 'Updated milestone' })
      .expect(200)
    expect(moved.body.photo.monthKey).toBe('2026-12')
    expect(moved.body.photo.caption).toBe('Updated milestone')

    // 9. GET /api/gallery returns 3 non-deleted photos and accurate countsByMonth
    const list = await request(app)
      .get(`/api/gallery?petId=${mochiId}`)
      .set(devAuthHeaders(OWNER))
      .expect(200)
    expect(list.body.photos).toHaveLength(3)
    expect(list.body.countsByMonth['2026-12']).toBe(3)
    expect(list.body.countsByMonth['2026-11']).toBeUndefined()
    expect(list.body.quota.freeLimit).toBe(3)
    expect(list.body.pet.isGalleryPublic).toBe(false)
  })

  it('supports toggling pet gallery visibility between private and public for profile discovery and unauthenticated public links', async () => {
    const ownerSync = await request(app)
      .post('/api/auth/sync')
      .set(devAuthHeaders(OWNER))
      .expect(200)
    const ownerId: string = ownerSync.body.user.id
    await request(app).post('/api/auth/sync').set(devAuthHeaders(OTHER)).expect(200)

    const pubPetRes = await request(app)
      .post('/api/pets')
      .set(devAuthHeaders(OWNER))
      .send({ name: 'Boba', species: 'Cat', breed: 'British Shorthair', birthdate: '2025-10-01' })
      .expect(201)
    const bobaId: string = pubPetRes.body.pet.id
    expect(pubPetRes.body.pet.isGalleryPublic).toBe(false)

    const privPetRes = await request(app)
      .post('/api/pets')
      .set(devAuthHeaders(OWNER))
      .send({ name: 'SecretPup', species: 'Dog' })
      .expect(201)
    const secretPupId: string = privPetRes.body.pet.id
    expect(privPetRes.body.pet.isGalleryPublic).toBe(false)

    // Upload 2 photos to Boba and soft-delete 1 so public count & listing exclude deleted photos
    const uploaded = await request(app)
      .post('/api/gallery')
      .set(devAuthHeaders(OWNER))
      .send({
        petId: bobaId,
        takenAt: '2026-12-10',
        caption: 'Boba loaf mode',
        photos: [
          { objectKey: 'gallery/u/boba1.jpg', url: 'https://cdn.example.invalid/boba1.jpg' },
          { objectKey: 'gallery/u/boba2.jpg', url: 'https://cdn.example.invalid/boba2.jpg' },
        ],
      })
      .expect(201)
    const deletedPhotoId: string = uploaded.body.photos[1].id
    await request(app)
      .delete(`/api/gallery/${deletedPhotoId}`)
      .set(devAuthHeaders(OWNER))
      .expect(200)

    // While private: public endpoint returns 404 (no auth) and user profile lists 0 publicGalleryPets
    await request(app).get(`/api/gallery/public/${bobaId}`).expect(404)
    const profileBefore = await request(app)
      .get(`/api/users/${ownerId}`)
      .set(devAuthHeaders(OTHER))
      .expect(200)
    expect(profileBefore.body.user.publicGalleryPets).toEqual([])

    // Non-owner cannot toggle visibility
    await request(app)
      .patch(`/api/pets/${bobaId}`)
      .set(devAuthHeaders(OTHER))
      .send({ isGalleryPublic: true })
      .expect(404)

    // Owner enables public gallery for Boba only
    const makePublic = await request(app)
      .patch(`/api/pets/${bobaId}`)
      .set(devAuthHeaders(OWNER))
      .send({ isGalleryPublic: true })
      .expect(200)
    expect(makePublic.body.pet.isGalleryPublic).toBe(true)

    // Unauthenticated public gallery endpoint succeeds and strips internal fields
    const publicRes = await request(app).get(`/api/gallery/public/${bobaId}`).expect(200)
    expect(publicRes.body.pet).toMatchObject({
      id: bobaId,
      name: 'Boba',
      species: 'Cat',
      breed: 'British Shorthair',
      birthdate: '2025-10-01',
    })
    expect(publicRes.body.owner).toMatchObject({
      id: ownerId,
      displayName: OWNER.name,
    })
    expect(publicRes.body.totalPhotos).toBe(1)
    expect(publicRes.body.photos).toHaveLength(1)
    expect(publicRes.body.photos[0].caption).toBe('Boba loaf mode')
    expect(publicRes.body.photos[0].objectKey).toBeUndefined()

    // Private pet stays hidden
    await request(app).get(`/api/gallery/public/${secretPupId}`).expect(404)

    // Other user's profile view now surfaces only Boba in publicGalleryPets with accurate photoCount
    const profilePublic = await request(app)
      .get(`/api/users/${ownerId}`)
      .set(devAuthHeaders(OTHER))
      .expect(200)
    expect(profilePublic.body.user.publicGalleryPets).toEqual([
      expect.objectContaining({
        id: bobaId,
        name: 'Boba',
        photoCount: 1,
      }),
    ])

    // Owner switches Boba back to private -> immediately revoked everywhere
    const makePrivate = await request(app)
      .patch(`/api/pets/${bobaId}`)
      .set(devAuthHeaders(OWNER))
      .send({ isGalleryPublic: false })
      .expect(200)
    expect(makePrivate.body.pet.isGalleryPublic).toBe(false)

    await request(app).get(`/api/gallery/public/${bobaId}`).expect(404)
    const profileAfter = await request(app)
      .get(`/api/users/${ownerId}`)
      .set(devAuthHeaders(OTHER))
      .expect(200)
    expect(profileAfter.body.user.publicGalleryPets).toEqual([])
  })
})
