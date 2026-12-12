import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { requireAuth, type AuthedRequest } from '../middleware/auth.js'
import { decodeCursor, encodeCursor } from '../lib/cursor.js'
import { HttpError, isPrismaErrorCode } from '../lib/errors.js'
import { feedCache } from '../services/feedCache.js'
import {
  hydratePostsForViewer,
  POST_CORE_SELECT,
  serializePostCore,
  type PostCoreDto,
} from '../services/postHydration.js'
import { buildPostLikeNotification } from '../lib/notificationRules.js'
import { createAndPushNotifications } from '../services/notificationService.js'
import { runPostResponseTask } from '../lib/backgroundTasks.js'
import {
  recordDailyHabitAndStreak,
  syncUserStarterAndReferralRewards,
} from '../services/rewardsService.js'

const feedQuerySchema = z.object({
  tab: z.enum(['all', 'following']).default('all'),
  q: z.string().trim().max(100).optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
})

const createPostSchema = z
  .object({
    content: z.string().trim().max(2000).default(''),
    images: z
      .array(
        z.object({
          objectKey: z.string().min(1).max(500),
          url: z.string().url().max(1000),
          width: z.number().int().positive().optional(),
          height: z.number().int().positive().optional(),
        }),
      )
      .max(6)
      .default([]),
  })
  .refine((v) => v.content.length > 0 || v.images.length > 0, {
    message: 'Post must include text content or at least one photo.',
  })

interface CachedFeedPage {
  items: PostCoreDto[]
  nextCursor: string | null
}

export const postsRouter = Router()

postsRouter.get('/', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = feedQuerySchema.safeParse(req.query)
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.issues[0]?.message || 'Invalid query', 'VALIDATION_ERROR')
    }

    const { tab, q, cursor: rawCursor, limit } = parsed.data
    const viewerId = req.user!.id
    const cursor = decodeCursor(rawCursor)
    const isCacheableAllP1 = tab === 'all' && !q && !cursor

    if (isCacheableAllP1) {
      const cached = await feedCache.getAllFeedFirstPage<CachedFeedPage>(limit)
      if (cached) {
        const items = await hydratePostsForViewer(cached.items, viewerId)
        res.json({ items, nextCursor: cached.nextCursor, cached: true })
        return
      }
    }

    let followingIds: string[] | undefined
    if (tab === 'following') {
      const follows = await prisma.follow.findMany({
        where: { followerId: viewerId },
        select: { followingId: true },
        take: 1000,
      })
      followingIds = follows.map((f) => f.followingId)
      if (followingIds.length === 0) {
        res.json({ items: [], nextCursor: null, cached: false })
        return
      }
    }

    const cursorDate = cursor ? new Date(cursor.createdAt) : null
    const rows = await prisma.post.findMany({
      where: {
        deletedAt: null,
        ...(followingIds ? { authorId: { in: followingIds } } : {}),
        ...(q ? { content: { contains: q, mode: 'insensitive' } } : {}),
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
    const coreItems = slice.map(serializePostCore)
    const last = slice[slice.length - 1]
    const nextCursor = hasMore && last ? encodeCursor(last.createdAt, last.id) : null

    if (isCacheableAllP1) {
      await feedCache.setAllFeedFirstPage(limit, { items: coreItems, nextCursor })
    }

    const items = await hydratePostsForViewer(coreItems, viewerId)
    res.json({ items, nextCursor, cached: false })
  } catch (err) {
    next(err)
  }
})

