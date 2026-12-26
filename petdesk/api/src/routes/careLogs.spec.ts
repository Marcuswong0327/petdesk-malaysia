import type { NextFunction, Request, Response } from 'express'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockPrisma, mockRecordDailyHabitAndStreak } = vi.hoisted(() => ({
  mockPrisma: {
    pet: {
      findFirst: vi.fn(),
    },
    customLogType: {
      findFirst: vi.fn(),
    },
    careLog: {
      create: vi.fn(),
    },
  },
  mockRecordDailyHabitAndStreak: vi.fn(),
}))

vi.mock('../middleware/auth.js', () => ({
  requireAuth: (_req: Request, _res: Response, next: NextFunction) => next(),
}))

vi.mock('../lib/prisma.js', () => ({
  prisma: mockPrisma,
}))

vi.mock('../services/rewardsService.js', () => ({
  recordDailyHabitAndStreak: mockRecordDailyHabitAndStreak,
}))

import { careLogsRouter } from './careLogs.js'
import { HttpError } from '../lib/errors.js'

async function invokePostCareLog(body: Record<string, unknown>, userId = 'user-1') {
  const layer = careLogsRouter.stack.find(
    (entry) =>
      entry.route?.path === '/' &&
      (entry.route as unknown as { methods?: Record<string, boolean> }).methods?.post,
  )
  if (!layer?.route?.stack?.length) {
    throw new Error('POST / handler not registered on careLogsRouter')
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
    user: { id: userId, plan: 'FREE' },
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

describe('POST /api/care-logs unit tests', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockRecordDailyHabitAndStreak.mockResolvedValue({ pointsAwarded: 0 })
  })

  it('rejects missing, null, or blank petId with 400 PET_REQUIRED', async () => {
    for (const payload of [
      { categoryKey: 'food' },
      { categoryKey: 'food', petId: null },
      { categoryKey: 'food', petId: '   ' },
    ]) {
      const { next } = await invokePostCareLog(payload)
      const err = (next as unknown as ReturnType<typeof vi.fn>).mock.calls[0]?.[0]
      expect(err).toBeInstanceOf(HttpError)
      expect(err.status).toBe(400)
      expect(err.code).toBe('PET_REQUIRED')
    }
    expect(mockPrisma.pet.findFirst).not.toHaveBeenCalled()
    expect(mockPrisma.careLog.create).not.toHaveBeenCalled()
  })

  it('rejects unknown or unowned petId with 404 PET_NOT_FOUND', async () => {
    mockPrisma.pet.findFirst.mockResolvedValueOnce(null)

    const { next } = await invokePostCareLog({
      categoryKey: 'walk',
      petId: 'pet-other',
    })

    const err = (next as unknown as ReturnType<typeof vi.fn>).mock.calls[0]?.[0]
    expect(err).toBeInstanceOf(HttpError)
    expect(err.status).toBe(404)
    expect(err.code).toBe('PET_NOT_FOUND')
    expect(mockPrisma.careLog.create).not.toHaveBeenCalled()
  })

  it('creates a care log when a valid owned petId is provided', async () => {
    mockPrisma.pet.findFirst.mockResolvedValueOnce({ id: 'pet-1' })
    mockPrisma.careLog.create.mockResolvedValueOnce({
      id: 'log-1',
      petId: 'pet-1',
      categoryKey: 'food',
      categoryLabel: 'Food',
      customTypeId: null,
      loggedAt: new Date('2026-12-26T04:00:00.000Z'),
      note: 'Morning kibble',
      createdAt: new Date('2026-12-26T04:00:00.000Z'),
      pet: { id: 'pet-1', name: 'Mochi', species: 'Dog', avatarUrl: null },
      images: [],
    })

    const { statusCode, body, next } = await invokePostCareLog({
      categoryKey: 'food',
      petId: 'pet-1',
      note: 'Morning kibble',
    })

    expect(next).not.toHaveBeenCalled()
    expect(statusCode).toBe(201)
    expect(mockPrisma.careLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: 'user-1',
          petId: 'pet-1',
          categoryKey: 'food',
        }),
      }),
    )
    expect((body?.log as { petId: string }).petId).toBe('pet-1')
  })
})
