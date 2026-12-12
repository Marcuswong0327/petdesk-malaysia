import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { requireAuth, type AuthedRequest } from '../middleware/auth.js'
import { decodeCursor, encodeCursor } from '../lib/cursor.js'
import { HttpError, isPrismaErrorCode } from '../lib/errors.js'
import { feedCache } from '../services/feedCache.js'
import { AUTHOR_PUBLIC_SELECT } from '../services/postHydration.js'
import {
  buildCommentLikeNotification,
  buildCommentNotification,
  resolveCommentNotificationTargets,
} from '../lib/notificationRules.js'
import { createAndPushNotifications } from '../services/notificationService.js'
import { runPostResponseTask } from '../lib/backgroundTasks.js'
import { recordDailyHabitAndStreak } from '../services/rewardsService.js'

const listCommentsSchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
})

const createCommentSchema = z.object({
  content: z.string().trim().min(1, 'Comment cannot be empty').max(1000),
  parentId: z.string().min(1).optional(),
  replyToUserId: z.string().min(1).optional(),
})

const COMMENT_SELECT = {
  id: true,
  postId: true,
  authorId: true,
  parentId: true,
  replyToUserId: true,
  content: true,
  likeCount: true,
  replyCount: true,
  createdAt: true,
  author: { select: AUTHOR_PUBLIC_SELECT },
  replyToUser: { select: AUTHOR_PUBLIC_SELECT },
} as const

interface CommentCoreDto {
  id: string
  postId: string
  authorId: string
  parentId: string | null
  replyToUserId: string | null
  content: string
  likeCount: number
  replyCount: number
  createdAt: string
  author: { id: string; displayName: string; avatarUrl: string | null }
  replyToUser: { id: string; displayName: string; avatarUrl: string | null } | null
}

interface TopCommentCoreDto extends CommentCoreDto {
  repliesPreview: CommentCoreDto[]
}

interface CachedCommentsPage {
  items: TopCommentCoreDto[]
  nextCursor: string | null
}

function serializeComment(row: {
  id: string
  postId: string
  authorId: string
  parentId: string | null
  replyToUserId: string | null
  content: string
  likeCount: number
  replyCount: number
  createdAt: Date | string
  author: { id: string; displayName: string; avatarUrl: string | null }
  replyToUser: { id: string; displayName: string; avatarUrl: string | null } | null
}): CommentCoreDto {
  return {
    id: row.id,
    postId: row.postId,
    authorId: row.authorId,
    parentId: row.parentId,
    replyToUserId: row.replyToUserId,
    content: row.content,
    likeCount: row.likeCount,
    replyCount: row.replyCount,
    createdAt: typeof row.createdAt === 'string' ? row.createdAt : row.createdAt.toISOString(),
    author: row.author,
    replyToUser: row.replyToUser,
  }
}

async function hydrateCommentLikes(
  items: TopCommentCoreDto[],
  viewerId: string,
) {
  const allIds: string[] = []
  for (const item of items) {
    allIds.push(item.id)
    for (const r of item.repliesPreview) {
      allIds.push(r.id)
    }
  }
  if (allIds.length === 0) return []

  const likedRows = await prisma.commentLike.findMany({
    where: { userId: viewerId, commentId: { in: allIds } },
    select: { commentId: true },
  })
  const likedSet = new Set(likedRows.map((r) => r.commentId))

  return items.map((item) => ({
    ...item,
    isLiked: likedSet.has(item.id),
    repliesPreview: item.repliesPreview.map((reply) => ({
      ...reply,
      isLiked: likedSet.has(reply.id),
    })),
  }))
}

export const commentsRouter = Router()

