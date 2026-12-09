import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { requireAuth, type AuthedRequest } from '../middleware/auth.js'
import { HttpError } from '../lib/errors.js'

const createPetSchema = z.object({
  name: z.string().trim().min(1, 'Pet name is required').max(60),
  species: z.enum(['Dog', 'Cat', 'Rabbit', 'Bird', 'Other']).default('Dog'),
  breed: z.string().trim().max(80).nullable().optional(),
})

const PET_SELECT = {
  id: true,
  name: true,
  species: true,
  breed: true,
  avatarUrl: true,
  createdAt: true,
} as const

export const petsRouter = Router()

petsRouter.get('/', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.id
    const rows = await prisma.pet.findMany({
      where: { userId },
      select: PET_SELECT,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: 50,
    })

    res.json({
      items: rows.map((p) => ({
        ...p,
        createdAt: p.createdAt.toISOString(),
      })),
    })
  } catch (err) {
    next(err)
  }
})

petsRouter.post('/', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = createPetSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.issues[0]?.message || 'Invalid pet details', 'VALIDATION_ERROR')
    }

    const created = await prisma.pet.create({
      data: {
        userId: req.user!.id,
        name: parsed.data.name,
        species: parsed.data.species,
        breed: parsed.data.breed ?? null,
      },
      select: PET_SELECT,
    })

    res.status(201).json({
      pet: {
        ...created,
        createdAt: created.createdAt.toISOString(),
      },
    })
  } catch (err) {
    next(err)
  }
})