postsRouter.post('/', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = createPostSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.issues[0]?.message || 'Invalid post payload', 'VALIDATION_ERROR')
    }

    const userId = req.user!.id
    const { content, images } = parsed.data

    const created = await prisma.$transaction(async (tx) => {
      const post = await tx.post.create({
        data: {
          authorId: userId,
          content,
          images:
            images.length > 0
              ? {
                  create: images.map((img, idx) => ({
                    objectKey: img.objectKey,
                    url: img.url,
                    sortOrder: idx,
                    width: img.width ?? null,
                    height: img.height ?? null,
                  })),
                }
              : undefined,
        },
        select: POST_CORE_SELECT,
      })

      await tx.user.update({
        where: { id: userId },
        data: { postsCount: { increment: 1 } },
        select: { id: true },
      })

      return post
    })

    // Cache invalidation strictly AFTER transaction commits (async post-response)
    await runPostResponseTask('post:create:invalidate', () => feedCache.invalidateAllFeed())

    const hasPhotoWithCaption = images.length > 0 && content.trim().length > 0
    const starterRewards = hasPhotoWithCaption
      ? await syncUserStarterAndReferralRewards(userId)
      : null
    const dailyReward = hasPhotoWithCaption
      ? await recordDailyHabitAndStreak(userId, 'PHOTO_POST')
      : null

    const combinedReward =
      dailyReward || (starterRewards && starterRewards.starterPointsAwarded > 0)
        ? {
            pointsAwarded:
              (dailyReward?.pointsAwarded ?? 0) + (starterRewards?.starterPointsAwarded ?? 0),
            habitKey: dailyReward?.habitKey,
            habitPoints: dailyReward?.habitPoints ?? 0,
            streakPoints: dailyReward?.streakPoints ?? 0,
            starterPoints: starterRewards?.starterPointsAwarded ?? 0,
            currentStreak: dailyReward?.currentStreak ?? 0,
            cycleDay: dailyReward?.cycleDay ?? 0,
            pointsBalance: dailyReward?.pointsBalance ?? starterRewards?.pointsBalance ?? 0,
          }
        : null

    const core = serializePostCore(created)
    res.status(201).json({
      post: {
        ...core,
        isLiked: false,
        isStarred: false,
        isFollowingAuthor: false,
      },
      starterPointsAwarded: starterRewards?.starterPointsAwarded ?? 0,
      rewardEarned: combinedReward && combinedReward.pointsAwarded > 0 ? combinedReward : null,
    })
  } catch (err) {
    next(err)
  }
})

postsRouter.get('/:postId', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const postId = String(req.params.postId)
    const viewerId = req.user!.id

    let core = await feedCache.getPostCore<PostCoreDto>(postId)
    let fromCache = true

    if (!core) {
      fromCache = false
      const row = await prisma.post.findFirst({
        where: { id: postId, deletedAt: null },
        select: POST_CORE_SELECT,
      })
      if (!row) {
        throw new HttpError(404, 'Post not found', 'NOT_FOUND')
      }
      core = serializePostCore(row)
      await feedCache.setPostCore(postId, core)
    }

    const [hydrated] = await hydratePostsForViewer([core], viewerId)
    res.json({ post: hydrated, cached: fromCache })
  } catch (err) {
    next(err)
  }
})

postsRouter.delete('/:postId', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const postId = String(req.params.postId)
    const userId = req.user!.id

    await prisma.$transaction(async (tx) => {
      const existing = await tx.post.findFirst({
        where: { id: postId, deletedAt: null },
        select: { id: true, authorId: true },
      })
      if (!existing) {
        throw new HttpError(404, 'Post not found', 'NOT_FOUND')
      }
      if (existing.authorId !== userId) {
        throw new HttpError(403, 'You can only delete your own posts', 'FORBIDDEN')
      }

      const updated = await tx.post.updateMany({
        where: { id: postId, authorId: userId, deletedAt: null },
        data: { deletedAt: new Date() },
      })

      if (updated.count === 1) {
        await tx.user.updateMany({
          where: { id: userId, postsCount: { gt: 0 } },
          data: { postsCount: { decrement: 1 } },
        })
      }
    })

    await runPostResponseTask(`post:delete:invalidate:${postId}`, () =>
      feedCache.invalidatePostAndFeed(postId),
    )
    res.json({ ok: true })
  } catch (err) {
    next(err)
  }
})

