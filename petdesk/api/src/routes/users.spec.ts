import type { NextFunction, Request, Response } from 'express'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockPrisma, mockTx } = vi.hoisted(() => {
  const tx = {
    user: { findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
    follow: { create: vi.fn(), deleteMany: vi.fn(), count: vi.fn() },
  }
  return {
    mockTx: tx,
    mockPrisma: {
      user: { findUnique: vi.fn(), update: vi.fn() },
      postStar: { count: vi.fn() },
      post: { aggregate: vi.fn() },
      follow: { findUnique: vi.fn(), count: vi.fn() },
      pet: { findMany: vi.fn() },
      $transaction: vi.fn(async (cb: (client: typeof tx) => Promise<unknown>) => cb(tx)),
    },
  }
})

vi.mock('../middleware/auth.js', () => ({
  requireAuth: (_req: Request, _res: Response, next: NextFunction) => next(),
  toAuthedUser: (row: Record<string, unknown>, isAdmin: boolean) => ({ ...row, isAdmin }),
  USER_SELECT: { id: true, locale: true, theme: true },
}))

vi.mock('../lib/prisma.js', () => ({
  prisma: mockPrisma,
}))

vi.mock('../lib/backgroundTasks.js', () => ({
  runPostResponseTask: vi.fn(async () => {}),
}))

import { usersRouter } from './users.js'
import { HttpError } from '../lib/errors.js'

async function invokeRoute(
  method: 'get' | 'patch' | 'post' | 'delete',
  path: string,
  options: { body?: Record<string, unknown>; params?: Record<string, string> } = {},
) {
  const layer = usersRouter.stack.find(
    (entry) =>
      entry.route?.path === path &&
      (entry.route as unknown as { methods?: Record<string, boolean> }).methods?.[method],
  )
  if (!layer?.route?.stack?.length) {
    throw new Error(`${method.toUpperCase()} ${path} handler not registered on usersRouter`)
  }
  const handler = layer.route.stack[layer.route.stack.length - 1].handle as (
    req: Request,
    res: Response,
    next: NextFunction,
  ) => Promise<void>

  let jsonPayload: unknown = undefined
  const req = {
    body: options.body ?? {},
    params: options.params ?? {},
    user: { id: 'user-1', displayName: 'Marcus', isAdmin: false },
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

async function invokePatchMe(body: Record<string, unknown>) {
  return invokeRoute('patch', '/me', { body })
}

describe('PATCH /api/users/me preferences validation', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockPrisma.pet.findMany.mockResolvedValue([])
    mockPrisma.postStar.count.mockResolvedValue(2)
    mockPrisma.post.aggregate.mockResolvedValue({ _sum: { likeCount: 5, starCount: 3 } })
    mockPrisma.follow.count.mockImplementation(async ({ where }: { where: Record<string, string> }) => {
      if (where.followingId === 'user-1') return 4
      if (where.followerId === 'user-1') return 6
      if (where.followingId === 'user-2') return 10
      if (where.followerId === 'user-2') return 3
      return 0
    })
  })

  it('persists valid locale and theme preferences and returns authoritative social counts', async () => {
    mockPrisma.user.update.mockResolvedValueOnce({
      id: 'user-1',
      displayName: 'Marcus',
      followersCount: 0,
      followingCount: 0,
      locale: 'ms',
      theme: 'dark',
    })

    const { body, next } = await invokePatchMe({ locale: 'ms', theme: 'dark' })

    expect(next).not.toHaveBeenCalled()
    expect(mockPrisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'user-1' },
        data: { locale: 'ms', theme: 'dark' },
      }),
    )
    expect(
      body?.user as {
        locale: string
        theme: string
        savedCount: number
        followersCount: number
        followingCount: number
        likesAndCollectionsCount: number
      },
    ).toMatchObject({
      locale: 'ms',
      theme: 'dark',
      savedCount: 2,
      followersCount: 4,
      followingCount: 6,
      likesAndCollectionsCount: 8,
    })
  })

  it('returns live followersCount, followingCount, and likesAndCollectionsCount on GET /api/users/me and GET /api/users/:userId even if denormalized columns drifted', async () => {
    mockPrisma.user.findUnique
      .mockResolvedValueOnce({
        id: 'user-1',
        displayName: 'Marcus',
        followersCount: 0,
        followingCount: 0,
      })
      .mockResolvedValueOnce({
        id: 'user-2',
        displayName: 'Sarah',
        avatarUrl: null,
        bio: null,
        postsCount: 2,
        followersCount: 0,
        followingCount: 0,
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
      })
    mockPrisma.follow.findUnique.mockResolvedValueOnce({ followingId: 'user-2' })
    mockPrisma.pet.findMany.mockResolvedValueOnce([
      {
        id: 'pet-pub-1',
        name: 'Mochi',
        species: 'Dog',
        breed: 'Corgi',
        birthdate: new Date('2025-05-01T00:00:00.000Z'),
        avatarUrl: null,
        _count: { galleryPhotos: 3 },
      },
    ])
    mockPrisma.post.aggregate
      .mockResolvedValueOnce({ _sum: { likeCount: 7, starCount: 4 } })
      .mockResolvedValueOnce({ _sum: { likeCount: null, starCount: null } })

    const meRes = await invokeRoute('get', '/me')
    expect(meRes.next).not.toHaveBeenCalled()
    expect(meRes.body?.user).toMatchObject({
      id: 'user-1',
      followersCount: 4,
      followingCount: 6,
      likesAndCollectionsCount: 11,
    })

    const publicRes = await invokeRoute('get', '/:userId', { params: { userId: 'user-2' } })
    expect(publicRes.next).not.toHaveBeenCalled()
    expect(publicRes.body?.user).toMatchObject({
      id: 'user-2',
      isFollowing: true,
      followersCount: 10,
      followingCount: 3,
      likesAndCollectionsCount: 0,
      publicGalleryPets: [
        {
          id: 'pet-pub-1',
          name: 'Mochi',
          species: 'Dog',
          breed: 'Corgi',
          birthdate: '2025-05-01',
          avatarUrl: null,
          photoCount: 3,
        },
      ],
    })
  })

  it('returns authoritative followersCount and followingCount on follow and unfollow', async () => {
    mockTx.user.findUnique.mockResolvedValue({ id: 'user-2' })
    mockTx.follow.create.mockResolvedValueOnce({ followingId: 'user-2' })
    mockTx.user.update.mockResolvedValue({ id: 'user-2' })
    mockTx.follow.count
      .mockResolvedValueOnce(11)
      .mockResolvedValueOnce(7)
      .mockResolvedValueOnce(10)
      .mockResolvedValueOnce(6)
    mockTx.follow.deleteMany.mockResolvedValueOnce({ count: 1 })
    mockTx.user.updateMany.mockResolvedValue({ count: 1 })

    const followRes = await invokeRoute('post', '/:userId/follow', {
      params: { userId: 'user-2' },
    })
    expect(followRes.next).not.toHaveBeenCalled()
    expect(followRes.body).toEqual({
      isFollowing: true,
      followersCount: 11,
      followingCount: 7,
    })

    const unfollowRes = await invokeRoute('delete', '/:userId/follow', {
      params: { userId: 'user-2' },
    })
    expect(unfollowRes.next).not.toHaveBeenCalled()
    expect(unfollowRes.body).toEqual({
      isFollowing: false,
      followersCount: 10,
      followingCount: 6,
    })
  })

  it('rejects unsupported locale codes with 400 VALIDATION_ERROR', async () => {
    const { next } = await invokePatchMe({ locale: 'ja' })

    expect(mockPrisma.user.update).not.toHaveBeenCalled()
    expect(next).toHaveBeenCalledTimes(1)
    const err = (next as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0]
    expect(err).toBeInstanceOf(HttpError)
    expect(err.status).toBe(400)
    expect(err.code).toBe('VALIDATION_ERROR')
  })

  it('rejects unsupported theme values with 400 VALIDATION_ERROR', async () => {
    const { next } = await invokePatchMe({ theme: 'midnight' })

    expect(mockPrisma.user.update).not.toHaveBeenCalled()
    expect(next).toHaveBeenCalledTimes(1)
    const err = (next as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0]
    expect(err).toBeInstanceOf(HttpError)
    expect(err.status).toBe(400)
    expect(err.code).toBe('VALIDATION_ERROR')
  })

  it('persists custom avatarUrl and allows clearing avatarUrl back to null on PATCH /api/users/me', async () => {
    const customUrl = 'https://cdn.petdesk.my/avatars/user-1/2026-12-27/photo.webp'
    mockPrisma.user.update
      .mockResolvedValueOnce({
        id: 'user-1',
        displayName: 'Marcus',
        avatarUrl: customUrl,
        followersCount: 0,
        followingCount: 0,
      })
      .mockResolvedValueOnce({
        id: 'user-1',
        displayName: 'Marcus',
        avatarUrl: null,
        followersCount: 0,
        followingCount: 0,
      })

    const setRes = await invokePatchMe({ avatarUrl: customUrl })
    expect(setRes.next).not.toHaveBeenCalled()
    expect(mockPrisma.user.update).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        where: { id: 'user-1' },
        data: { avatarUrl: customUrl },
      }),
    )
    expect(setRes.body?.user).toMatchObject({ avatarUrl: customUrl })

    const clearRes = await invokePatchMe({ avatarUrl: null })
    expect(clearRes.next).not.toHaveBeenCalled()
    expect(mockPrisma.user.update).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        where: { id: 'user-1' },
        data: { avatarUrl: null },
      }),
    )
    expect(clearRes.body?.user).toMatchObject({ avatarUrl: null })
  })
})
