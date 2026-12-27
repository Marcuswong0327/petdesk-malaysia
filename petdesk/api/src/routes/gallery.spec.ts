import type { NextFunction, Request, Response } from 'express'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: {
    pet: {
      findFirst: vi.fn(),
    },
    galleryPhoto: {
      findMany: vi.fn(),
      count: vi.fn(),
    },
  },
}))

vi.mock('../middleware/auth.js', () => ({
  requireAuth: (_req: Request, _res: Response, next: NextFunction) => next(),
}))

vi.mock('../lib/prisma.js', () => ({
  prisma: mockPrisma,
}))

import { galleryRouter } from './gallery.js'
import { HttpError } from '../lib/errors.js'

async function invokePublicGallery(petId: string, query: Record<string, string> = {}) {
  const layer = galleryRouter.stack.find(
    (entry) =>
      entry.route?.path === '/public/:petId' &&
      (entry.route as unknown as { methods?: Record<string, boolean> }).methods?.get,
  )
  if (!layer?.route?.stack?.length) {
    throw new Error('GET /public/:petId handler not registered on galleryRouter')
  }
  const handler = layer.route.stack[layer.route.stack.length - 1].handle as (
    req: Request,
    res: Response,
    next: NextFunction,
  ) => Promise<void>

  let jsonPayload: unknown = undefined
  const req = {
    params: { petId },
    query,
  } as unknown as Request
  const res = {
    json(payload: unknown) {
      jsonPayload = payload
      return this
    },
  } as unknown as Response
  const next = vi.fn() as unknown as NextFunction

  await handler(req, res, next)
  return { body: jsonPayload as Record<string, unknown> | undefined, next }
}

describe('GET /api/gallery/public/:petId unit tests', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('returns 404 NOT_FOUND when pet does not exist or gallery is private', async () => {
    mockPrisma.pet.findFirst.mockResolvedValueOnce(null)

    const { next } = await invokePublicGallery('pet-private')

    expect(mockPrisma.pet.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'pet-private', isGalleryPublic: true },
      }),
    )
    expect(mockPrisma.galleryPhoto.findMany).not.toHaveBeenCalled()
    const err = (next as unknown as ReturnType<typeof vi.fn>).mock.calls[0]?.[0]
    expect(err).toBeInstanceOf(HttpError)
    expect(err.status).toBe(404)
    expect(err.code).toBe('NOT_FOUND')
  })

  it('returns public pet metadata, owner summary, totalPhotos, and paginated public-safe photos', async () => {
    mockPrisma.pet.findFirst.mockResolvedValueOnce({
      id: 'pet-pub',
      name: 'Mochi',
      species: 'Dog',
      breed: 'Shiba Inu',
      birthdate: new Date('2025-03-10T00:00:00.000Z'),
      avatarUrl: null,
      user: {
        id: 'owner-1',
        displayName: 'Marcus',
        avatarUrl: 'https://cdn.example.invalid/avatar.jpg',
      },
    })
    mockPrisma.galleryPhoto.findMany.mockResolvedValueOnce([
      {
        id: 'photo-2',
        petId: 'pet-pub',
        monthKey: '2026-12',
        takenAt: new Date('2026-12-15T12:00:00.000Z'),
        url: 'https://cdn.example.invalid/p2.jpg',
        caption: 'Beach day',
        createdAt: new Date('2026-12-15T12:05:00.000Z'),
      },
      {
        id: 'photo-1',
        petId: 'pet-pub',
        monthKey: '2026-11',
        takenAt: new Date('2026-11-10T12:00:00.000Z'),
        url: 'https://cdn.example.invalid/p1.jpg',
        caption: null,
        createdAt: new Date('2026-11-10T12:05:00.000Z'),
      },
    ])
    mockPrisma.galleryPhoto.count.mockResolvedValueOnce(2)

    const { body, next } = await invokePublicGallery('pet-pub', { limit: '1' })

    expect(next).not.toHaveBeenCalled()
    expect(body).toMatchObject({
      pet: {
        id: 'pet-pub',
        name: 'Mochi',
        species: 'Dog',
        breed: 'Shiba Inu',
        birthdate: '2025-03-10',
        avatarUrl: null,
      },
      owner: {
        id: 'owner-1',
        displayName: 'Marcus',
        avatarUrl: 'https://cdn.example.invalid/avatar.jpg',
      },
      totalPhotos: 2,
    })
    const photos = body?.photos as Array<Record<string, unknown>>
    expect(photos).toHaveLength(1)
    expect(photos[0]).toEqual({
      id: 'photo-2',
      petId: 'pet-pub',
      monthKey: '2026-12',
      takenAt: '2026-12-15T12:00:00.000Z',
      url: 'https://cdn.example.invalid/p2.jpg',
      caption: 'Beach day',
      createdAt: '2026-12-15T12:05:00.000Z',
    })
    expect(photos[0].objectKey).toBeUndefined()
    expect(typeof body?.nextCursor).toBe('string')
  })
})
