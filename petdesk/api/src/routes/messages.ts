import { Router } from 'express'
import type { Prisma } from '@prisma/client'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { redis } from '../lib/redis.js'
import { requireAuth, type AuthedRequest } from '../middleware/auth.js'
import { decodeCursor, encodeCursor } from '../lib/cursor.js'
import { HttpError, isPrismaErrorCode } from '../lib/errors.js'
import {
  assertDailyDmRequestLimit,
  assertDmPhotoLimit,
  buildDirectKey,
  buildMessagePreview,
  FREE_DAILY_DM_REQUEST_LIMIT,
  FREE_DM_PHOTO_LIMIT,
  getDailyDmRequestLimit,
  getDmPhotoLimit,
  getUtcDayStart,
  MAX_DM_BODY_LENGTH,
  MAX_PENDING_REQUEST_MESSAGES,
  PRO_DAILY_DM_REQUEST_LIMIT,
  PRO_DM_PHOTO_LIMIT,
  type DmMessageKind,
} from '../lib/dmRules.js'
import { dmRealtimeHub } from '../services/dmRealtimeHub.js'
import { pushDirectMessageNotification } from '../services/notificationService.js'

const startDirectSchema = z.object({
  targetUserId: z.string().trim().min(1, 'Recipient is required'),
})

const sendMessageSchema = z
  .object({
    body: z.string().trim().max(MAX_DM_BODY_LENGTH).nullable().optional(),
    petId: z.string().trim().min(1).nullable().optional(),
    images: z
      .array(
        z.object({
          objectKey: z.string().min(1).max(500),
          url: z.string().url().max(1000),
        }),
      )
      .max(PRO_DM_PHOTO_LIMIT)
      .default([]),
  })
  .refine(
    (v) => Boolean(v.body && v.body.length > 0) || v.images.length > 0 || Boolean(v.petId),
    { message: 'Write a message, attach a photo, or select a pet card.' },
  )

const typingSchema = z.object({
  isTyping: z.boolean(),
})

const PEER_USER_SELECT = {
  id: true,
  displayName: true,
  avatarUrl: true,
} as const

const MESSAGE_SELECT = {
  id: true,
  conversationId: true,
  senderId: true,
  kind: true,
  body: true,
  metadata: true,
  createdAt: true,
  sender: { select: PEER_USER_SELECT },
  images: {
    select: {
      id: true,
      objectKey: true,
      url: true,
      sortOrder: true,
    },
    orderBy: { sortOrder: 'asc' as const },
  },
} as const

interface RawMessageRow {
  id: string
  conversationId: string
  senderId: string
  kind: string
  body: string | null
  metadata: Prisma.JsonValue | null
  createdAt: Date
  sender: { id: string; displayName: string; avatarUrl: string | null }
  images: Array<{ id: string; objectKey: string; url: string; sortOrder: number }>
}

function serializeMessage(m: RawMessageRow) {
  return {
    id: m.id,
    conversationId: m.conversationId,
    senderId: m.senderId,
    kind: m.kind as DmMessageKind,
    body: m.body,
    metadata: m.metadata as Record<string, unknown> | null,
    createdAt: m.createdAt.toISOString(),
    sender: m.sender,
    images: m.images,
  }
}

async function checkBurstRateLimit(userId: string): Promise<void> {
  if (!redis) return
  try {
    const key = `dm:rate:${userId}:${Math.floor(Date.now() / 60_000)}`
    const count = await redis.incr(key)
    if (count === 1) {
      await redis.expire(key, 65)
    }
    if (count > 30) {
      throw new HttpError(429, 'You are sending messages too quickly. Please wait a moment.', 'RATE_LIMITED')
    }
  } catch (err) {
    if (err instanceof HttpError) throw err
    // Fail open if Redis is temporarily unreachable
  }
}

async function countDailyRequestsStarted(
  client: Pick<typeof prisma, 'conversationParticipant'>,
  userId: string,
  now: Date = new Date(),
): Promise<number> {
  const dayStart = getUtcDayStart(now)
  // A non-mutual message request created by userId today is a conversation where userId joined today
  // and the peer participant still has or was created with REQUEST status.
  return client.conversationParticipant.count({
    where: {
      joinedAt: { gte: dayStart },
      status: { in: ['REQUEST', 'DECLINED'] },
      userId: { not: userId },
      conversation: {
        participants: {
          some: {
            userId,
            status: 'ACTIVE',
            joinedAt: { gte: dayStart },
          },
        },
      },
    },
  })
}

