import type { NextFunction, Request, Response } from 'express'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: {
    user: { findUnique: vi.fn(), update: vi.fn() },
    postStar: { count: vi.fn() },
    post: { aggregate: vi.fn() },
    follow: { findUnique: vi.fn() },
  },
}))

vi.mock('../middleware/auth.js', () => ({
  requireAuth: (_req: Request, _res: Response, next: NextFunction) => next(),
  USER_SELECT: { id: true, locale: true, theme: true },
}))

vi.mock('../lib/prisma.js', () => ({
  prisma: mockPrisma,
}))

import { usersRouter } from './users.js'
import { HttpError } from '../lib/errors.js'

async function invokeRoute(
  method: 'get' | 'patch',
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
    user: { id: 'user-1', isAdmin: false },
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
    mockPrisma.postStar.count.mockResolvedValue(2)
    mockPrisma.post.aggregate.mockResolvedValue({ _sum: { likeCount: 5, starCount: 3 } })
  })

  it('persists valid locale and theme preferences and returns likesAndCollectionsCount', async () => {
    mockPrisma.user.update.mockResolvedValueOnce({
      id: 'user-1',
      displayName: 'Marcus',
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
        likesAndCollectionsCount: number
      },
    ).toMatchObject({
      locale: 'ms',
      theme: 'dark',
      savedCount: 2,
      likesAndCollectionsCount: 8,
    })
  })

  it('returns summed likesAndCollectionsCount on GET /api/users/me and GET /api/users/:userId', async () => {
    mockPrisma.user.findUnique
      .mockResolvedValueOnce({
        id: 'user-1',
        displayName: 'Marcus',
        followersCount: 4,
        followingCount: 6,
      })
      .mockResolvedValueOnce({
        id: 'user-2',
        displayName: 'Sarah',
        avatarUrl: null,
        bio: null,
        postsCount: 2,
        followersCount: 10,
        followingCount: 3,
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
      })
    mockPrisma.follow.findUnique.mockResolvedValueOnce({ followingId: 'user-2' })
    mockPrisma.post.aggregate
      .mockResolvedValueOnce({ _sum: { likeCount: 7, starCount: 4 } })
      .mockResolvedValueOnce({ _sum: { likeCount: null, starCount: null } })

    const meRes = await invokeRoute('get', '/me')
    expect(meRes.next).not.toHaveBeenCalled()
    expect(meRes.body?.user).toMatchObject({
      id: 'user-1',
      likesAndCollectionsCount: 11,
    })

    const publicRes = await invokeRoute('get', '/:userId', { params: { userId: 'user-2' } })
    expect(publicRes.next).not.toHaveBeenCalled()
    expect(publicRes.body?.user).toMatchObject({
      id: 'user-2',
      isFollowing: true,
      likesAndCollectionsCount: 0,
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
})
