import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { requireAuth, type AuthedRequest } from '../middleware/auth.js'
import { HttpError, isPrismaErrorCode } from '../lib/errors.js'
import { parseCalendarDateInput } from '../lib/galleryRules.js'
import { petAvatarUrlSchema } from '../lib/petAvatar.js'
import {
  assertPetProfileLimit,
  FREE_PET_LIMIT,
  getPetProfileLimit,
  PRO_PET_LIMIT,
} from '../lib/careRules.js'
import {
  assertPetCoParentCapacity,
  computePetInviteExpiresAt,
  formatPetInviteCode,
  FREE_PET_COPARENT_LIMIT,
  generatePetInviteCode,
  getPetCoParentLimit,
  isValidPetInviteCode,
  MAX_ACTIVE_INVITES_PER_PET,
  normalizePetInviteCode,
  PRO_PET_COPARENT_LIMIT,
  resolvePetInviteStatus,
  type PetAccessRole,
} from '../lib/petSharingRules.js'
import { syncUserStarterAndReferralRewards } from '../services/rewardsService.js'
import { resolveActivePlan } from '../lib/billingRules.js'
import { createAndPushNotifications } from '../services/notificationService.js'

const createPetSchema = z.object({
  name: z.string().trim().min(1, 'Pet name is required').max(60),
  species: z.enum(['Dog', 'Cat', 'Rabbit', 'Bird', 'Other']).default('Dog'),
  breed: z.string().trim().max(80).nullable().optional(),
  birthdate: z.string().trim().max(40).nullable().optional(),
  avatarUrl: petAvatarUrlSchema.nullable().optional(),
  isGalleryPublic: z.boolean().optional(),
})

const updatePetSchema = z.object({
  name: z.string().trim().min(1, 'Pet name is required').max(60).optional(),
  species: z.enum(['Dog', 'Cat', 'Rabbit', 'Bird', 'Other']).optional(),
  breed: z.string().trim().max(80).nullable().optional(),
  birthdate: z.string().trim().max(40).nullable().optional(),
  avatarUrl: petAvatarUrlSchema.nullable().optional(),
  isGalleryPublic: z.boolean().optional(),
})

const createInviteSchema = z.object({
  label: z.string().trim().max(40).nullable().optional(),
})

const PET_SELECT = {
  id: true,
  userId: true,
  name: true,
  species: true,
  breed: true,
  birthdate: true,
  avatarUrl: true,
  isGalleryPublic: true,
  createdAt: true,
  user: {
    select: {
      id: true,
      displayName: true,
      avatarUrl: true,
    },
  },
  _count: {
    select: {
      members: true,
    },
  },
} as const

interface RawPetRow {
  id: string
  userId?: string
  name: string
  species: string
  breed: string | null
  birthdate: Date | null
  avatarUrl: string | null
  isGalleryPublic: boolean
  createdAt: Date
  user?: {
    id: string
    displayName: string
    avatarUrl: string | null
  }
  _count?: {
    members: number
  }
}

function serializePet(p: RawPetRow, viewerId?: string) {
  const accessRole: PetAccessRole =
    viewerId && p.userId && p.userId !== viewerId ? 'CAREGIVER' : 'OWNER'
  return {
    id: p.id,
    name: p.name,
    species: p.species,
    breed: p.breed,
    birthdate: p.birthdate ? p.birthdate.toISOString().slice(0, 10) : null,
    avatarUrl: p.avatarUrl,
    isGalleryPublic: p.isGalleryPublic,
    createdAt: p.createdAt.toISOString(),
    accessRole,
    owner: p.user
      ? {
          id: p.user.id,
          displayName: p.user.displayName,
          avatarUrl: p.user.avatarUrl,
        }
      : undefined,
    memberCount: p._count?.members ?? 0,
  }
}

export const petsRouter = Router()