async function areMutualFollowers(userA: string, userB: string): Promise<boolean> {
  const count = await prisma.follow.count({
    where: {
      OR: [
        { followerId: userA, followingId: userB },
        { followerId: userB, followingId: userA },
      ],
    },
  })
  return count >= 2
}

async function getBlockState(viewerId: string, peerId: string) {
  const blocks = await prisma.userBlock.findMany({
    where: {
      OR: [
        { blockerId: viewerId, blockedId: peerId },
        { blockerId: peerId, blockedId: viewerId },
      ],
    },
    select: { blockerId: true, blockedId: true },
  })
  const isBlockedByMe = blocks.some((b) => b.blockerId === viewerId)
  const isBlockedByPeer = blocks.some((b) => b.blockerId === peerId)
  return { isBlockedByMe, isBlockedByPeer, isBlockedEither: isBlockedByMe || isBlockedByPeer }
}

async function getBlockedUserIdSet(userId: string): Promise<Set<string>> {
  const rows = await prisma.userBlock.findMany({
    where: {
      OR: [{ blockerId: userId }, { blockedId: userId }],
    },
    select: { blockerId: true, blockedId: true },
  })
  const set = new Set<string>()
  for (const row of rows) {
    set.add(row.blockerId === userId ? row.blockedId : row.blockerId)
  }
  return set
}

export const messagesRouter = Router()

// 1. Server-Sent Events (SSE) stream for live delivery & typing indicators
messagesRouter.get('/stream', requireAuth, (req: AuthedRequest, res) => {
  const userId = req.user!.id
  const conversationId =
    typeof req.query.conversationId === 'string' && req.query.conversationId.trim().length > 0
      ? req.query.conversationId.trim()
      : null

  const unsubscribe = dmRealtimeHub.subscribe(userId, res, conversationId)
  req.on('close', () => {
    unsubscribe()
  })
})

// 2. Unread & Request counts for bottom nav badge
messagesRouter.get('/unread-count', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.id
    const blockedSet = await getBlockedUserIdSet(userId)

    const participations = await prisma.conversationParticipant.findMany({
      where: {
        userId,
        status: { in: ['ACTIVE', 'REQUEST'] },
      },
      select: {
        conversationId: true,
        status: true,
        lastReadAt: true,
        conversation: {
          select: {
            lastMessageAt: true,
            lastMessageSenderId: true,
          },
        },
      },
      take: 200,
    })

    if (participations.length === 0) {
      res.json({ unreadCount: 0, requestCount: 0, totalBadgeCount: 0 })
      return
    }

    const convIds = participations.map((p) => p.conversationId)
    const peerRows =
      blockedSet.size > 0
        ? await prisma.conversationParticipant.findMany({
            where: {
              conversationId: { in: convIds },
              userId: { not: userId },
            },
            select: { conversationId: true, userId: true },
          })
        : []
    const blockedConvIds = new Set(
      peerRows.filter((p) => blockedSet.has(p.userId)).map((p) => p.conversationId),
    )

    let unreadCount = 0
    let requestCount = 0
    for (const p of participations) {
      if (blockedConvIds.has(p.conversationId)) continue
      const lastAt = p.conversation.lastMessageAt
      if (!lastAt) continue
      if (p.status === 'REQUEST') {
        requestCount += 1
        continue
      }
      if (
        p.conversation.lastMessageSenderId &&
        p.conversation.lastMessageSenderId !== userId &&
        (!p.lastReadAt || lastAt.getTime() > p.lastReadAt.getTime())
      ) {
        unreadCount += 1
      }
    }

    res.json({
      unreadCount,
      requestCount,
      totalBadgeCount: unreadCount + requestCount,
    })
  } catch (err) {
    next(err)
  }
})

