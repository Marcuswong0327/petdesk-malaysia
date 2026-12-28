import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { requireAuth, toAuthedUser, USER_SELECT, type AuthedRequest } from '../middleware/auth.js'
import { decodeCursor, encodeCursor } from '../lib/cursor.js'
import { HttpError, isPrismaErrorCode } from '../lib/errors.js'
import {
  hydratePostsForViewer,
  POST_CORE_SELECT,
  serializePostCore,
} from '../services/postHydration.js'
import { buildNewFollowerNotification } from '../lib/notificationRules.js'
import { createAndPushNotifications } from '../services/notificationService.js'
import { runPostResponseTask } from '../lib/backgroundTasks.js'
import { CLIENT_ENVIRONMENTS, PUSH_PERMISSION_STATES } from '../lib/referralRules.js'
import { SUPPORTED_LOCALES, SUPPORTED_THEMES } from '../lib/userPreferences.js'
import { recordUserClientStatus } from '../services/referralService.js'
import { syncUserStarterAndReferralRewards } from '../services/rewardsService.js'
import { getUserSocialCounts } from '../services/userSocialStats.js'

const clientStatusSchema = z.object({
  isStandalone: z.boolean().optional(),
  clientEnv: z.enum(CLIENT_ENVIRONMENTS).optional(),
  pushPermission: z.enum(PUSH_PERMISSION_STATES).optional(),
})

const patchMeSchema = z.object({
  displayName: z.string().trim().min(1).max(60).optional(),
  bio: z.string().trim().max(240).nullable().optional(),
  avatarUrl: z.string().url().max(1000).nullable().optional(),
  locale: z.enum(SUPPORTED_LOCALES).optional(),
  theme: z.enum(SUPPORTED_THEMES).optional(),
})

const pageQuerySchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
})

const PUBLIC_PROFILE_SELECT = {
  id: true,
  displayName: true,
  avatarUrl: true,
  bio: true,
  postsCount: true,
  followersCount: true,
  followingCount: true,
  createdAt: true,
} as const

export const usersRouter = Router()

usersRouter.get('/me', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.id
    const [user, savedCount, socialCounts] = await Promise.all([
      prisma.user.findUnique({ where: { id: userId }, select: USER_SELECT }),
      prisma.postStar.count({ where: { userId, post: { deletedAt: null } } }),
      getUserSocialCounts(userId),
    ])
    if (!user) throw new HttpError(404, 'User not found', 'NOT_FOUND')
    res.json({
      user: { ...toAuthedUser(user, req.user!.isAdmin), ...socialCounts, savedCount },
    })
  } catch (err) {
    next(err)
  }
})

usersRouter.patch('/me', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = patchMeSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.issues[0]?.message || 'Invalid profile update', 'VALIDATION_ERROR')
    }

    const userId = req.user!.id
    const [updated, savedCount, socialCounts] = await Promise.all([
      prisma.user.update({
        where: { id: userId },
        data: {
          ...(parsed.data.displayName !== undefined ? { displayName: parsed.data.displayName } : {}),
          ...(parsed.data.bio !== undefined ? { bio: parsed.data.bio } : {}),
          ...(parsed.data.avatarUrl !== undefined ? { avatarUrl: parsed.data.avatarUrl } : {}),
          ...(parsed.data.locale !== undefined ? { locale: parsed.data.locale } : {}),
          ...(parsed.data.theme !== undefined ? { theme: parsed.data.theme } : {}),
        },
        select: USER_SELECT,
      }),
      prisma.postStar.count({ where: { userId, post: { deletedAt: null } } }),
      getUserSocialCounts(userId),
    ])

    res.json({
      user: { ...toAuthedUser(updated, req.user!.isAdmin), ...socialCounts, savedCount },
    })
  } catch (err) {
    next(err)
  }
})

usersRouter.post('/me/client-status', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = clientStatusSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new HttpError(400, 'Invalid client status payload', 'VALIDATION_ERROR')
    }
    const status = await recordUserClientStatus(req.user!.id, parsed.data)
    const rewards = await syncUserStarterAndReferralRewards(req.user!.id)
    res.json({ status, starterPointsAwarded: rewards.starterPointsAwarded })
  } catch (err) {
    next(err)
  }
})