petsRouter.get('/', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.id
    const rows = await prisma.pet.findMany({
      where: {
        OR: [{ userId }, { members: { some: { userId } } }],
      },
      select: PET_SELECT,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: 50,
    })

    // Show owned pets first, then shared pets, preserving creation order within each group
    const sorted = [...rows].sort((a, b) => {
      const aOwned = a.userId === userId ? 0 : 1
      const bOwned = b.userId === userId ? 0 : 1
      if (aOwned !== bOwned) return aOwned - bOwned
      return a.createdAt.getTime() - b.createdAt.getTime()
    })

    const ownedCount = sorted.filter((row) => row.userId === userId).length
    const plan = req.user!.plan
    const effectiveLimit = getPetProfileLimit(plan)

    res.json({
      items: sorted.map((row) => serializePet(row, userId)),
      quota: {
        ownedCount,
        freeLimit: FREE_PET_LIMIT,
        plusLimit: PRO_PET_LIMIT,
        effectiveLimit,
        plan,
        canAddMore: ownedCount < effectiveLimit,
      },
    })
  } catch (err) {
    next(err)
  }
})

petsRouter.post('/', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = createPetSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || 'Invalid pet details',
        'VALIDATION_ERROR',
      )
    }

    const parsedBirthdate =
      parsed.data.birthdate && parsed.data.birthdate.length > 0
        ? parseCalendarDateInput(parsed.data.birthdate, 'birthdate')
        : null

    const userId = req.user!.id
    const userPlan = req.user!.plan

    const created = await prisma.$transaction(async (tx) => {
      // Serialize concurrent pet creations per user so FREE/PRO pet limits cannot be bypassed
      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM "users" WHERE id = ${userId} FOR UPDATE
      `

      const ownedCount = await tx.pet.count({
        where: { userId },
      })
      assertPetProfileLimit(ownedCount, userPlan)

      return tx.pet.create({
        data: {
          userId,
          name: parsed.data.name,
          species: parsed.data.species,
          breed: parsed.data.breed ?? null,
          birthdate: parsedBirthdate,
          avatarUrl: parsed.data.avatarUrl ?? null,
          isGalleryPublic: parsed.data.isGalleryPublic ?? false,
        },
        select: PET_SELECT,
      })
    })

    const rewards = await syncUserStarterAndReferralRewards(userId)

    res.status(201).json({
      pet: serializePet(created, userId),
      starterPointsAwarded: rewards.starterPointsAwarded,
    })
  } catch (err) {
    next(err)
  }
})

// Invite lookup & acceptance routes MUST be registered before /:petId routes
petsRouter.get('/invites/:code', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const normalizedCode = normalizePetInviteCode(String(req.params.code))
    if (!isValidPetInviteCode(normalizedCode)) {
      throw new HttpError(400, 'Please enter a valid family invite code.', 'INVALID_INVITE_CODE')
    }

    const userId = req.user!.id
    const invite = await prisma.petInvite.findUnique({
      where: { code: normalizedCode },
      select: {
        id: true,
        code: true,
        label: true,
        expiresAt: true,
        acceptedAt: true,
        revokedAt: true,
        createdAt: true,
        pet: {
          select: {
            id: true,
            userId: true,
            name: true,
            species: true,
            breed: true,
            birthdate: true,
            avatarUrl: true,
            user: {
              select: {
                id: true,
                displayName: true,
                avatarUrl: true,
                plan: true,
                planExpiresAt: true,
              },
            },
            _count: {
              select: { members: true },
            },
          },
        },
      },
    })

    if (!invite) {
      throw new HttpError(404, 'Invite link not found or invalid.', 'INVITE_NOT_FOUND')
    }

    const existingMembership = await prisma.petMember.findUnique({
      where: {
        petId_userId: {
          petId: invite.pet.id,
          userId,
        },
      },
      select: { id: true },
    })

    const status = resolvePetInviteStatus(invite)
    const isOwner = invite.pet.userId === userId
    const alreadyMember = Boolean(existingMembership)
    const ownerActivePlan = resolveActivePlan(invite.pet.user.plan, invite.pet.user.planExpiresAt)
    const effectiveLimit = getPetCoParentLimit(ownerActivePlan)

    res.json({
      invite: {
        code: invite.code,
        formattedCode: formatPetInviteCode(invite.code),
        label: invite.label,
        status,
        expiresAt: invite.expiresAt.toISOString(),
        isOwner,
        alreadyMember,
        petAtCapacity: invite.pet._count.members >= effectiveLimit,
        pet: {
          id: invite.pet.id,
          name: invite.pet.name,
          species: invite.pet.species,
          breed: invite.pet.breed,
          birthdate: invite.pet.birthdate ? invite.pet.birthdate.toISOString().slice(0, 10) : null,
          avatarUrl: invite.pet.avatarUrl,
        },
        owner: {
          id: invite.pet.user.id,
          displayName: invite.pet.user.displayName,
          avatarUrl: invite.pet.user.avatarUrl,
        },
      },
    })
  } catch (err) {
    next(err)
  }
})

petsRouter.post('/invites/:code/accept', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const normalizedCode = normalizePetInviteCode(String(req.params.code))
    if (!isValidPetInviteCode(normalizedCode)) {
      throw new HttpError(400, 'Please enter a valid family invite code.', 'INVALID_INVITE_CODE')
    }

    const userId = req.user!.id
    const now = new Date()

    const result = await prisma.$transaction(async (tx) => {
      const invite = await tx.petInvite.findUnique({
        where: { code: normalizedCode },
        select: {
          id: true,
          petId: true,
          createdById: true,
          acceptedAt: true,
          revokedAt: true,
          expiresAt: true,
        },
      })

      if (!invite) {
        throw new HttpError(404, 'Invite link not found or invalid.', 'INVITE_NOT_FOUND')
      }

      // Lock parent pet row to serialize concurrent invite acceptances and enforce capacity safely
      const [lockedPet] = await tx.$queryRaw<Array<{ id: string; user_id: string }>>`
        SELECT id, user_id FROM "pets" WHERE id = ${invite.petId} FOR UPDATE
      `
      if (!lockedPet) {
        throw new HttpError(404, 'Pet not found', 'NOT_FOUND')
      }

      if (lockedPet.user_id === userId) {
        throw new HttpError(400, 'You are already the owner of this pet.', 'ALREADY_OWNER')
      }

      const existingMember = await tx.petMember.findUnique({
        where: {
          petId_userId: {
            petId: invite.petId,
            userId,
          },
        },
        select: { id: true, role: true, joinedAt: true },
      })

      if (existingMember) {
        const pet = await tx.pet.findUniqueOrThrow({
          where: { id: invite.petId },
          select: PET_SELECT,
        })
        return {
          alreadyMember: true,
          pet,
          membership: existingMember,
          ownerId: lockedPet.user_id,
        }
      }

      const status = resolvePetInviteStatus(invite, now)
      if (status === 'ACCEPTED') {
        throw new HttpError(410, 'This invite link has already been used.', 'INVITE_USED')
      }
      if (status === 'REVOKED') {
        throw new HttpError(410, 'This invite link was revoked by the pet owner.', 'INVITE_REVOKED')
      }
      if (status === 'EXPIRED') {
        throw new HttpError(410, 'This invite link has expired. Ask the owner for a new link.', 'INVITE_EXPIRED')
      }

      const [owner, currentMemberCount] = await Promise.all([
        tx.user.findUnique({
          where: { id: lockedPet.user_id },
          select: { id: true, plan: true, planExpiresAt: true },
        }),
        tx.petMember.count({
          where: { petId: invite.petId },
        }),
      ])

      assertPetCoParentCapacity(
        currentMemberCount,
        resolveActivePlan(owner?.plan, owner?.planExpiresAt),
      )

      const membership = await tx.petMember.create({
        data: {
          petId: invite.petId,
          userId,
          role: 'CAREGIVER',
          invitedById: invite.createdById,
        },
        select: {
          id: true,
          role: true,
          joinedAt: true,
        },
      })

      await tx.petInvite.update({
        where: { id: invite.id },
        data: {
          acceptedById: userId,
          acceptedAt: now,
        },
      })

      const pet = await tx.pet.findUniqueOrThrow({
        where: { id: invite.petId },
        select: PET_SELECT,
      })

      return {
        alreadyMember: false,
        pet,
        membership,
        ownerId: lockedPet.user_id,
      }
    })

    // Post-commit notification to pet owner (never inside DB transaction)
    if (!result.alreadyMember) {
      const joiner = await prisma.user.findUnique({
        where: { id: userId },
        select: { displayName: true },
      })
      const joinerName = joiner?.displayName || 'A family member'
      void createAndPushNotifications([
        {
          userId: result.ownerId,
          actorId: userId,
          type: 'PET_FAMILY_JOINED',
          title: `${joinerName} joined ${result.pet.name}'s family`,
          body: `You can now share care logs, reminders, and growth memories for ${result.pet.name}.`,
          targetUrl: '/profile',
        },
      ]).catch((err) => {
        if (process.env.NODE_ENV !== 'test') {
          console.warn('[petdesk-api] family join notification failed:', err)
        }
      })
    }

    res.status(result.alreadyMember ? 200 : 201).json({
      pet: serializePet(result.pet, userId),
      alreadyMember: result.alreadyMember,
      membership: {
        id: result.membership.id,
        role: result.membership.role,
        joinedAt: result.membership.joinedAt.toISOString(),
      },
    })
  } catch (err) {
    next(err)
  }
})