// 3. Plan quota info (Free vs PetDesk Plus)
messagesRouter.get('/quota', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.id
    const plan = req.user!.plan
    const dailyRequestsUsed = await countDailyRequestsStarted(prisma, userId)
    const dailyRequestLimit = getDailyDmRequestLimit(plan)

    res.json({
      plan,
      photoLimit: getDmPhotoLimit(plan),
      freePhotoLimit: FREE_DM_PHOTO_LIMIT,
      plusPhotoLimit: PRO_DM_PHOTO_LIMIT,
      dailyRequestsUsed,
      dailyRequestLimit,
      freeDailyRequestLimit: FREE_DAILY_DM_REQUEST_LIMIT,
      plusDailyRequestLimit: PRO_DAILY_DM_REQUEST_LIMIT,
      canSendNewRequest: dailyRequestsUsed < dailyRequestLimit,
    })
  } catch (err) {
    next(err)
  }
})

// 4. Search pet parents to start a new 1-on-1 DM
messagesRouter.get('/users/search', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.id
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : ''
    const blockedSet = await getBlockedUserIdSet(userId)

    const users = await prisma.user.findMany({
      where: {
        id: {
          notIn: [userId, ...Array.from(blockedSet)],
        },
        ...(q.length > 0
          ? {
              displayName: {
                contains: q,
                mode: 'insensitive',
              },
            }
          : {}),
      },
      select: {
        id: true,
        displayName: true,
        avatarUrl: true,
        bio: true,
      },
      orderBy: [{ lastActiveAt: 'desc' }, { createdAt: 'desc' }],
      take: 20,
    })

    if (users.length === 0) {
      res.json({ items: [] })
      return
    }

    const candidateIds = users.map((u) => u.id)
    const [followingRows, followerRows] = await Promise.all([
      prisma.follow.findMany({
        where: { followerId: userId, followingId: { in: candidateIds } },
        select: { followingId: true },
      }),
      prisma.follow.findMany({
        where: { followerId: { in: candidateIds }, followingId: userId },
        select: { followerId: true },
      }),
    ])

    const followingSet = new Set(followingRows.map((r) => r.followingId))
    const followerSet = new Set(followerRows.map((r) => r.followerId))

    const items = users
      .map((u) => ({
        id: u.id,
        displayName: u.displayName,
        avatarUrl: u.avatarUrl,
        bio: u.bio,
        isMutual: followingSet.has(u.id) && followerSet.has(u.id),
      }))
      .sort((a, b) => Number(b.isMutual) - Number(a.isMutual))

    res.json({ items })
  } catch (err) {
    next(err)
  }
})

// 5. List Inbox or Requests conversations (cursor-paginated)
messagesRouter.get('/conversations', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.id
    const tab = req.query.tab === 'requests' ? 'requests' : 'inbox'
    const statusFilter = tab === 'requests' ? 'REQUEST' : 'ACTIVE'
    const limitRaw = typeof req.query.limit === 'string' ? Number(req.query.limit) : 25
    const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(Math.trunc(limitRaw), 1), 50) : 25
    const cursor = decodeCursor(typeof req.query.cursor === 'string' ? req.query.cursor : undefined)
    const cursorDate = cursor ? new Date(cursor.createdAt) : null

    const blockedSet = await getBlockedUserIdSet(userId)

    const rows = await prisma.conversationParticipant.findMany({
      where: {
        userId,
        status: statusFilter,
        conversation: {
          lastMessageAt: { not: null },
        },
        ...(cursor && cursorDate
          ? {
              OR: [
                { updatedAt: { lt: cursorDate } },
                { updatedAt: cursorDate, conversationId: { lt: cursor.id } },
              ],
            }
          : {}),
      },
      select: {
        conversationId: true,
        status: true,
        lastReadAt: true,
        updatedAt: true,
        conversation: {
          select: {
            id: true,
            lastMessageAt: true,
            lastMessagePreview: true,
            lastMessageSenderId: true,
          },
        },
      },
      orderBy: [{ updatedAt: 'desc' }, { conversationId: 'desc' }],
      take: limit + 1,
    })

    const hasMore = rows.length > limit
    const slice = hasMore ? rows.slice(0, limit) : rows
    const convIds = slice.map((r) => r.conversationId)

    const peerRows =
      convIds.length > 0
        ? await prisma.conversationParticipant.findMany({
            where: {
              conversationId: { in: convIds },
              userId: { not: userId },
            },
            select: {
              conversationId: true,
              userId: true,
              status: true,
              lastReadAt: true,
              user: { select: PEER_USER_SELECT },
            },
          })
        : []

    const peerByConv = new Map(peerRows.map((p) => [p.conversationId, p]))

    const items = slice
      .map((row) => {
        const peer = peerByConv.get(row.conversationId)
        if (!peer || blockedSet.has(peer.userId)) return null
        const lastAt = row.conversation.lastMessageAt
        const hasUnread = Boolean(
          lastAt &&
            row.conversation.lastMessageSenderId &&
            row.conversation.lastMessageSenderId !== userId &&
            (!row.lastReadAt || lastAt.getTime() > row.lastReadAt.getTime()),
        )
        return {
          id: row.conversationId,
          status: row.status,
          peerStatus: peer.status,
          peer: peer.user,
          lastMessageAt: lastAt ? lastAt.toISOString() : null,
          lastMessagePreview: row.conversation.lastMessagePreview,
          lastMessageSenderId: row.conversation.lastMessageSenderId,
          hasUnread,
          otherLastReadAt: peer.lastReadAt ? peer.lastReadAt.toISOString() : null,
        }
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)

    const last = slice[slice.length - 1]
    const nextCursor = hasMore && last ? encodeCursor(last.updatedAt, last.conversationId) : null

    res.json({ items, nextCursor })
  } catch (err) {
    next(err)
  }
})