usersRouter.get('/me/posts', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = pageQuerySchema.safeParse(req.query)
    if (!parsed.success) {
      throw new HttpError(400, 'Invalid pagination params', 'VALIDATION_ERROR')
    }

    const { cursor: rawCursor, limit } = parsed.data
    const userId = req.user!.id
    const cursor = decodeCursor(rawCursor)
    const cursorDate = cursor ? new Date(cursor.createdAt) : null

    const rows = await prisma.post.findMany({
      where: {
        authorId: userId,
        deletedAt: null,
        ...(cursor && cursorDate
          ? {
              OR: [
                { createdAt: { lt: cursorDate } },
                { createdAt: cursorDate, id: { lt: cursor.id } },
              ],
            }
          : {}),
      },
      select: POST_CORE_SELECT,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    })

    const hasMore = rows.length > limit
    const slice = hasMore ? rows.slice(0, limit) : rows
    const items = await hydratePostsForViewer(slice.map(serializePostCore), userId)
    const last = slice[slice.length - 1]
    const nextCursor = hasMore && last ? encodeCursor(last.createdAt, last.id) : null

    res.json({ items, nextCursor })
  } catch (err) {
    next(err)
  }
})

usersRouter.get('/me/stars', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = pageQuerySchema.safeParse(req.query)
    if (!parsed.success) {
      throw new HttpError(400, 'Invalid pagination params', 'VALIDATION_ERROR')
    }

    const { cursor: rawCursor, limit } = parsed.data
    const userId = req.user!.id
    const cursor = decodeCursor(rawCursor)
    const cursorDate = cursor ? new Date(cursor.createdAt) : null

    const starRows = await prisma.postStar.findMany({
      where: {
        userId,
        post: { deletedAt: null },
        ...(cursor && cursorDate
          ? {
              OR: [
                { createdAt: { lt: cursorDate } },
                { createdAt: cursorDate, postId: { lt: cursor.id } },
              ],
            }
          : {}),
      },
      select: {
        postId: true,
        createdAt: true,
      },
      orderBy: [{ createdAt: 'desc' }, { postId: 'desc' }],
      take: limit + 1,
    })

    const hasMore = starRows.length > limit
    const slice = hasMore ? starRows.slice(0, limit) : starRows
    const orderedIds = slice.map((s) => s.postId)

    const postRows =
      orderedIds.length > 0
        ? await prisma.post.findMany({
            where: { id: { in: orderedIds }, deletedAt: null },
            select: POST_CORE_SELECT,
          })
        : []

    const byId = new Map(postRows.map((p) => [p.id, serializePostCore(p)]))
    const orderedPosts = orderedIds
      .map((id) => byId.get(id))
      .filter((p): p is NonNullable<typeof p> => Boolean(p))

    const items = await hydratePostsForViewer(orderedPosts, userId)
    const last = slice[slice.length - 1]
    const nextCursor = hasMore && last ? encodeCursor(last.createdAt, last.postId) : null

    res.json({ items, nextCursor })
  } catch (err) {
    next(err)
  }
})

usersRouter.get('/:userId', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const targetUserId = String(req.params.userId)
    const viewerId = req.user!.id

    const [profile, followRow, socialCounts, publicGalleryPets] = await Promise.all([
      prisma.user.findUnique({
        where: { id: targetUserId },
        select: PUBLIC_PROFILE_SELECT,
      }),
      targetUserId !== viewerId
        ? prisma.follow.findUnique({
            where: {
              followerId_followingId: {
                followerId: viewerId,
                followingId: targetUserId,
              },
            },
            select: { followingId: true },
          })
        : Promise.resolve(null),
      getUserSocialCounts(targetUserId),
      prisma.pet.findMany({
        where: { userId: targetUserId, isGalleryPublic: true },
        select: {
          id: true,
          name: true,
          species: true,
          breed: true,
          birthdate: true,
          avatarUrl: true,
          _count: {
            select: {
              galleryPhotos: { where: { deletedAt: null } },
            },
          },
        },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        take: 20,
      }),
    ])

    if (!profile) {
      throw new HttpError(404, 'User not found', 'NOT_FOUND')
    }

    res.json({
      user: {
        ...profile,
        ...socialCounts,
        createdAt: profile.createdAt.toISOString(),
        isMe: targetUserId === viewerId,
        isFollowing: Boolean(followRow),
        publicGalleryPets: publicGalleryPets.map((pet) => ({
          id: pet.id,
          name: pet.name,
          species: pet.species,
          breed: pet.breed,
          birthdate: pet.birthdate ? pet.birthdate.toISOString().slice(0, 10) : null,
          avatarUrl: pet.avatarUrl,
          photoCount: pet._count.galleryPhotos,
        })),
      },
    })
  } catch (err) {
    next(err)
  }
})