postsRouter.post('/:postId/like', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const postId = String(req.params.postId)
    const userId = req.user!.id

    const result = await prisma.$transaction(async (tx) => {
      const post = await tx.post.findFirst({
        where: { id: postId, deletedAt: null },
        select: { id: true, authorId: true, content: true, likeCount: true },
      })
      if (!post) throw new HttpError(404, 'Post not found', 'NOT_FOUND')

      try {
        await tx.postLike.create({
          data: { userId, postId },
          select: { postId: true },
        })
      } catch (err) {
        if (isPrismaErrorCode(err, 'P2002')) {
          return {
            likeCount: post.likeCount,
            isLiked: true,
            newlyLiked: false,
            authorId: post.authorId,
            content: post.content,
          }
        }
        throw err
      }

      const updated = await tx.post.update({
        where: { id: postId },
        data: { likeCount: { increment: 1 } },
        select: { likeCount: true },
      })
      return {
        likeCount: updated.likeCount,
        isLiked: true,
        newlyLiked: true,
        authorId: post.authorId,
        content: post.content,
      }
    })

    const actorName = req.user!.displayName
    await runPostResponseTask(`post:like:side-effects:${postId}`, async () => {
      const tasks: Promise<unknown>[] = [feedCache.invalidatePostAndFeed(postId)]
      if (result.newlyLiked && result.authorId !== userId) {
        const copy = buildPostLikeNotification(actorName, result.content, postId)
        tasks.push(
          createAndPushNotifications([
            {
              userId: result.authorId,
              actorId: userId,
              type: copy.type,
              title: copy.title,
              body: copy.body,
              targetUrl: copy.targetUrl,
            },
          ]),
        )
      }
      await Promise.all(tasks)
    })

    const starterRewards = await syncUserStarterAndReferralRewards(userId)

    res.json({
      likeCount: result.likeCount,
      isLiked: result.isLiked,
      starterPointsAwarded: starterRewards.starterPointsAwarded,
    })
  } catch (err) {
    next(err)
  }
})

postsRouter.delete('/:postId/like', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const postId = String(req.params.postId)
    const userId = req.user!.id

    const result = await prisma.$transaction(async (tx) => {
      const post = await tx.post.findFirst({
        where: { id: postId, deletedAt: null },
        select: { id: true, likeCount: true },
      })
      if (!post) throw new HttpError(404, 'Post not found', 'NOT_FOUND')

      const deleted = await tx.postLike.deleteMany({
        where: { userId, postId },
      })

      if (deleted.count === 0) {
        return { likeCount: post.likeCount, isLiked: false }
      }

      await tx.post.updateMany({
        where: { id: postId, likeCount: { gt: 0 } },
        data: { likeCount: { decrement: 1 } },
      })

      const refreshed = await tx.post.findUnique({
        where: { id: postId },
        select: { likeCount: true },
      })
      return { likeCount: refreshed?.likeCount ?? 0, isLiked: false }
    })

    await runPostResponseTask(`post:unlike:invalidate:${postId}`, () =>
      feedCache.invalidatePostAndFeed(postId),
    )
    res.json(result)
  } catch (err) {
    next(err)
  }
})

postsRouter.post('/:postId/star', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const postId = String(req.params.postId)
    const userId = req.user!.id

    const result = await prisma.$transaction(async (tx) => {
      const post = await tx.post.findFirst({
        where: { id: postId, deletedAt: null },
        select: { id: true, starCount: true },
      })
      if (!post) throw new HttpError(404, 'Post not found', 'NOT_FOUND')

      try {
        await tx.postStar.create({
          data: { userId, postId },
          select: { postId: true },
        })
      } catch (err) {
        if (isPrismaErrorCode(err, 'P2002')) {
          return { starCount: post.starCount, isStarred: true }
        }
        throw err
      }

      const updated = await tx.post.update({
        where: { id: postId },
        data: { starCount: { increment: 1 } },
        select: { starCount: true },
      })
      return { starCount: updated.starCount, isStarred: true }
    })

    await runPostResponseTask(`post:star:invalidate:${postId}`, () =>
      feedCache.invalidatePostAndFeed(postId),
    )
    res.json(result)
  } catch (err) {
    next(err)
  }
})

postsRouter.delete('/:postId/star', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const postId = String(req.params.postId)
    const userId = req.user!.id

    const result = await prisma.$transaction(async (tx) => {
      const post = await tx.post.findFirst({
        where: { id: postId, deletedAt: null },
        select: { id: true, starCount: true },
      })
      if (!post) throw new HttpError(404, 'Post not found', 'NOT_FOUND')

      const deleted = await tx.postStar.deleteMany({
        where: { userId, postId },
      })

      if (deleted.count === 0) {
        return { starCount: post.starCount, isStarred: false }
      }

      await tx.post.updateMany({
        where: { id: postId, starCount: { gt: 0 } },
        data: { starCount: { decrement: 1 } },
      })

      const refreshed = await tx.post.findUnique({
        where: { id: postId },
        select: { starCount: true },
      })
      return { starCount: refreshed?.starCount ?? 0, isStarred: false }
    })

    await runPostResponseTask(`post:unstar:invalidate:${postId}`, () =>
      feedCache.invalidatePostAndFeed(postId),
    )
    res.json(result)
  } catch (err) {
    next(err)
  }
})