// 6. Open or create a 1-on-1 direct conversation (deduped via directKey)
messagesRouter.post('/conversations/direct', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = startDirectSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || 'Recipient is required',
        'VALIDATION_ERROR',
      )
    }

    const userId = req.user!.id
    const userPlan = req.user!.plan
    const targetUserId = parsed.data.targetUserId
    const directKey = buildDirectKey(userId, targetUserId)

    const [targetUser, blockState, isMutual] = await Promise.all([
      prisma.user.findUnique({
        where: { id: targetUserId },
        select: PEER_USER_SELECT,
      }),
      getBlockState(userId, targetUserId),
      areMutualFollowers(userId, targetUserId),
    ])

    if (!targetUser) {
      throw new HttpError(404, 'User not found', 'NOT_FOUND')
    }
    if (blockState.isBlockedEither) {
      throw new HttpError(
        403,
        blockState.isBlockedByMe
          ? 'You blocked this user. Unblock them to send messages.'
          : 'You cannot message this user.',
        'USER_BLOCKED',
      )
    }

    const now = new Date()

    const conversation = await prisma.$transaction(async (tx) => {
      const existing = await tx.conversation.findUnique({
        where: { directKey },
        select: {
          id: true,
          lastMessageAt: true,
          lastMessagePreview: true,
          lastMessageSenderId: true,
          participants: {
            select: {
              userId: true,
              status: true,
              lastReadAt: true,
            },
          },
        },
      })

      if (existing) {
        const myPart = existing.participants.find((p) => p.userId === userId)
        const peerPart = existing.participants.find((p) => p.userId === targetUserId)

        // If recipient previously declined but they are now mutuals, reactivate cleanly
        if (peerPart?.status === 'DECLINED' && isMutual) {
          await tx.conversationParticipant.update({
            where: {
              conversationId_userId: { conversationId: existing.id, userId: targetUserId },
            },
            data: { status: 'ACTIVE' },
          })
        }
        if (myPart?.status === 'DECLINED') {
          await tx.conversationParticipant.update({
            where: {
              conversationId_userId: { conversationId: existing.id, userId },
            },
            data: { status: 'ACTIVE' },
          })
        }

        return {
          id: existing.id,
          myStatus: myPart?.status === 'DECLINED' ? 'ACTIVE' : (myPart?.status ?? 'ACTIVE'),
          peerStatus:
            peerPart?.status === 'DECLINED' && isMutual
              ? 'ACTIVE'
              : (peerPart?.status ?? 'ACTIVE'),
          lastMessageAt: existing.lastMessageAt,
          lastMessagePreview: existing.lastMessagePreview,
          lastMessageSenderId: existing.lastMessageSenderId,
          otherLastReadAt: peerPart?.lastReadAt ?? null,
        }
      }

      // New conversation: serialize per-user request quota check if non-mutual
      if (!isMutual) {
        await tx.$queryRaw<Array<{ id: string }>>`
          SELECT id FROM "users" WHERE id = ${userId} FOR UPDATE
        `
        const usedToday = await countDailyRequestsStarted(tx, userId, now)
        assertDailyDmRequestLimit(usedToday, userPlan)
      }

      const recipientStatus = isMutual ? 'ACTIVE' : 'REQUEST'

      try {
        const created = await tx.conversation.create({
          data: {
            directKey,
            participants: {
              create: [
                { userId, status: 'ACTIVE', lastReadAt: now },
                { userId: targetUserId, status: recipientStatus, lastReadAt: null },
              ],
            },
          },
          select: {
            id: true,
            lastMessageAt: true,
            lastMessagePreview: true,
            lastMessageSenderId: true,
          },
        })

        return {
          id: created.id,
          myStatus: 'ACTIVE',
          peerStatus: recipientStatus,
          lastMessageAt: created.lastMessageAt,
          lastMessagePreview: created.lastMessagePreview,
          lastMessageSenderId: created.lastMessageSenderId,
          otherLastReadAt: null as Date | null,
        }
      } catch (err) {
        // Race-safe fallback if both users opened the conversation simultaneously
        if (isPrismaErrorCode(err, 'P2002')) {
          const raced = await tx.conversation.findUniqueOrThrow({
            where: { directKey },
            select: {
              id: true,
              lastMessageAt: true,
              lastMessagePreview: true,
              lastMessageSenderId: true,
            },
          })
          return {
            id: raced.id,
            myStatus: 'ACTIVE',
            peerStatus: recipientStatus,
            lastMessageAt: raced.lastMessageAt,
            lastMessagePreview: raced.lastMessagePreview,
            lastMessageSenderId: raced.lastMessageSenderId,
            otherLastReadAt: null as Date | null,
          }
        }
        throw err
      }
    })

    res.status(200).json({
      conversation: {
        id: conversation.id,
        status: conversation.myStatus,
        peerStatus: conversation.peerStatus,
        peer: targetUser,
        isMutual,
        isBlockedByMe: false,
        isBlockedByPeer: false,
        lastMessageAt: conversation.lastMessageAt ? conversation.lastMessageAt.toISOString() : null,
        lastMessagePreview: conversation.lastMessagePreview,
        lastMessageSenderId: conversation.lastMessageSenderId,
        otherLastReadAt: conversation.otherLastReadAt
          ? conversation.otherLastReadAt.toISOString()
          : null,
      },
    })
  } catch (err) {
    next(err)
  }
})

