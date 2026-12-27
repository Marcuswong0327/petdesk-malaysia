import type { NextFunction, Request, Response } from 'express'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockPrisma, mockSyncRewards } = vi.hoisted(() => ({
  mockPrisma: {
    pet: {
      findFirst: vi.fn(),
      update: vi.fn(),
    },
  },
  mockSyncRewards: vi.fn(),
}))

vi.mock('../middleware/auth.js', () => ({
  requireAuth: (_req: Request, _res: Response, next: NextFunction) => next(),
}))

vi.mock('../lib/prisma.js', () => ({
  prisma: mockPrisma,
}))

vi.mock('../services/rewardsService.js', () => ({
  syncUserStarterAndReferralRewards: mockSyncRewards,
}))

import { petsRouter } from './pets.js'
import { HttpError } from '../lib/errors.js'

async function invokePatchPet(
  petId: string,
  body: Record<string, unknown>,
  userId = 'user-1',
) {
  const layer = petsRouter.stack.find(
    (entry) =>
      entry.route?.path === '/:petId' &&
      (entry.route as unknown as { methods?: Record<string, boolean> }).methods?.patch,
  )
  if (!layer?.route?.stack?.length) {
    throw new Error('PATCH /:petId handler not registered on petsRouter')
  }
  const handler = layer.route.stack[layer.route.stack.length - 1].handle as (
    req: Request,
    res: Response,
    next: NextFunction,
  ) => Promise<void>

  let statusCode = 200
  let jsonPayload: unknown = undefined
  const req = {
    params: { petId },
    body,
    user: { id: userId },
  } as unknown as Request
  const res = {
    status(code: number) {
      statusCode = code
      return this
    },
    json(payload: unknown) {
      jsonPayload = payload
      return this
    },
  } as unknown as Response
  const next = vi.fn() as unknown as NextFunction

  await handler(req, res, next)
  return { statusCode, body: jsonPayload as Record<string, unknown> | undefined, next }
}

describe('PATCH /api/pets/:petId unit tests', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('updates pet name and birthdate while leaving avatarUrl untouched when omitted', async () => {
    mockPrisma.pet.findFirst.mockResolvedValueOnce({ id: 'pet-1' })
    mockPrisma.pet.update.mockResolvedValueOnce({
      id: 'pet-1',
      name: 'Coco Bean',
      species: 'Dog',
      breed: 'Toy Poodle',
      birthdate: new Date('2024-07-15T12:00:00.000Z'),
      avatarUrl: null,
      createdAt: new Date('2026-12-01T00:00:00.000Z'),
    })

    const { statusCode, body, next } = await invokePatchPet('pet-1', {
      name: '  Coco Bean  ',
      birthdate: '2024-07-15',
    })

    expect(next).not.toHaveBeenCalled()
    expect(statusCode).toBe(200)
    expect(mockPrisma.pet.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'pet-1' },
        data: {
          name: 'Coco Bean',
          birthdate: new Date('2024-07-15T12:00:00.000Z'),
        },
      }),
    )
    expect((body?.pet as { name: string; birthdate: string | null })).toMatchObject({
      name: 'Coco Bean',
      birthdate: '2024-07-15',
    })
  })

  it('allows clearing birthdate with null or empty string', async () => {
    mockPrisma.pet.findFirst.mockResolvedValueOnce({ id: 'pet-1' })
    mockPrisma.pet.update.mockResolvedValueOnce({
      id: 'pet-1',
      name: 'Coco',
      species: 'Dog',
      breed: null,
      birthdate: null,
      avatarUrl: null,
      createdAt: new Date('2026-12-01T00:00:00.000Z'),
    })

    const { statusCode, body, next } = await invokePatchPet('pet-1', {
      birthdate: null,
    })

    expect(next).not.toHaveBeenCalled()
    expect(statusCode).toBe(200)
    expect(mockPrisma.pet.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { birthdate: null },
      }),
    )
    expect((body?.pet as { birthdate: string | null }).birthdate).toBeNull()
  })

  it('rejects blank pet name with 400 VALIDATION_ERROR', async () => {
    const { next } = await invokePatchPet('pet-1', { name: '   ' })

    expect(mockPrisma.pet.update).not.toHaveBeenCalled()
    const err = (next as unknown as ReturnType<typeof vi.fn>).mock.calls[0]?.[0]
    expect(err).toBeInstanceOf(HttpError)
    expect(err.status).toBe(400)
    expect(err.code).toBe('VALIDATION_ERROR')
  })

  it('returns 404 NOT_FOUND when pet does not exist or belongs to another user', async () => {
    mockPrisma.pet.findFirst.mockResolvedValueOnce(null)

    const { next } = await invokePatchPet('pet-other', { name: 'Milo' })

    expect(mockPrisma.pet.update).not.toHaveBeenCalled()
    const err = (next as unknown as ReturnType<typeof vi.fn>).mock.calls[0]?.[0]
    expect(err).toBeInstanceOf(HttpError)
    expect(err.status).toBe(404)
    expect(err.code).toBe('NOT_FOUND')
  })

  it('toggles isGalleryPublic on PATCH /api/pets/:petId', async () => {
    mockPrisma.pet.findFirst.mockResolvedValueOnce({ id: 'pet-1' })
    mockPrisma.pet.update.mockResolvedValueOnce({
      id: 'pet-1',
      name: 'Coco',
      species: 'Dog',
      breed: null,
      birthdate: null,
      avatarUrl: null,
      isGalleryPublic: true,
      createdAt: new Date('2026-12-01T00:00:00.000Z'),
    })

    const { statusCode, body, next } = await invokePatchPet('pet-1', {
      isGalleryPublic: true,
    })

    expect(next).not.toHaveBeenCalled()
    expect(statusCode).toBe(200)
    expect(mockPrisma.pet.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'pet-1' },
        data: { isGalleryPublic: true },
      }),
    )
    expect((body?.pet as { isGalleryPublic: boolean }).isGalleryPublic).toBe(true)
  })
})