petsRouter.get('/:petId/family', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.id
    const petId = String(req.params.petId)
    const now = new Date()

    const pet = await prisma.pet.findFirst({
      where: {
        id: petId,
        OR: [{ userId }, { members: { some: { userId } } }],
      },
      select: {
        id: true,
        userId: true,
        name: true,
        species: true,
        breed: true,
        birthdate: true,
        avatarUrl: true,
        createdAt: true,
        user: {
          select: {
            id: true,
            displayName: true,
            avatarUrl: true,
            plan: true,
            planExpiresAt: true,
          },
        },
        members: {
          select: {
            id: true,
            userId: true,
            role: true,
            joinedAt: true,
            user: {
              select: {
                id: true,
                displayName: true,
                avatarUrl: true,
              },
            },
          },
          orderBy: [{ joinedAt: 'asc' }, { id: 'asc' }],
          take: 20,
        },
      },
    })

    if (!pet) {
      throw new HttpError(404, 'Pet not found', 'NOT_FOUND')
    }

    const isOwner = pet.userId === userId
    const invites = isOwner
      ? await prisma.petInvite.findMany({
          where: {
            petId: pet.id,
            acceptedAt: null,
            revokedAt: null,
            expiresAt: { gt: now },
          },
          select: {
            id: true,
            code: true,
            label: true,
            expiresAt: true,
            createdAt: true,
          },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          take: MAX_ACTIVE_INVITES_PER_PET,
        })
      : []

    const ownerActivePlan = resolveActivePlan(pet.user.plan, pet.user.planExpiresAt, now)
    const effectiveLimit = getPetCoParentLimit(ownerActivePlan)

    res.json({
      pet: {
        id: pet.id,
        name: pet.name,
        species: pet.species,
        breed: pet.breed,
        birthdate: pet.birthdate ? pet.birthdate.toISOString().slice(0, 10) : null,
        avatarUrl: pet.avatarUrl,
        accessRole: isOwner ? 'OWNER' : 'CAREGIVER',
      },
      owner: {
        id: pet.user.id,
        displayName: pet.user.displayName,
        avatarUrl: pet.user.avatarUrl,
      },
      members: pet.members.map((m) => ({
        id: m.id,
        userId: m.userId,
        role: m.role,
        joinedAt: m.joinedAt.toISOString(),
        user: m.user,
      })),
      invites: invites.map((inv) => ({
        id: inv.id,
        code: inv.code,
        formattedCode: formatPetInviteCode(inv.code),
        label: inv.label,
        expiresAt: inv.expiresAt.toISOString(),
        createdAt: inv.createdAt.toISOString(),
      })),
      quota: {
        currentCoParents: pet.members.length,
        freeLimit: FREE_PET_COPARENT_LIMIT,
        plusLimit: PRO_PET_COPARENT_LIMIT,
        effectiveLimit,
        ownerPlan: ownerActivePlan,
        canInviteMore: pet.members.length < effectiveLimit,
      },
    })
  } catch (err) {
    next(err)
  }
})