// 7. Get single conversation header details
messagesRouter.get(
  '/conversations/:conversationId',
  requireAuth,
  async (req: AuthedRequest, res, next) => {
    try {
      const userId = req.user!.id
      const conversationId = String(req.params.conversationId)

      const participants = await prisma.conversationParticipant.findMany({
        where: { conversationId },
        select: {
          userId: true,
          status: true,
          lastReadAt: true,
          user: { select: PEER_USER_SELECT },
        },
      })

      const myPart = participants.find((p) => p.userId === userId)
      const peerPart = participants.find((p) => p.userId !== userId)
      if (!myPart || !peerPart) {
        throw new HttpError(404, 'Conversation not found', 'NOT_FOUND')
      }

      const [blockState, isMutual] = await Promise.all([
        getBlockState(userId, peerPart.userId),
        areMutualFollowers(userId, peerPart.userId),
      ])

      res.json({
        conversation: {
          id: conversationId,
          status: myPart.status,
          peerStatus: peerPart.status,
          peer: peerPart.user,
          isMutual,
          isBlockedByMe: blockState.isBlockedByMe,
          isBlockedByPeer: blockState.isBlockedByPeer,
          otherLastReadAt: peerPart.lastReadAt ? peerPart.lastReadAt.toISOString() : null,
        },
      })
    } catch (err) {
      next(err)
    }
  },
)