commentsRouter.get('/posts/:postId/comments', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const postId = String(req.params.postId)
    const parsed = listCommentsSchema.safeParse(req.query)
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.issues[0]?.message || 'Invalid query', 'VALIDATION_ERROR')
    }

    const { cursor: rawCursor, limit } = parsed.data
    const viewerId = req.user!.id
    const cursor = decodeCursor(rawCursor)
    const isP1 = !cursor

    if (isP1) {
      const cached = await feedCache.getCommentsFirstPage<CachedCommentsPage>(postId, limit)
      if (cached) {
        const items = await hydrateCommentLikes(cached.items, viewerId)
        res.json({ items, nextCursor: cached.nextCursor, cached: true })
        return
      }
    }

    const postExists = await prisma.post.findFirst({
      where: { id: postId, deletedAt: null },
      select: { id: true },
    })
    if (!postExists) throw new HttpError(404, 'Post not found', 'NOT_FOUND')

    const cursorDate = cursor ? new Date(cursor.createdAt) : null
    const topRows = await prisma.comment.findMany({
      where: {
        postId,
        parentId: null,
        deletedAt: null,
        ...(cursor && cursorDate
          ? {
              OR: [
                { createdAt: { gt: cursorDate } },
                { createdAt: cursorDate, id: { gt: cursor.id } },
              ],
            }
          : {}),
      },
      select: COMMENT_SELECT,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: limit + 1,
    })

    const hasMore = topRows.length > limit
    const slice = hasMore ? topRows.slice(0, limit) : topRows
    const parentIds = slice.map((c) => c.id)

    // Single batched query for nested reply previews (zero N+1)
    const allReplies =
      parentIds.length > 0
        ? await prisma.comment.findMany({
            where: {
              postId,
              parentId: { in: parentIds },
              deletedAt: null,
            },
            select: COMMENT_SELECT,
            orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
            take: parentIds.length * 4,
          })
        : []

    const repliesByParent = new Map<string, CommentCoreDto[]>()
    for (const r of allReplies) {
      if (!r.parentId) continue
      const bucket = repliesByParent.get(r.parentId) ?? []
      if (bucket.length < 2) {
        bucket.push(serializeComment(r))
        repliesByParent.set(r.parentId, bucket)
      }
    }

    const coreItems: TopCommentCoreDto[] = slice.map((row) => ({
      ...serializeComment(row),
      repliesPreview: repliesByParent.get(row.id) ?? [],
    }))

    const last = slice[slice.length - 1]
    const nextCursor = hasMore && last ? encodeCursor(last.createdAt, last.id) : null

    if (isP1) {
      await feedCache.setCommentsFirstPage(postId, limit, { items: coreItems, nextCursor })
    }

    const items = await hydrateCommentLikes(coreItems, viewerId)
    res.json({ items, nextCursor, cached: false })
  } catch (err) {
    next(err)
  }
})

commentsRouter.get('/comments/:commentId/replies', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const commentId = String(req.params.commentId)
    const parsed = listCommentsSchema.safeParse(req.query)
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.issues[0]?.message || 'Invalid query', 'VALIDATION_ERROR')
    }

    const { cursor: rawCursor, limit } = parsed.data
    const viewerId = req.user!.id
    const cursor = decodeCursor(rawCursor)
    const cursorDate = cursor ? new Date(cursor.createdAt) : null

    const parent = await prisma.comment.findFirst({
      where: { id: commentId, parentId: null, deletedAt: null },
      select: { id: true },
    })
    if (!parent) throw new HttpError(404, 'Comment not found', 'NOT_FOUND')

    const rows = await prisma.comment.findMany({
      where: {
        parentId: commentId,
        deletedAt: null,
        ...(cursor && cursorDate
          ? {
              OR: [
                { createdAt: { gt: cursorDate } },
                { createdAt: cursorDate, id: { gt: cursor.id } },
              ],
            }
          : {}),
      },
      select: COMMENT_SELECT,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: limit + 1,
    })

    const hasMore = rows.length > limit
    const slice = hasMore ? rows.slice(0, limit) : rows
    const ids = slice.map((r) => r.id)
    const likedRows =
      ids.length > 0
        ? await prisma.commentLike.findMany({
            where: { userId: viewerId, commentId: { in: ids } },
            select: { commentId: true },
          })
        : []
    const likedSet = new Set(likedRows.map((l) => l.commentId))

    const items = slice.map((r) => ({
      ...serializeComment(r),
      isLiked: likedSet.has(r.id),
    }))
    const last = slice[slice.length - 1]
    const nextCursor = hasMore && last ? encodeCursor(last.createdAt, last.id) : null

    res.json({ items, nextCursor })
  } catch (err) {
    next(err)
  }
})