petsRouter.post('/:petId/invites', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = createInviteSchema.safeParse(req.body ?? {})
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || 'Invalid invite payload',
        'VALIDATION_ERROR',
      )
    }

    const userId = req.user!.id
    const ownerPlan = req.user!.plan
    const petId = String(req.params.petId)
    const now = new Date()

    const invite = await prisma.$transaction(async (tx) => {
      const [lockedPet] = await tx.$queryRaw<Array<{ id: string; user_id: string }>>`
        SELECT id, user_id FROM "pets" WHERE id = ${petId} FOR UPDATE
      `
      if (!lockedPet || lockedPet.user_id !== userId) {
        throw new HttpError(404, 'Pet not found', 'NOT_FOUND')
      }

      const [memberCount, activeInviteCount] = await Promise.all([
        tx.petMember.count({ where: { petId } }),
        tx.petInvite.count({
          where: {
            petId,
            acceptedAt: null,
            revokedAt: null,
            expiresAt: { gt: now },
          },
        }),
      ])

      assertPetCoParentCapacity(memberCount, ownerPlan)

      if (activeInviteCount >= MAX_ACTIVE_INVITES_PER_PET) {
        throw new HttpError(
          400,
          `You already have ${MAX_ACTIVE_INVITES_PER_PET} active invite links for this pet. Revoke one before creating another.`,
          'INVITE_LIMIT_REACHED',
        )
      }

      const expiresAt = computePetInviteExpiresAt(now)
      const label = parsed.data.label && parsed.data.label.length > 0 ? parsed.data.label : null

      for (let attempt = 0; attempt < 5; attempt++) {
        const code = generatePetInviteCode()
        try {
          return await tx.petInvite.create({
            data: {
              petId,
              createdById: userId,
              code,
              label,
              expiresAt,
            },
            select: {
              id: true,
              code: true,
              label: true,
              expiresAt: true,
              createdAt: true,
            },
          })
        } catch (err) {
          if (isPrismaErrorCode(err, 'P2002')) continue
          throw err
        }
      }

      throw new HttpError(500, 'Could not generate a unique invite code. Please try again.', 'INTERNAL_ERROR')
    })

    res.status(201).json({
      invite: {
        id: invite.id,
        code: invite.code,
        formattedCode: formatPetInviteCode(invite.code),
        label: invite.label,
        expiresAt: invite.expiresAt.toISOString(),
        createdAt: invite.createdAt.toISOString(),
      },
    })
  } catch (err) {
    next(err)
  }
})