// 8. Cursor-paginated chat history (newest first from API; client displays chronologically)
messagesRouter.get(
  '/conversations/:conversationId/messages',
  requireAuth,
  async (req: AuthedRequest, res, next) => {
    try {
      const userId = req.user!.id
      const conversationId = String(req.params.conversationId)
      const limitRaw = typeof req.query.limit === 'string' ? Number(req.query.limit) : 30
      const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(Math.trunc(limitRaw), 1), 60) : 30
      const cursor = decodeCursor(typeof req.query.cursor === 'string' ? req.query.cursor : undefined)
      const cursorDate = cursor ? new Date(cursor.createdAt) : null

      const membership = await prisma.conversationParticipant.findUnique({
        where: { conversationId_userId: { conversationId, userId } },
        select: { status: true },
      })
      if (!membership) {
        throw new HttpError(404, 'Conversation not found', 'NOT_FOUND')
      }

      const rows = await prisma.directMessage.findMany({
        where: {
          conversationId,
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
        select: MESSAGE_SELECT,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: limit + 1,
      })

      const hasMore = rows.length > limit
      const slice = hasMore ? rows.slice(0, limit) : rows
      const last = slice[slice.length - 1]
      const nextCursor = hasMore && last ? encodeCursor(last.createdAt, last.id) : null

      res.json({
        items: slice.map(serializeMessage),
        nextCursor,
      })
    } catch (err) {
      next(err)
    }
  },
)

// 9. Send a message (Text, Photo(s), or 1-Tap Pet Card) + live SSE emit + FCM push
messagesRouter.post(
  '/conversations/:conversationId/messages',
  requireAuth,
  async (req: AuthedRequest, res, next) => {
    try {
      const parsed = sendMessageSchema.safeParse(req.body)
      if (!parsed.success) {
        throw new HttpError(
          400,
          parsed.error.issues[0]?.message || 'Invalid message payload',
          'VALIDATION_ERROR',
        )
      }

      const userId = req.user!.id
      const userPlan = req.user!.plan
      const conversationId = String(req.params.conversationId)
      const { body, petId, images } = parsed.data

      await checkBurstRateLimit(userId)
      assertDmPhotoLimit(images.length, userPlan)

      const participants = await prisma.conversationParticipant.findMany({
        where: { conversationId },
        select: {
          userId: true,
          status: true,
          user: { select: PEER_USER_SELECT },
        },
      })
      const myPart = participants.find((p) => p.userId === userId)
      const peerPart = participants.find((p) => p.userId !== userId)
      if (!myPart || !peerPart) {
        throw new HttpError(404, 'Conversation not found', 'NOT_FOUND')
      }

      const blockState = await getBlockState(userId, peerPart.userId)
      if (blockState.isBlockedEither) {
        throw new HttpError(403, 'You cannot send messages in this conversation.', 'USER_BLOCKED')
      }

      if (myPart.status === 'REQUEST') {
        throw new HttpError(
          400,
          'Accept this message request before replying.',
          'REQUEST_NOT_ACCEPTED',
        )
      }

      if (peerPart.status === 'DECLINED') {
        throw new HttpError(403, 'This user declined your message request.', 'REQUEST_DECLINED')
      }

      // Optional 1-Tap Pet Card snapshot (accessible to owner or co-parent)
      let petCardMetadata: Record<string, unknown> | null = null
      let petCardName: string | null = null
      if (petId) {
        const pet = await prisma.pet.findFirst({
          where: {
            id: petId,
            OR: [{ userId }, { members: { some: { userId } } }],
          },
          select: {
            id: true,
            name: true,
            species: true,
            breed: true,
            birthdate: true,
            avatarUrl: true,
          },
        })
        if (!pet) {
          throw new HttpError(404, 'Pet not found', 'PET_NOT_FOUND')
        }
        petCardName = pet.name
        petCardMetadata = {
          petId: pet.id,
          name: pet.name,
          species: pet.species,
          breed: pet.breed,
          birthdate: pet.birthdate ? pet.birthdate.toISOString().slice(0, 10) : null,
          avatarUrl: pet.avatarUrl,
        }
      }

      const kind: DmMessageKind = petCardMetadata
        ? 'PET_CARD'
        : images.length > 0 && !body
          ? 'IMAGE'
          : 'TEXT'
      const preview = buildMessagePreview({
        kind,
        body,
        imageCount: images.length,
        petName: petCardName,
      })
      const now = new Date()

      const created = await prisma.$transaction(async (tx) => {
        if (peerPart.status === 'REQUEST') {
          const sentCount = await tx.directMessage.count({
            where: { conversationId, senderId: userId, deletedAt: null },
          })
          if (sentCount >= MAX_PENDING_REQUEST_MESSAGES) {
            throw new HttpError(
              403,
              `Wait for ${peerPart.user.displayName} to accept your request before sending more messages.`,
              'REQUEST_PENDING_LIMIT',
            )
          }
        }

        const msg = await tx.directMessage.create({
          data: {
            conversationId,
            senderId: userId,
            kind,
            body: body && body.length > 0 ? body : null,
            metadata: petCardMetadata
              ? (petCardMetadata as Prisma.InputJsonValue)
              : undefined,
            images:
              images.length > 0
                ? {
                    create: images.map((img, idx) => ({
                      objectKey: img.objectKey,
                      url: img.url,
                      sortOrder: idx,
                    })),
                  }
                : undefined,
          },
          select: MESSAGE_SELECT,
        })

        await tx.conversation.update({
          where: { id: conversationId },
          data: {
            lastMessageAt: msg.createdAt,
            lastMessagePreview: preview,
            lastMessageSenderId: userId,
          },
        })

        await tx.conversationParticipant.update({
          where: { conversationId_userId: { conversationId, userId } },
          data: { lastReadAt: now, updatedAt: msg.createdAt },
        })

        await tx.conversationParticipant.update({
          where: { conversationId_userId: { conversationId, userId: peerPart.userId } },
          data: { updatedAt: msg.createdAt },
        })

        return msg
      })

      const serialized = serializeMessage(created)

      // Post-commit real-time SSE emit (both recipient and sender's other tabs)
      const ssePayload = {
        conversationId,
        message: serialized,
        peerStatus: peerPart.status,
      }
      dmRealtimeHub.emitToUser(peerPart.userId, 'message:new', ssePayload)
      dmRealtimeHub.emitToUser(userId, 'message:new', ssePayload)

      // Post-commit FCM push when recipient isn't actively viewing this thread
      if (!dmRealtimeHub.isViewingConversation(peerPart.userId, conversationId)) {
        void pushDirectMessageNotification({
          recipientId: peerPart.userId,
          senderName: created.sender.displayName,
          conversationId,
          messageId: created.id,
          preview,
          isRequest: peerPart.status === 'REQUEST',
        }).catch((err) => {
          if (process.env.NODE_ENV !== 'test') {
            console.warn('[petdesk-api] DM push notification failed:', err)
          }
        })
      }

      res.status(201).json({ message: serialized })
    } catch (err) {
      next(err)
    }
  },
)

