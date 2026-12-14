import type { NextFunction, Request, Response } from 'express'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: {
    user: { update: vi.fn() },
    postStar: { count: vi.fn() },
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

async function invokePatchMe(body: Record<string, unknown>) {
  const layer = usersRouter.stack.find(
    (entry) =>
      entry.route?.path === '/me' &&
      (entry.route as unknown as { methods?: Record<string, boolean> }).methods?.patch,
  )
  if (!layer?.route?.stack?.length) {
    throw new Error('PATCH /me handler not registered on usersRouter')
  }
  const handler = layer.route.stack[layer.route.stack.length - 1].handle as (
    req: Request,
    res: Response,
    next: NextFunction,
  ) => Promise<void>

  let jsonPayload: unknown = undefined
  const req = {
    body,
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

describe('PATCH /api/users/me preferences validation', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockPrisma.postStar.count.mockResolvedValue(2)
  })

  it('persists valid locale and theme preferences', async () => {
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
    expect((body?.user as { locale: string; theme: string; savedCount: number })).toMatchObject({
      locale: 'ms',
      theme: 'dark',
      savedCount: 2,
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
