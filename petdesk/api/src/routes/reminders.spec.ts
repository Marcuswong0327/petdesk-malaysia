import type { NextFunction, Request, Response } from 'express'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockPrisma, mockRecordDailyHabitAndStreak } = vi.hoisted(() => ({
  mockPrisma: {
    pet: {
      findFirst: vi.fn(),
    },
    reminder: {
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

import { remindersRouter } from './reminders.js'
import { HttpError } from '../lib/errors.js'

async function invokePostReminder(body: Record<string, unknown>, userId = 'user-1') {
  const layer = remindersRouter.stack.find(
    (entry) =>
      entry.route?.path === '/' &&
      (entry.route as unknown as { methods?: Record<string, boolean> }).methods?.post,
  )
  if (!layer?.route?.stack?.length) {
    throw new Error('POST / handler not registered on remindersRouter')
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

describe('POST /api/reminders unit tests', () => {
  const baseBody = {
    category: 'vaccine',
    title: 'Annual Booster',
    scheduleType: 'ONE_OFF',
    dueAt: '2026-12-30T09:00:00.000Z',
  }

  beforeEach(() => {
    vi.clearAllMocks()
    mockRecordDailyHabitAndStreak.mockResolvedValue({ pointsAwarded: 0 })
  })

  it('rejects missing, null, or blank petId with 400 PET_REQUIRED', async () => {
    for (const payload of [
      baseBody,
      { ...baseBody, petId: null },
      { ...baseBody, petId: '   ' },
    ]) {
      const { next } = await invokePostReminder(payload)
      const err = (next as unknown as ReturnType<typeof vi.fn>).mock.calls[0]?.[0]
      expect(err).toBeInstanceOf(HttpError)
      expect(err.status).toBe(400)
      expect(err.code).toBe('PET_REQUIRED')
    }
    expect(mockPrisma.pet.findFirst).not.toHaveBeenCalled()
    expect(mockPrisma.reminder.create).not.toHaveBeenCalled()
  })

  it('rejects unknown or unowned petId with 404 PET_NOT_FOUND', async () => {
    mockPrisma.pet.findFirst.mockResolvedValueOnce(null)

    const { next } = await invokePostReminder({
      ...baseBody,
      petId: 'pet-other',
    })

    const err = (next as unknown as ReturnType<typeof vi.fn>).mock.calls[0]?.[0]
    expect(err).toBeInstanceOf(HttpError)
    expect(err.status).toBe(404)
    expect(err.code).toBe('PET_NOT_FOUND')
    expect(mockPrisma.reminder.create).not.toHaveBeenCalled()
  })

  it('creates a reminder when a valid owned petId is provided', async () => {
    mockPrisma.pet.findFirst.mockResolvedValueOnce({ id: 'pet-1' })
    mockPrisma.reminder.create.mockResolvedValueOnce({
      id: 'rem-1',
      petId: 'pet-1',
      category: 'vaccine',
      title: 'Annual Booster',
      note: null,
      scheduleType: 'ONE_OFF',
      repeatInterval: null,
      dueAt: new Date('2026-12-30T09:00:00.000Z'),
      completedAt: null,
      createdAt: new Date('2026-12-26T04:00:00.000Z'),
      pet: { id: 'pet-1', name: 'Oyen', species: 'Cat', avatarUrl: null },
    })

    const { statusCode, body, next } = await invokePostReminder({
      ...baseBody,
      petId: 'pet-1',
    })

    expect(next).not.toHaveBeenCalled()
    expect(statusCode).toBe(201)
    expect(mockPrisma.reminder.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: 'user-1',
          petId: 'pet-1',
          category: 'vaccine',
          title: 'Annual Booster',
        }),
      }),
    )
    expect((body?.reminder as { notificationLabel: string }).notificationLabel).toBe(
      'Annual Booster - Oyen',
    )
  })
})