commentsRouter.post('/posts/:postId/comments', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const postId = String(req.params.postId)
    const parsed = createCommentSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.issues[0]?.message || 'Invalid comment', 'VALIDATION_ERROR')
    }

    const userId = req.user!.id
    const { content, parentId, replyToUserId } = parsed.data

    const { comment: created, postAuthorId, replyTargetUserId } = await prisma.$transaction(async (tx) => {
      const post = await tx.post.findFirst({
        where: { id: postId, deletedAt: null },
        select: { id: true, authorId: true },
      })
      if (!post) throw new HttpError(404, 'Post not found', 'NOT_FOUND')

      let resolvedParentId: string | null = null
      let resolvedReplyToUserId: string | null = null

      if (parentId) {
        const parentComment = await tx.comment.findFirst({
          where: { id: parentId, postId, deletedAt: null },
          select: { id: true, parentId: true, authorId: true },
        })
        if (!parentComment) {
          throw new HttpError(404, 'Parent comment not found', 'PARENT_NOT_FOUND')
        }
        // Keep threads cleanly at 1-level nesting
        resolvedParentId = parentComment.parentId ?? parentComment.id
        resolvedReplyToUserId = replyToUserId ?? parentComment.authorId
      }

      const comment = await tx.comment.create({
        data: {
          postId,
          authorId: userId,
          parentId: resolvedParentId,
          replyToUserId: resolvedReplyToUserId,
          content,
        },
        select: COMMENT_SELECT,
      })

      await tx.post.update({
        where: { id: postId },
        data: { commentCount: { increment: 1 } },
        select: { id: true },
      })

      if (resolvedParentId) {
        await tx.comment.update({
          where: { id: resolvedParentId },
          data: { replyCount: { increment: 1 } },
          select: { id: true },
        })
      }

      return {
        comment,
        postAuthorId: post.authorId,
        replyTargetUserId: resolvedReplyToUserId,
      }
    })

    const actorName = req.user!.displayName
    const targets = resolveCommentNotificationTargets({
      actorId: userId,
      postAuthorId,
      replyToUserId: replyTargetUserId,
    })

    await runPostResponseTask(`comment:create:side-effects:${postId}`, async () => {
      const tasks: Promise<unknown>[] = [feedCache.invalidatePostAndFeed(postId)]
      if (targets.length > 0) {
        tasks.push(
          createAndPushNotifications(
            targets.map((t) => {
              const copy = buildCommentNotification({
                type: t.type,
                actorName,
                commentContent: content,
                postId,
              })
              return {
                userId: t.userId,
                actorId: userId,
                type: copy.type,
                title: copy.title,
                body: copy.body,
                targetUrl: copy.targetUrl,
              }
            }),
          ),
        )
      }
      await Promise.all(tasks)
    })

    const isQualifyingCommentHabit = postAuthorId !== userId && content.trim().length >= 3
    const rewardEarned = isQualifyingCommentHabit
      ? await recordDailyHabitAndStreak(userId, 'COMMENT')
      : null

    res.status(201).json({
      comment: {
        ...serializeComment(created),
        isLiked: false,
        repliesPreview: [],
      },
      rewardEarned: rewardEarned && rewardEarned.pointsAwarded > 0 ? rewardEarned : null,
    })
  } catch (err) {
    next(err)
  }
})