usersRouter.get('/:userId/posts', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const targetUserId = String(req.params.userId)
    const viewerId = req.user!.id
    const parsed = pageQuerySchema.safeParse(req.query)
    if (!parsed.success) {
      throw new HttpError(400, 'Invalid pagination params', 'VALIDATION_ERROR')
    }

    const exists = await prisma.user.findUnique({
      where: { id: targetUserId },
      select: { id: true },
    })
    if (!exists) {
      throw new HttpError(404, 'User not found', 'NOT_FOUND')
    }

    const { cursor: rawCursor, limit } = parsed.data
    const cursor = decodeCursor(rawCursor)
    const cursorDate = cursor ? new Date(cursor.createdAt) : null

    const rows = await prisma.post.findMany({
      where: {
        authorId: targetUserId,
        deletedAt: null,
        ...(cursor && cursorDate
          ? {
              OR: [
                { createdAt: { lt: cursorDate } },
                { createdAt: cursorDate, id: { lt: cursor.id } },
              ],
            }
          : {}),
      },
      select: POST_CORE_SELECT,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    })

    const hasMore = rows.length > limit
    const slice = hasMore ? rows.slice(0, limit) : rows
    const items = await hydratePostsForViewer(slice.map(serializePostCore), viewerId)
    const last = slice[slice.length - 1]
    const nextCursor = hasMore && last ? encodeCursor(last.createdAt, last.id) : null

    res.json({ items, nextCursor })
  } catch (err) {
    next(err)
  }
})

usersRouter.post('/:userId/follow', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const targetUserId = String(req.params.userId)
    const followerId = req.user!.id

    if (targetUserId === followerId) {
      throw new HttpError(400, 'You cannot follow yourself', 'SELF_FOLLOW')
    }

    const result = await prisma.$transaction(async (tx) => {
      const target = await tx.user.findUnique({
        where: { id: targetUserId },
        select: { id: true },
      })
      if (!target) throw new HttpError(404, 'User not found', 'NOT_FOUND')

      let newlyFollowed = true
      try {
        await tx.follow.create({
          data: { followerId, followingId: targetUserId },
          select: { followingId: true },
        })
      } catch (err) {
        if (isPrismaErrorCode(err, 'P2002')) {
          newlyFollowed = false
        } else {
          throw err
        }
      }

      if (newlyFollowed) {
        await Promise.all([
          tx.user.update({
            where: { id: targetUserId },
            data: { followersCount: { increment: 1 } },
            select: { id: true },
          }),
          tx.user.update({
            where: { id: followerId },
            data: { followingCount: { increment: 1 } },
            select: { id: true },
          }),
        ])
      }

      const [followersCount, followingCount] = await Promise.all([
        tx.follow.count({ where: { followingId: targetUserId } }),
        tx.follow.count({ where: { followerId } }),
      ])

      return { isFollowing: true, followersCount, followingCount, newlyFollowed }
    })

    if (result.newlyFollowed) {
      const copy = buildNewFollowerNotification(req.user!.displayName, followerId)
      await runPostResponseTask(`user:follow:notify:${targetUserId}`, async () => {
        await createAndPushNotifications([
          {
            userId: targetUserId,
            actorId: followerId,
            type: copy.type,
            title: copy.title,
            body: copy.body,
            targetUrl: copy.targetUrl,
          },
        ])
      })
    }

    res.json({
      isFollowing: result.isFollowing,
      followersCount: result.followersCount,
      followingCount: result.followingCount,
    })
  } catch (err) {
    next(err)
  }
})

usersRouter.delete('/:userId/follow', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const targetUserId = String(req.params.userId)
    const followerId = req.user!.id

    const result = await prisma.$transaction(async (tx) => {
      const target = await tx.user.findUnique({
        where: { id: targetUserId },
        select: { id: true },
      })
      if (!target) throw new HttpError(404, 'User not found', 'NOT_FOUND')

      const deleted = await tx.follow.deleteMany({
        where: { followerId, followingId: targetUserId },
      })

      if (deleted.count > 0) {
        await Promise.all([
          tx.user.updateMany({
            where: { id: targetUserId, followersCount: { gt: 0 } },
            data: { followersCount: { decrement: 1 } },
          }),
          tx.user.updateMany({
            where: { id: followerId, followingCount: { gt: 0 } },
            data: { followingCount: { decrement: 1 } },
          }),
        ])
      }

      const [followersCount, followingCount] = await Promise.all([
        tx.follow.count({ where: { followingId: targetUserId } }),
        tx.follow.count({ where: { followerId } }),
      ])

      return { isFollowing: false, followersCount, followingCount }
    })

    res.json(result)
  } catch (err) {
    next(err)
  }
})
