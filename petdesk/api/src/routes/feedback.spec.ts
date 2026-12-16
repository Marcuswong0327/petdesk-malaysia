import type { NextFunction, Request, Response } from 'express'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockPrisma, mockRedis } = vi.hoisted(() => ({
  mockPrisma: {
    appFeedback: {
      count: vi.fn(),
      create: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
      findMany: vi.fn(),
      groupBy: vi.fn(),
    },
  },
  mockRedis: {
    incr: vi.fn(),
    expire: vi.fn(),
  },
}))

vi.mock('../middleware/auth.js', () => ({
  requireAuth: (_req: Request, _res: Response, next: NextFunction) => next(),
  requireAdmin: (req: Request, _res: Response, next: NextFunction) => {
    const user = (req as unknown as { user?: { isAdmin?: boolean } }).user
    if (!user?.isAdmin) {
      next(new HttpError(403, 'Admin access required', 'ADMIN_FORBIDDEN'))
      return
    }
    next()
  },
}))

vi.mock('../lib/prisma.js', () => ({
  prisma: mockPrisma,
}))

vi.mock('../lib/redis.js', () => ({
  getRedisClient: () => null,
  redis: mockRedis,
}))

import { feedbackRouter } from './feedback.js'
import { adminFeedbackRouter } from './adminFeedback.js'
import { HttpError } from '../lib/errors.js'

async function invokePostFeedback(body: Record<string, unknown>, userId = 'user-1') {
  const layer = feedbackRouter.stack.find(
    (entry) =>
      entry.route?.path === '/' &&
      (entry.route as unknown as { methods?: Record<string, boolean> }).methods?.post,
  )
  if (!layer?.route?.stack?.length) {
    throw new Error('POST / handler not registered on feedbackRouter')
  }
  const handler = layer.route.stack[layer.route.stack.length - 1].handle as (
    req: Request,
    res: Response,
    next: NextFunction,
  ) => Promise<void>

  let statusCode = 200
  let jsonPayload: unknown = undefined
  const req = {
    body,
    user: { id: userId, locale: 'en', isAdmin: false },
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

async function invokeAdminPatch(
  feedbackId: string,
  body: Record<string, unknown>,
  isAdmin = true,
) {
  const layer = adminFeedbackRouter.stack.find(
    (entry) =>
      entry.route?.path === '/feedback/:feedbackId' &&
      (entry.route as unknown as { methods?: Record<string, boolean> }).methods?.patch,
  )
  if (!layer?.route?.stack?.length) {
    throw new Error('PATCH /feedback/:feedbackId handler not registered on adminFeedbackRouter')
  }

  let statusCode = 200
  let jsonPayload: unknown = undefined
  const req = {
    params: { feedbackId },
    body,
    user: { id: 'admin-1', isAdmin },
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

  const nextCalls: unknown[] = []
  const stack = layer.route.stack
  for (const item of stack) {
    let forwarded = false
    await item.handle(req, res, (err?: unknown) => {
      if (err) {
        nextCalls.push(err)
      } else {
        forwarded = true
      }
    })
    if (nextCalls.length > 0 || !forwarded) break
  }

  return { statusCode, body: jsonPayload as Record<string, unknown> | undefined, nextCalls }
}

describe('POST /api/feedback unit tests', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockPrisma.appFeedback.count.mockResolvedValue(0)
  })

  it('creates feedback with normalized metadata', async () => {
    mockPrisma.appFeedback.create.mockResolvedValueOnce({
      id: 'fb-1',
      category: 'BUG',
      message: 'Calendar button clipped on mobile',
      screenshotUrl: 'https://cdn.example.com/feedback/user-1/2026-12-16/a.png',
      pagePath: '/calendar',
      locale: 'en',
      clientEnv: 'mobile-pwa',
      status: 'UNREAD',
      createdAt: new Date('2026-12-16T08:00:00.000Z'),
    })

    const { statusCode, body, next } = await invokePostFeedback({
      category: 'BUG',
      message: '  Calendar button clipped on mobile  ',
      screenshot: {
        objectKey: 'feedback/user-1/2026-12-16/a.png',
        url: 'https://cdn.example.com/feedback/user-1/2026-12-16/a.png',
      },
      pagePath: '/calendar?date=2026-12-16',
      locale: 'en',
      clientEnv: 'mobile-pwa',
    })

    expect(next).not.toHaveBeenCalled()
    expect(statusCode).toBe(201)
    expect(mockPrisma.appFeedback.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: 'user-1',
          category: 'BUG',
          message: 'Calendar button clipped on mobile',
          pagePath: '/calendar',
          locale: 'en',
          clientEnv: 'mobile-pwa',
          status: 'UNREAD',
        }),
      }),
    )
    expect((body?.feedback as { id: string }).id).toBe('fb-1')
  })

  it('rejects empty messages with 400 VALIDATION_ERROR', async () => {
    const { next } = await invokePostFeedback({ category: 'IDEA', message: '   ' })

    expect(mockPrisma.appFeedback.create).not.toHaveBeenCalled()
    const err = (next as unknown as ReturnType<typeof vi.fn>).mock.calls[0]?.[0]
    expect(err).toBeInstanceOf(HttpError)
    expect(err.status).toBe(400)
    expect(err.code).toBe('VALIDATION_ERROR')
  })

  it('rejects screenshot keys belonging to another user with 400 VALIDATION_ERROR', async () => {
    const { next } = await invokePostFeedback({
      category: 'BUG',
      message: 'Screenshot mismatch',
      screenshot: {
        objectKey: 'feedback/other-user/2026-12-16/a.png',
        url: 'https://cdn.example.com/feedback/other-user/2026-12-16/a.png',
      },
    })

    expect(mockPrisma.appFeedback.create).not.toHaveBeenCalled()
    const err = (next as unknown as ReturnType<typeof vi.fn>).mock.calls[0]?.[0]
    expect(err).toBeInstanceOf(HttpError)
    expect(err.status).toBe(400)
    expect(err.code).toBe('VALIDATION_ERROR')
  })

  it('returns 429 RATE_LIMITED when user exceeds the recent submission cap', async () => {
    mockPrisma.appFeedback.count.mockResolvedValueOnce(5)

    const { next } = await invokePostFeedback({
      category: 'OTHER',
      message: 'One more message',
    })

    expect(mockPrisma.appFeedback.create).not.toHaveBeenCalled()
    const err = (next as unknown as ReturnType<typeof vi.fn>).mock.calls[0]?.[0]
    expect(err).toBeInstanceOf(HttpError)
    expect(err.status).toBe(429)
    expect(err.code).toBe('RATE_LIMITED')
  })
})

describe('Admin feedback routes unit tests', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('rejects non-admin users with 403 ADMIN_FORBIDDEN', async () => {
    const { nextCalls } = await invokeAdminPatch('fb-1', { status: 'READ' }, false)

    expect(nextCalls).toHaveLength(1)
    expect(nextCalls[0]).toBeInstanceOf(HttpError)
    expect((nextCalls[0] as HttpError).status).toBe(403)
    expect((nextCalls[0] as HttpError).code).toBe('ADMIN_FORBIDDEN')
  })

  it('rejects invalid status transitions with 400 VALIDATION_ERROR', async () => {
    const { nextCalls } = await invokeAdminPatch('fb-1', { status: 'DELETED' }, true)

    expect(nextCalls).toHaveLength(1)
    expect(nextCalls[0]).toBeInstanceOf(HttpError)
    expect((nextCalls[0] as HttpError).status).toBe(400)
  })
})