petsRouter.delete('/:petId/invites/:inviteId', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.id
    const petId = String(req.params.petId)
    const inviteId = String(req.params.inviteId)

    const pet = await prisma.pet.findFirst({
      where: { id: petId, userId },
      select: { id: true },
    })
    if (!pet) {
      throw new HttpError(404, 'Pet not found', 'NOT_FOUND')
    }

    const updated = await prisma.petInvite.updateMany({
      where: {
        id: inviteId,
        petId,
        revokedAt: null,
        acceptedAt: null,
      },
      data: {
        revokedAt: new Date(),
      },
    })

    if (updated.count === 0) {
      throw new HttpError(404, 'Active invite not found', 'NOT_FOUND')
    }

    res.json({ ok: true })
  } catch (err) {
    next(err)
  }
})

petsRouter.delete('/:petId/members/:memberUserId', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const viewerId = req.user!.id
    const petId = String(req.params.petId)
    const memberUserId = String(req.params.memberUserId)

    const pet = await prisma.pet.findUnique({
      where: { id: petId },
      select: { id: true, userId: true },
    })
    if (!pet) {
      throw new HttpError(404, 'Pet not found', 'NOT_FOUND')
    }

    const isOwner = pet.userId === viewerId
    const isLeavingSelf = memberUserId === viewerId

    if (!isOwner && !isLeavingSelf) {
      throw new HttpError(403, 'Only the pet owner can remove other co-parents.', 'FORBIDDEN')
    }

    const deleted = await prisma.petMember.deleteMany({
      where: {
        petId,
        userId: memberUserId,
      },
    })

    if (deleted.count === 0) {
      throw new HttpError(404, 'Family member not found', 'NOT_FOUND')
    }

    res.json({ ok: true })
  } catch (err) {
    next(err)
  }
})

petsRouter.patch('/:petId', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = updatePetSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || 'Invalid pet update',
        'VALIDATION_ERROR',
      )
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
      isGalleryPublic?: boolean
    } = {}

    if (parsed.data.name !== undefined) updateData.name = parsed.data.name
    if (parsed.data.species !== undefined) updateData.species = parsed.data.species
    if (parsed.data.breed !== undefined) updateData.breed = parsed.data.breed
    if (parsed.data.avatarUrl !== undefined) updateData.avatarUrl = parsed.data.avatarUrl
    if (parsed.data.isGalleryPublic !== undefined) {
      updateData.isGalleryPublic = parsed.data.isGalleryPublic
    }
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

    res.json({ pet: serializePet(updated, req.user!.id) })
  } catch (err) {
    next(err)
  }
})