// 10. Mark conversation as read + emit read receipt over SSE
messagesRouter.post(
  '/conversations/:conversationId/read',
  requireAuth,
  async (req: AuthedRequest, res, next) => {
    try {
      const userId = req.user!.id
      const conversationId = String(req.params.conversationId)
      const now = new Date()

      const participants = await prisma.conversationParticipant.findMany({
        where: { conversationId },
        select: { userId: true, status: true },
      })
      const myPart = participants.find((p) => p.userId === userId)
      const peerPart = participants.find((p) => p.userId !== userId)
      if (!myPart || !peerPart) {
        throw new HttpError(404, 'Conversation not found', 'NOT_FOUND')
      }

      await prisma.conversationParticipant.update({
        where: { conversationId_userId: { conversationId, userId } },
        data: { lastReadAt: now },
      })

      dmRealtimeHub.emitToUser(peerPart.userId, 'message:read', {
        conversationId,
        readerId: userId,
        readAt: now.toISOString(),
      })

      res.json({ ok: true, readAt: now.toISOString() })
    } catch (err) {
      next(err)
    }
  },
)

// 11. Ephemeral typing indicator via SSE (zero DB writes)
messagesRouter.post(
  '/conversations/:conversationId/typing',
  requireAuth,
  async (req: AuthedRequest, res, next) => {
    try {
      const parsed = typingSchema.safeParse(req.body)
      if (!parsed.success) {
        throw new HttpError(400, 'Invalid typing payload', 'VALIDATION_ERROR')
      }

      const userId = req.user!.id
      const conversationId = String(req.params.conversationId)

      const participants = await prisma.conversationParticipant.findMany({
        where: { conversationId },
        select: { userId: true, status: true },
      })
      const myPart = participants.find((p) => p.userId === userId)
      const peerPart = participants.find((p) => p.userId !== userId)
      if (!myPart || !peerPart) {
        throw new HttpError(404, 'Conversation not found', 'NOT_FOUND')
      }

      if (myPart.status === 'ACTIVE' && peerPart.status === 'ACTIVE') {
        dmRealtimeHub.emitToUser(peerPart.userId, 'typing', {
          conversationId,
          userId,
          isTyping: parsed.data.isTyping,
        })
      }

      res.json({ ok: true })
    } catch (err) {
      next(err)
    }
  },
)

