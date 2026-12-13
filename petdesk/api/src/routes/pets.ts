import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { requireAuth, type AuthedRequest } from '../middleware/auth.js'
import { HttpError } from '../lib/errors.js'
import { parseCalendarDateInput } from '../lib/galleryRules.js'
import { petAvatarUrlSchema } from '../lib/petAvatar.js'
import { syncUserStarterAndReferralRewards } from '../services/rewardsService.js'

const createPetSchema = z.object({
  name: z.string().trim().min(1, 'Pet name is required').max(60),
  species: z.enum(['Dog', 'Cat', 'Rabbit', 'Bird', 'Other']).default('Dog'),
  breed: z.string().trim().max(80).nullable().optional(),
  birthdate: z.string().trim().max(40).nullable().optional(),
  avatarUrl: petAvatarUrlSchema.nullable().optional(),
})

const updatePetSchema = z.object({
  name: z.string().trim().min(1, 'Pet name is required').max(60).optional(),
  species: z.enum(['Dog', 'Cat', 'Rabbit', 'Bird', 'Other']).optional(),
  breed: z.string().trim().max(80).nullable().optional(),
  birthdate: z.string().trim().max(40).nullable().optional(),
  avatarUrl: petAvatarUrlSchema.nullable().optional(),
})

const PET_SELECT = {
  id: true,
  name: true,
  species: true,
  breed: true,
  birthdate: true,
  avatarUrl: true,
  createdAt: true,
} as const

function serializePet(p: {
  id: string
  name: string
  species: string
  breed: string | null
  birthdate: Date | null
  avatarUrl: string | null
  createdAt: Date
}) {
  return {
    id: p.id,
    name: p.name,
    species: p.species,
    breed: p.breed,
    birthdate: p.birthdate ? p.birthdate.toISOString().slice(0, 10) : null,
    avatarUrl: p.avatarUrl,
    createdAt: p.createdAt.toISOString(),
  }
}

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
      items: rows.map(serializePet),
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

    const parsedBirthdate =
      parsed.data.birthdate && parsed.data.birthdate.length > 0
        ? parseCalendarDateInput(parsed.data.birthdate, 'birthdate')
        : null

    const created = await prisma.pet.create({
      data: {
        userId: req.user!.id,
        name: parsed.data.name,
        species: parsed.data.species,
        breed: parsed.data.breed ?? null,
        birthdate: parsedBirthdate,
        avatarUrl: parsed.data.avatarUrl ?? null,
      },
      select: PET_SELECT,
    })

    const rewards = await syncUserStarterAndReferralRewards(req.user!.id)

    res.status(201).json({
      pet: serializePet(created),
      starterPointsAwarded: rewards.starterPointsAwarded,
    })
  } catch (err) {
    next(err)
  }
})

petsRouter.patch('/:petId', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = updatePetSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.issues[0]?.message || 'Invalid pet update', 'VALIDATION_ERROR')
    }

    const petId = String(req.params.petId)
    const existing = await prisma.pet.findFirst({
      where: { id: petId, userId: req.user!.id },
      select: { id: true },
    })
    if (!existing) {
      throw new HttpError(404, 'Pet not found', 'NOT_FOUND')
    }

    const updateData: {
      name?: string
      species?: string
      breed?: string | null
      birthdate?: Date | null
      avatarUrl?: string | null
    } = {}

    if (parsed.data.name !== undefined) updateData.name = parsed.data.name
    if (parsed.data.species !== undefined) updateData.species = parsed.data.species
    if (parsed.data.breed !== undefined) updateData.breed = parsed.data.breed
    if (parsed.data.avatarUrl !== undefined) updateData.avatarUrl = parsed.data.avatarUrl
    if (parsed.data.birthdate !== undefined) {
      updateData.birthdate =
        parsed.data.birthdate && parsed.data.birthdate.length > 0
          ? parseCalendarDateInput(parsed.data.birthdate, 'birthdate')
          : null
    }

    const updated = await prisma.pet.update({
      where: { id: existing.id },
      data: updateData,
      select: PET_SELECT,
    })

    res.json({ pet: serializePet(updated) })
  } catch (err) {
    next(err)
  }
})