commentsRouter.post('/comments/:commentId/like', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const commentId = String(req.params.commentId)
    const userId = req.user!.id

    const result = await prisma.$transaction(async (tx) => {
      const comment = await tx.comment.findFirst({
        where: { id: commentId, deletedAt: null },
        select: { id: true, postId: true, authorId: true, content: true, likeCount: true },
      })
      if (!comment) throw new HttpError(404, 'Comment not found', 'NOT_FOUND')

      try {
        await tx.commentLike.create({
          data: { userId, commentId },
          select: { commentId: true },
        })
      } catch (err) {
        if (isPrismaErrorCode(err, 'P2002')) {
          return {
            postId: comment.postId,
            likeCount: comment.likeCount,
            isLiked: true,
            newlyLiked: false,
            authorId: comment.authorId,
            content: comment.content,
          }
        }
        throw err
      }

      const updated = await tx.comment.update({
        where: { id: commentId },
        data: { likeCount: { increment: 1 } },
        select: { likeCount: true },
      })
      return {
        postId: comment.postId,
        likeCount: updated.likeCount,
        isLiked: true,
        newlyLiked: true,
        authorId: comment.authorId,
        content: comment.content,
      }
    })

    const actorName = req.user!.displayName
    await runPostResponseTask(`comment:like:side-effects:${commentId}`, async () => {
      const tasks: Promise<unknown>[] = [feedCache.invalidatePost(result.postId)]
      if (result.newlyLiked && result.authorId !== userId) {
        const copy = buildCommentLikeNotification(actorName, result.content, result.postId)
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

    res.json({ likeCount: result.likeCount, isLiked: result.isLiked })
  } catch (err) {
    next(err)
  }
})

commentsRouter.delete('/comments/:commentId/like', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const commentId = String(req.params.commentId)
    const userId = req.user!.id

    const result = await prisma.$transaction(async (tx) => {
      const comment = await tx.comment.findFirst({
        where: { id: commentId, deletedAt: null },
        select: { id: true, postId: true, likeCount: true },
      })
      if (!comment) throw new HttpError(404, 'Comment not found', 'NOT_FOUND')

      const deleted = await tx.commentLike.deleteMany({
        where: { userId, commentId },
      })
      if (deleted.count === 0) {
        return { postId: comment.postId, likeCount: comment.likeCount, isLiked: false }
      }

      await tx.comment.updateMany({
        where: { id: commentId, likeCount: { gt: 0 } },
        data: { likeCount: { decrement: 1 } },
      })
      const refreshed = await tx.comment.findUnique({
        where: { id: commentId },
        select: { likeCount: true },
      })
      return { postId: comment.postId, likeCount: refreshed?.likeCount ?? 0, isLiked: false }
    })

    await runPostResponseTask(`comment:unlike:invalidate:${commentId}`, () =>
      feedCache.invalidatePost(result.postId),
    )
    res.json({ likeCount: result.likeCount, isLiked: result.isLiked })
  } catch (err) {
    next(err)
  }
})

commentsRouter.delete('/comments/:commentId', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const commentId = String(req.params.commentId)
    const userId = req.user!.id

    const postId = await prisma.$transaction(async (tx) => {
      const existing = await tx.comment.findFirst({
        where: { id: commentId, deletedAt: null },
        select: { id: true, postId: true, authorId: true, parentId: true },
      })
      if (!existing) throw new HttpError(404, 'Comment not found', 'NOT_FOUND')
      if (existing.authorId !== userId) {
        throw new HttpError(403, 'You can only delete your own comments', 'FORBIDDEN')
      }

      const updated = await tx.comment.updateMany({
        where: { id: commentId, authorId: userId, deletedAt: null },
        data: { deletedAt: new Date() },
      })

      if (updated.count === 1) {
        await tx.post.updateMany({
          where: { id: existing.postId, commentCount: { gt: 0 } },
          data: { commentCount: { decrement: 1 } },
        })
        if (existing.parentId) {
          await tx.comment.updateMany({
            where: { id: existing.parentId, replyCount: { gt: 0 } },
            data: { replyCount: { decrement: 1 } },
          })
        }
      }
      return existing.postId
    })

    await runPostResponseTask(`comment:delete:invalidate:${commentId}`, () =>
      feedCache.invalidatePostAndFeed(postId),
    )
    res.json({ ok: true })
  } catch (err) {
    next(err)
  }
})