// 12. Accept a pending message request
messagesRouter.post(
  '/conversations/:conversationId/accept',
  requireAuth,
  async (req: AuthedRequest, res, next) => {
    try {
      const userId = req.user!.id
      const conversationId = String(req.params.conversationId)
      const now = new Date()

      const participants = await prisma.conversationParticipant.findMany({
        where: { conversationId },
        select: { userId: true, status: true },
      })
      const myPart = participants.find((p) => p.userId === userId)
      const peerPart = participants.find((p) => p.userId !== userId)
      if (!myPart || !peerPart) {
        throw new HttpError(404, 'Conversation not found', 'NOT_FOUND')
      }

      await prisma.conversationParticipant.update({
        where: { conversationId_userId: { conversationId, userId } },
        data: { status: 'ACTIVE', lastReadAt: now },
      })

      dmRealtimeHub.emitToUser(peerPart.userId, 'request:updated', {
        conversationId,
        action: 'ACCEPTED',
      })

      res.json({ ok: true, status: 'ACTIVE' })
    } catch (err) {
      next(err)
    }
  },
)

// 13. Decline a pending message request
messagesRouter.post(
  '/conversations/:conversationId/decline',
  requireAuth,
  async (req: AuthedRequest, res, next) => {
    try {
      const userId = req.user!.id
      const conversationId = String(req.params.conversationId)

      const participants = await prisma.conversationParticipant.findMany({
        where: { conversationId },
        select: { userId: true, status: true },
      })
      const myPart = participants.find((p) => p.userId === userId)
      const peerPart = participants.find((p) => p.userId !== userId)
      if (!myPart || !peerPart) {
        throw new HttpError(404, 'Conversation not found', 'NOT_FOUND')
      }

      await prisma.conversationParticipant.update({
        where: { conversationId_userId: { conversationId, userId } },
        data: { status: 'DECLINED' },
      })

      dmRealtimeHub.emitToUser(peerPart.userId, 'request:updated', {
        conversationId,
        action: 'DECLINED',
      })

      res.json({ ok: true, status: 'DECLINED' })
    } catch (err) {
      next(err)
    }
  },
)

// 14. Block / Unblock a user
messagesRouter.post(
  '/users/:targetUserId/block',
  requireAuth,
  async (req: AuthedRequest, res, next) => {
    try {
      const userId = req.user!.id
      const targetUserId = String(req.params.targetUserId)
      const directKey = buildDirectKey(userId, targetUserId)

      const affectedConvId = await prisma.$transaction(async (tx) => {
        await tx.userBlock.upsert({
          where: { blockerId_blockedId: { blockerId: userId, blockedId: targetUserId } },
          update: {},
          create: { blockerId: userId, blockedId: targetUserId },
        })

        const conv = await tx.conversation.findUnique({
          where: { directKey },
          select: { id: true },
        })
        if (conv) {
          await tx.conversationParticipant.updateMany({
            where: { conversationId: conv.id, userId, status: 'REQUEST' },
            data: { status: 'DECLINED' },
          })
          return conv.id
        }
        return null
      })

      if (affectedConvId) {
        dmRealtimeHub.emitToUser(targetUserId, 'request:updated', {
          conversationId: affectedConvId,
          action: 'BLOCKED',
        })
      }

      res.json({ ok: true, blocked: true })
    } catch (err) {
      next(err)
    }
  },
)

messagesRouter.delete(
  '/users/:targetUserId/block',
  requireAuth,
  async (req: AuthedRequest, res, next) => {
    try {
      const userId = req.user!.id
      const targetUserId = String(req.params.targetUserId)

      await prisma.userBlock.deleteMany({
        where: { blockerId: userId, blockedId: targetUserId },
      })

      res.json({ ok: true, blocked: false })
    } catch (err) {
      next(err)
    }
  },
)
