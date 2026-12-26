import { Prisma } from '@prisma/client'
import { prisma } from '../lib/prisma.js'
import { HttpError, isPrismaErrorCode } from '../lib/errors.js'
import { decodeCursor, encodeCursor } from '../lib/cursor.js'
import { isDisposableEmail, type FraudFlagCode } from '../lib/fraudRules.js'
import {
  buildRedemptionWhatsAppUrl,
  computeNextStreakState,
  DAILY_HABIT_MAP,
  DAILY_HABITS,
  dailyHabitIdempotencyKey,
  dailyStreakIdempotencyKey,
  formatPointsRm,
  generateRedemptionCode,
  getEffectiveCurrentStreak,
  getMalaysiaDateKey,
  getStreakCycleDay,
  pointsToRm,
  REFERRAL_MILESTONES,
  REFERRAL_QUALIFIED_POINTS,
  referralMilestoneIdempotencyKey,
  referralQualifiedIdempotencyKey,
  redemptionRefundIdempotencyKey,
  redemptionSpendIdempotencyKey,
  STARTER_COMPLETE_BONUS_POINTS,
  STARTER_TASKS,
  STARTER_TOTAL_POINTS,
  starterBonusIdempotencyKey,
  starterTaskIdempotencyKey,
  STREAK_CYCLE_POINTS,
  type DailyHabitKey,
  type PointLedgerType,
  type RedemptionStatus,
  type RewardCategory,
  type StarterTaskKey,
} from '../lib/rewardRules.js'
import { createAndPushNotifications } from './notificationService.js'

export interface RewardEarnedSummary {
  pointsAwarded: number
  habitKey?: DailyHabitKey
  habitPoints: number
  streakPoints: number
  starterPoints: number
  currentStreak: number
  cycleDay: number
  pointsBalance: number
}

export interface UserFraudSummary {
  flags: FraudFlagCode[]
  sharedDeviceUserNames: string[]
}

interface LedgerCreditInput {
  delta: number
  type: PointLedgerType
  idempotencyKey: string
  metadata?: Prisma.InputJsonValue
}

/**
 * Atomically inserts idempotent ledger entries (via ON CONFLICT DO NOTHING) and increments
 * the user's pointsBalance by the exact sum of newly created rows.
 * Never aborts the surrounding Postgres transaction on duplicate keys.
 */
async function awardIdempotentCreditsTx(
  tx: Prisma.TransactionClient,
  userId: string,
  entries: LedgerCreditInput[],
): Promise<{ totalDelta: number; insertedKeys: string[] }> {
  let totalDelta = 0
  const insertedKeys: string[] = []

  for (const entry of entries) {
    if (entry.delta === 0) continue
    const result = await tx.pointLedger.createMany({
      data: [
        {
          userId,
          delta: entry.delta,
          type: entry.type,
          idempotencyKey: entry.idempotencyKey,
          metadata: entry.metadata ?? Prisma.JsonNull,
        },
      ],
      skipDuplicates: true,
    })
    if (result.count === 1) {
      totalDelta += entry.delta
      insertedKeys.push(entry.idempotencyKey)
    }
  }

  if (totalDelta !== 0) {
    await tx.user.update({
      where: { id: userId },
      data: { pointsBalance: { increment: totalDelta } },
      select: { id: true },
    })
  }

  return { totalDelta, insertedKeys }
}

/**
 * Evaluates a user's 5 starter tasks from real DB state, credits any unclaimed starter tasks +
 * 5/5 completion bonus, and if the user was referred and meets all 5 qualification criteria,
 * credits the referrer (+100 pts) plus any newly crossed 3/5/10 milestones.
 */
export async function syncUserStarterAndReferralRewards(userId: string): Promise<{
  starterPointsAwarded: number
  referrerPointsAwarded: number
  pointsBalance: number
}> {
  const rows = await prisma.$queryRaw<
    Array<{
      id: string
      referred_by_id: string | null
      points_balance: number
      added_to_home_screen: boolean
      notifications_on: boolean
      created_pet: boolean
      shared_post: boolean
      commented_post: boolean
      liked_post: boolean
    }>
  >`
    SELECT
      u.id,
      u.referred_by_id,
      u.points_balance,
      (u.pwa_installed_at IS NOT NULL) AS added_to_home_screen,
      (u.push_enabled_at IS NOT NULL OR EXISTS (SELECT 1 FROM "push_devices" pd WHERE pd.user_id = u.id)) AS notifications_on,
      EXISTS (SELECT 1 FROM "pets" pt WHERE pt.user_id = u.id) AS created_pet,
      EXISTS (
        SELECT 1
        FROM "posts" p
        WHERE p.author_id = u.id
          AND p.deleted_at IS NULL
      ) AS shared_post,
      EXISTS (
        SELECT 1
        FROM "comments" c
        INNER JOIN "posts" cp ON cp.id = c.post_id
        WHERE c.author_id = u.id
          AND c.deleted_at IS NULL
          AND cp.deleted_at IS NULL
      ) AS commented_post,
      EXISTS (
        SELECT 1
        FROM "post_likes" pl
        INNER JOIN "posts" lp ON lp.id = pl.post_id
        WHERE pl.user_id = u.id
          AND lp.deleted_at IS NULL
      ) AS liked_post
    FROM "users" u
    WHERE u.id = ${userId}
  `

  const state = rows[0]
  if (!state) {
    return { starterPointsAwarded: 0, referrerPointsAwarded: 0, pointsBalance: 0 }
  }

  const completedMap: Record<StarterTaskKey, boolean> = {
    ADD_HOMESCREEN: state.added_to_home_screen,
    ENABLE_NOTIFICATIONS: state.notifications_on,
    CREATE_PET: state.created_pet,
    FIRST_PHOTO_POST: state.shared_post,
    FIRST_LIKE: state.commented_post && state.liked_post,
  }

  const starterCredits: LedgerCreditInput[] = []
  for (const task of STARTER_TASKS) {
    if (completedMap[task.key]) {
      starterCredits.push({
        delta: task.points,
        type: 'ONBOARDING_TASK',
        idempotencyKey: starterTaskIdempotencyKey(userId, task.key),
        metadata: { taskKey: task.key, title: task.title },
      })
    }
  }

  const allFiveComplete = STARTER_TASKS.every((task) => completedMap[task.key])
  if (allFiveComplete && STARTER_COMPLETE_BONUS_POINTS > 0) {
    starterCredits.push({
      delta: STARTER_COMPLETE_BONUS_POINTS,
      type: 'ONBOARDING_BONUS',
      idempotencyKey: starterBonusIdempotencyKey(userId),
      metadata: { reason: 'All 5 starter quests completed' },
    })
  }

  const shouldCreditReferrer = Boolean(state.referred_by_id && allFiveComplete)
  if (starterCredits.length === 0 && !shouldCreditReferrer) {
    return {
      starterPointsAwarded: 0,
      referrerPointsAwarded: 0,
      pointsBalance: state.points_balance,
    }
  }

  return prisma.$transaction(async (tx) => {
    const { totalDelta: starterPointsAwarded } = await awardIdempotentCreditsTx(
      tx,
      userId,
      starterCredits,
    )

    let referrerPointsAwarded = 0
    if (shouldCreditReferrer && state.referred_by_id) {
      const referrerId = state.referred_by_id
      const { totalDelta: refDelta } = await awardIdempotentCreditsTx(tx, referrerId, [
        {
          delta: REFERRAL_QUALIFIED_POINTS,
          type: 'REFERRAL_QUALIFIED',
          idempotencyKey: referralQualifiedIdempotencyKey(userId),
          metadata: { referredUserId: userId },
        },
      ])
      referrerPointsAwarded += refDelta

      const qualifiedCreditedCount = await tx.pointLedger.count({
        where: { userId: referrerId, type: 'REFERRAL_QUALIFIED' },
      })

      const milestoneEntries: LedgerCreditInput[] = REFERRAL_MILESTONES.filter(
        (m) => qualifiedCreditedCount >= m.target,
      ).map((m) => ({
        delta: m.bonusPoints,
        type: 'REFERRAL_MILESTONE' as const,
        idempotencyKey: referralMilestoneIdempotencyKey(referrerId, m.target),
        metadata: { target: m.target, label: m.label },
      }))

      if (milestoneEntries.length > 0) {
        const { totalDelta: milestoneDelta } = await awardIdempotentCreditsTx(
          tx,
          referrerId,
          milestoneEntries,
        )
        referrerPointsAwarded += milestoneDelta
      }
    }

    const updated = await tx.user.findUnique({
      where: { id: userId },
      select: { pointsBalance: true },
    })

    return {
      starterPointsAwarded,
      referrerPointsAwarded,
      pointsBalance: updated?.pointsBalance ?? state.points_balance + starterPointsAwarded,
    }
  })
}

/**
 * Ensures any already-qualified referred users for a referrer (including pre-existing referrals)
 * have been credited once idempotently, plus any newly crossed 3/5/10 milestones.
 */
export async function syncReferrerQualifiedCredits(referrerId: string): Promise<number> {
  const qualifiedRows = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT u.id
    FROM "users" u
    WHERE u.referred_by_id = ${referrerId}
      AND u.pwa_installed_at IS NOT NULL
      AND (u.push_enabled_at IS NOT NULL OR EXISTS (SELECT 1 FROM "push_devices" pd WHERE pd.user_id = u.id))
      AND EXISTS (SELECT 1 FROM "pets" pt WHERE pt.user_id = u.id)
      AND EXISTS (
        SELECT 1
        FROM "posts" p
        WHERE p.author_id = u.id
          AND p.deleted_at IS NULL
      )
      AND EXISTS (
        SELECT 1
        FROM "comments" c
        INNER JOIN "posts" cp ON cp.id = c.post_id
        WHERE c.author_id = u.id
          AND c.deleted_at IS NULL
          AND cp.deleted_at IS NULL
      )
      AND EXISTS (
        SELECT 1
        FROM "post_likes" pl
        INNER JOIN "posts" lp ON lp.id = pl.post_id
        WHERE pl.user_id = u.id
          AND lp.deleted_at IS NULL
      )
      AND NOT EXISTS (
        SELECT 1
        FROM "point_ledger" plg
        WHERE plg.idempotency_key = ('referral_qualified:' || u.id)
      )
  `

  if (qualifiedRows.length === 0) {
    // Still verify milestones in case referrer already has credited referrals missing a milestone
    const creditedCount = await prisma.pointLedger.count({
      where: { userId: referrerId, type: 'REFERRAL_QUALIFIED' },
    })
    if (creditedCount < REFERRAL_MILESTONES[0].target) return 0

    return prisma.$transaction(async (tx) => {
      const milestoneEntries: LedgerCreditInput[] = REFERRAL_MILESTONES.filter(
        (m) => creditedCount >= m.target,
      ).map((m) => ({
        delta: m.bonusPoints,
        type: 'REFERRAL_MILESTONE' as const,
        idempotencyKey: referralMilestoneIdempotencyKey(referrerId, m.target),
        metadata: { target: m.target, label: m.label },
      }))
      const { totalDelta } = await awardIdempotentCreditsTx(tx, referrerId, milestoneEntries)
      return totalDelta
    })
  }

  return prisma.$transaction(async (tx) => {
    const refEntries: LedgerCreditInput[] = qualifiedRows.map((row) => ({
      delta: REFERRAL_QUALIFIED_POINTS,
      type: 'REFERRAL_QUALIFIED',
      idempotencyKey: referralQualifiedIdempotencyKey(row.id),
      metadata: { referredUserId: row.id },
    }))

    const { totalDelta: refDelta } = await awardIdempotentCreditsTx(tx, referrerId, refEntries)

    const totalCredited = await tx.pointLedger.count({
      where: { userId: referrerId, type: 'REFERRAL_QUALIFIED' },
    })

    const milestoneEntries: LedgerCreditInput[] = REFERRAL_MILESTONES.filter(
      (m) => totalCredited >= m.target,
    ).map((m) => ({
      delta: m.bonusPoints,
      type: 'REFERRAL_MILESTONE' as const,
      idempotencyKey: referralMilestoneIdempotencyKey(referrerId, m.target),
      metadata: { target: m.target, label: m.label },
    }))

    const { totalDelta: milestoneDelta } = await awardIdempotentCreditsTx(
      tx,
      referrerId,
      milestoneEntries,
    )

    return refDelta + milestoneDelta
  })
}

/**
 * Records a once-per-MYT-day real PetDesk habit and automatically extends the user's
 * habit-gated 7-day repeating streak inside a single locked transaction.
 */
export async function recordDailyHabitAndStreak(
  userId: string,
  habitKey: DailyHabitKey,
  now: Date = new Date(),
): Promise<RewardEarnedSummary> {
  const habitDef = DAILY_HABIT_MAP[habitKey]
  const todayDateKey = getMalaysiaDateKey(now)

  return prisma.$transaction(async (tx) => {
    const lockedRows = await tx.$queryRaw<
      Array<{
        id: string
        points_balance: number
        current_streak: number
        longest_streak: number
        last_streak_date: string | null
      }>
    >`
      SELECT id, points_balance, current_streak, longest_streak, last_streak_date
      FROM "users"
      WHERE id = ${userId}
      FOR UPDATE
    `

    const userRow = lockedRows[0]
    if (!userRow) {
      return {
        pointsAwarded: 0,
        habitKey,
        habitPoints: 0,
        streakPoints: 0,
        starterPoints: 0,
        currentStreak: 0,
        cycleDay: 0,
        pointsBalance: 0,
      }
    }

    const habitInsert = await tx.pointLedger.createMany({
      data: [
        {
          userId,
          delta: habitDef.points,
          type: 'DAILY_HABIT',
          idempotencyKey: dailyHabitIdempotencyKey(userId, habitKey, todayDateKey),
          metadata: {
            habitKey,
            title: habitDef.title,
            dateKey: todayDateKey,
          },
        },
      ],
      skipDuplicates: true,
    })

    const habitPoints = habitInsert.count === 1 ? habitDef.points : 0

    const streakCalc = computeNextStreakState({
      lastStreakDate: userRow.last_streak_date,
      currentStreak: userRow.current_streak,
      longestStreak: userRow.longest_streak,
      todayDateKey,
    })

    let streakPoints = 0
    if (!streakCalc.alreadyCountedToday && streakCalc.streakPoints > 0) {
      const streakInsert = await tx.pointLedger.createMany({
        data: [
          {
            userId,
            delta: streakCalc.streakPoints,
            type: 'DAILY_STREAK',
            idempotencyKey: dailyStreakIdempotencyKey(userId, todayDateKey),
            metadata: {
              dateKey: todayDateKey,
              streakCount: streakCalc.nextCurrentStreak,
              cycleDay: streakCalc.cycleDay,
            },
          },
        ],
        skipDuplicates: true,
      })
      if (streakInsert.count === 1) {
        streakPoints = streakCalc.streakPoints
      }
    }

    const totalAwarded = habitPoints + streakPoints
    let finalBalance = userRow.points_balance

    if (totalAwarded > 0 || !streakCalc.alreadyCountedToday) {
      const updated = await tx.user.update({
        where: { id: userId },
        data: {
          ...(totalAwarded > 0 ? { pointsBalance: { increment: totalAwarded } } : {}),
          ...(!streakCalc.alreadyCountedToday
            ? {
                currentStreak: streakCalc.nextCurrentStreak,
                longestStreak: streakCalc.nextLongestStreak,
                lastStreakDate: todayDateKey,
              }
            : {}),
        },
        select: { pointsBalance: true },
      })
      finalBalance = updated.pointsBalance
    }

    return {
      pointsAwarded: totalAwarded,
      habitKey,
      habitPoints,
      streakPoints,
      starterPoints: 0,
      currentStreak: streakCalc.nextCurrentStreak,
      cycleDay: streakCalc.cycleDay,
      pointsBalance: finalBalance,
    }
  })
}

/**
 * Computes soft fraud flags (SHARED_PUSH_DEVICE, DISPOSABLE_EMAIL) for a batch of users
 * using a single batched query (zero N+1).
 */
export async function getFraudFlagsForUsers(
  userIds: string[],
): Promise<Map<string, UserFraudSummary>> {
  const uniqueIds = Array.from(new Set(userIds.filter(Boolean)))
  const result = new Map<string, UserFraudSummary>()
  if (uniqueIds.length === 0) return result

  const [users, sharedRows] = await Promise.all([
    prisma.user.findMany({
      where: { id: { in: uniqueIds } },
      select: { id: true, email: true },
    }),
    prisma.$queryRaw<
      Array<{
        user_id: string
        other_display_name: string
      }>
    >`
      SELECT DISTINCT
        s1.user_id,
        u2.display_name AS other_display_name
      FROM "push_device_sightings" s1
      INNER JOIN "push_device_sightings" s2
        ON s1.token = s2.token AND s1.user_id <> s2.user_id
      INNER JOIN "users" u2 ON u2.id = s2.user_id
      WHERE s1.user_id IN (${Prisma.join(uniqueIds)})
    `,
  ])

  const sharedByUser = new Map<string, Set<string>>()
  for (const row of sharedRows) {
    let set = sharedByUser.get(row.user_id)
    if (!set) {
      set = new Set<string>()
      sharedByUser.set(row.user_id, set)
    }
    set.add(row.other_display_name)
  }

  for (const u of users) {
    const flags: FraudFlagCode[] = []
    const sharedNames = Array.from(sharedByUser.get(u.id) ?? [])
    if (sharedNames.length > 0) {
      flags.push('SHARED_PUSH_DEVICE')
    }
    if (isDisposableEmail(u.email)) {
      flags.push('DISPOSABLE_EMAIL')
    }
    result.set(u.id, { flags, sharedDeviceUserNames: sharedNames })
  }

  return result
}

export async function getRewardsOverview(userId: string) {
  // Idempotently catch up any starter quests & existing qualified referrals on load
  await Promise.all([
    syncUserStarterAndReferralRewards(userId),
    syncReferrerQualifiedCredits(userId),
  ])

  const todayDateKey = getMalaysiaDateKey()
  const todayHabitKeys = DAILY_HABITS.map((h) =>
    dailyHabitIdempotencyKey(userId, h.key, todayDateKey),
  )
  const starterKeys = [
    ...STARTER_TASKS.map((t) => starterTaskIdempotencyKey(userId, t.key)),
    starterBonusIdempotencyKey(userId),
  ]
  const milestoneKeys = REFERRAL_MILESTONES.map((m) =>
    referralMilestoneIdempotencyKey(userId, m.target),
  )

  const [
    user,
    creditedLedgerRows,
    qualifiedReferralCount,
    catalogItems,
    myRedemptions,
    recentLedger,
    engagementRows,
  ] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        displayName: true,
        email: true,
        referralCode: true,
        pointsBalance: true,
        currentStreak: true,
        longestStreak: true,
        lastStreakDate: true,
      },
    }),
    prisma.pointLedger.findMany({
      where: {
        userId,
        idempotencyKey: { in: [...todayHabitKeys, ...starterKeys, ...milestoneKeys] },
      },
      select: { idempotencyKey: true },
    }),
    prisma.pointLedger.count({
      where: { userId, type: 'REFERRAL_QUALIFIED' },
    }),
    prisma.rewardItem.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { pointsCost: 'asc' }],
      select: {
        id: true,
        slug: true,
        title: true,
        description: true,
        category: true,
        imageUrl: true,
        pointsCost: true,
        monthlyCap: true,
        stockRemaining: true,
        sortOrder: true,
      },
    }),
    prisma.rewardRedemption.findMany({
      where: { userId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 25,
      select: {
        id: true,
        code: true,
        pointsSpent: true,
        status: true,
        trackingNumber: true,
        adminNote: true,
        createdAt: true,
        reviewedAt: true,
        rewardItem: {
          select: {
            id: true,
            slug: true,
            title: true,
            category: true,
          },
        },
      },
    }),
    prisma.pointLedger.findMany({
      where: { userId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 25,
      select: {
        id: true,
        delta: true,
        type: true,
        metadata: true,
        createdAt: true,
      },
    }),
    prisma.$queryRaw<Array<{ commented_post: boolean; liked_post: boolean }>>`
      SELECT
        EXISTS (
          SELECT 1
          FROM "comments" c
          INNER JOIN "posts" cp ON cp.id = c.post_id
          WHERE c.author_id = ${userId}
            AND c.deleted_at IS NULL
            AND cp.deleted_at IS NULL
        ) AS commented_post,
        EXISTS (
          SELECT 1
          FROM "post_likes" pl
          INNER JOIN "posts" lp ON lp.id = pl.post_id
          WHERE pl.user_id = ${userId}
            AND lp.deleted_at IS NULL
        ) AS liked_post
    `,
  ])

  if (!user) {
    throw new HttpError(404, 'User not found', 'NOT_FOUND')
  }

  const creditedSet = new Set(creditedLedgerRows.map((r) => r.idempotencyKey))
  const engagement = engagementRows[0] ?? { commented_post: false, liked_post: false }

  const starterTasks = STARTER_TASKS.map((t) => {
    const completed = creditedSet.has(starterTaskIdempotencyKey(userId, t.key))
    return {
      key: t.key,
      title: t.title,
      description: t.description,
      points: t.points,
      completed,
      ...(t.key === 'FIRST_LIKE'
        ? {
            subtasks: {
              commented: completed ? true : engagement.commented_post,
              liked: completed ? true : engagement.liked_post,
            },
          }
        : {}),
    }
  })

  const starterCompletedCount = starterTasks.filter((t) => t.completed).length
  const starterBonusAwarded = creditedSet.has(starterBonusIdempotencyKey(userId))

  const dailyHabits = DAILY_HABITS.map((h) => ({
    key: h.key,
    title: h.title,
    description: h.description,
    points: h.points,
    completedToday: creditedSet.has(dailyHabitIdempotencyKey(userId, h.key, todayDateKey)),
  }))

  const effectiveStreak = getEffectiveCurrentStreak({
    lastStreakDate: user.lastStreakDate,
    currentStreak: user.currentStreak,
    todayDateKey,
  })
  const activeToday = user.lastStreakDate === todayDateKey
  const cycleDay = activeToday
    ? getStreakCycleDay(effectiveStreak)
    : effectiveStreak > 0
      ? getStreakCycleDay(effectiveStreak)
      : 0

  const milestones = REFERRAL_MILESTONES.map((m) => ({
    target: m.target,
    bonusPoints: m.bonusPoints,
    label: m.label,
    achieved: creditedSet.has(referralMilestoneIdempotencyKey(userId, m.target)),
  }))

  return {
    pointsBalance: user.pointsBalance,
    rmValue: pointsToRm(user.pointsBalance),
    rmFormatted: formatPointsRm(user.pointsBalance),
    conversionRate: { points: 100, rm: 1.5 },
    todayDateKey,
    streak: {
      currentStreak: effectiveStreak,
      longestStreak: user.longestStreak,
      activeToday,
      cycleDay,
      cycleRewards: [...STREAK_CYCLE_POINTS],
    },
    starterKit: {
      tasks: starterTasks,
      completedCount: starterCompletedCount,
      totalCount: STARTER_TASKS.length,
      bonusPoints: STARTER_COMPLETE_BONUS_POINTS,
      bonusAwarded: starterBonusAwarded,
      totalPossiblePoints: STARTER_TOTAL_POINTS,
    },
    dailyHabits: {
      dateKey: todayDateKey,
      items: dailyHabits,
      completedCount: dailyHabits.filter((h) => h.completedToday).length,
      totalCount: dailyHabits.length,
      maxDailyPoints: dailyHabits.reduce((sum, h) => sum + h.points, 0),
    },
    referralProgress: {
      referralCode: user.referralCode,
      qualifiedCount: qualifiedReferralCount,
      pointsPerQualified: REFERRAL_QUALIFIED_POINTS,
      milestones,
    },
    catalog: catalogItems.map((item) => ({
      ...item,
      rmValue: pointsToRm(item.pointsCost),
      rmFormatted: formatPointsRm(item.pointsCost),
    })),
    redemptions: myRedemptions.map((r) => ({
      id: r.id,
      code: r.code,
      pointsSpent: r.pointsSpent,
      status: r.status,
      trackingNumber: r.trackingNumber,
      adminNote: r.adminNote,
      createdAt: r.createdAt.toISOString(),
      reviewedAt: r.reviewedAt ? r.reviewedAt.toISOString() : null,
      item: r.rewardItem,
      whatsappUrl: buildRedemptionWhatsAppUrl({
        redemptionCode: r.code,
        itemTitle: r.rewardItem.title,
        pointsSpent: r.pointsSpent,
        displayName: user.displayName,
        referralCode: user.referralCode,
        email: user.email,
      }),
    })),
    recentLedger: recentLedger.map((entry) => ({
      id: entry.id,
      delta: entry.delta,
      type: entry.type,
      metadata: entry.metadata,
      createdAt: entry.createdAt.toISOString(),
    })),
  }
}

export async function getUserPointLedger(userId: string, rawCursor?: string, limit = 25) {
  const safeLimit = Math.min(Math.max(Math.floor(limit), 1), 50)
  const cursor = decodeCursor(rawCursor)
  const cursorDate = cursor ? new Date(cursor.createdAt) : null

  const rows = await prisma.pointLedger.findMany({
    where: {
      userId,
      ...(cursor && cursorDate
        ? {
            OR: [
              { createdAt: { lt: cursorDate } },
              { createdAt: cursorDate, id: { lt: cursor.id } },
            ],
          }
        : {}),
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: safeLimit + 1,
    select: {
      id: true,
      delta: true,
      type: true,
      metadata: true,
      createdAt: true,
    },
  })

  const hasMore = rows.length > safeLimit
  const slice = hasMore ? rows.slice(0, safeLimit) : rows
  const last = slice[slice.length - 1]
  const nextCursor = hasMore && last ? encodeCursor(last.createdAt, last.id) : null

  return {
    items: slice.map((r) => ({
      id: r.id,
      delta: r.delta,
      type: r.type,
      metadata: r.metadata,
      createdAt: r.createdAt.toISOString(),
    })),
    nextCursor,
  }
}

/**
 * Atomically deducts user points, decrements monthly gift stock, creates a PENDING
 * RewardRedemption with short code PD-XXXXX, and returns the pre-filled WhatsApp handoff URL.
 */
export async function redeemRewardItem(userId: string, rewardItemId: string) {
  const txResult = await prisma.$transaction(async (tx) => {
    const item = await tx.rewardItem.findUnique({
      where: { id: rewardItemId },
      select: {
        id: true,
        slug: true,
        title: true,
        category: true,
        pointsCost: true,
        stockRemaining: true,
        isActive: true,
      },
    })
    if (!item || !item.isActive) {
      throw new HttpError(404, 'This reward item is no longer available.', 'REWARD_NOT_FOUND')
    }

    const user = await tx.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        displayName: true,
        referralCode: true,
        email: true,
        pointsBalance: true,
      },
    })
    if (!user) {
      throw new HttpError(404, 'User not found', 'NOT_FOUND')
    }
    if (user.pointsBalance < item.pointsCost) {
      throw new HttpError(
        400,
        `You need ${item.pointsCost - user.pointsBalance} more points to redeem this gift.`,
        'INSUFFICIENT_POINTS',
      )
    }

    const stockUpdate = await tx.rewardItem.updateMany({
      where: { id: item.id, isActive: true, stockRemaining: { gt: 0 } },
      data: { stockRemaining: { decrement: 1 } },
    })
    if (stockUpdate.count === 0) {
      throw new HttpError(
        409,
        'This reward is out of monthly stock. Please check back next month or pick another gift.',
        'OUT_OF_STOCK',
      )
    }

    const balanceUpdate = await tx.user.updateMany({
      where: { id: userId, pointsBalance: { gte: item.pointsCost } },
      data: { pointsBalance: { decrement: item.pointsCost } },
    })
    if (balanceUpdate.count === 0) {
      throw new HttpError(400, 'Insufficient points balance.', 'INSUFFICIENT_POINTS')
    }

    let redemption: {
      id: string
      code: string
      pointsSpent: number
      status: string
      createdAt: Date
    } | null = null

    for (let attempt = 0; attempt < 4; attempt += 1) {
      const candidateCode = generateRedemptionCode()
      try {
        redemption = await tx.rewardRedemption.create({
          data: {
            code: candidateCode,
            userId,
            rewardItemId: item.id,
            pointsSpent: item.pointsCost,
            status: 'PENDING',
          },
          select: {
            id: true,
            code: true,
            pointsSpent: true,
            status: true,
            createdAt: true,
          },
        })
        break
      } catch (err) {
        if (isPrismaErrorCode(err, 'P2002') && attempt < 3) {
          continue
        }
        throw err
      }
    }

    if (!redemption) {
      throw new HttpError(500, 'Could not generate redemption code. Please try again.', 'INTERNAL_ERROR')
    }

    await tx.pointLedger.create({
      data: {
        userId,
        delta: -item.pointsCost,
        type: 'REDEMPTION',
        idempotencyKey: redemptionSpendIdempotencyKey(redemption.id),
        metadata: {
          redemptionId: redemption.id,
          code: redemption.code,
          itemId: item.id,
          itemTitle: item.title,
        },
      },
      select: { id: true },
    })

    const [freshUser, freshItem] = await Promise.all([
      tx.user.findUnique({ where: { id: userId }, select: { pointsBalance: true } }),
      tx.rewardItem.findUnique({ where: { id: item.id }, select: { stockRemaining: true } }),
    ])

    return {
      redemption,
      item,
      user,
      pointsBalance: freshUser?.pointsBalance ?? user.pointsBalance - item.pointsCost,
      stockRemaining: freshItem?.stockRemaining ?? Math.max(0, item.stockRemaining - 1),
    }
  })

  const whatsappUrl = buildRedemptionWhatsAppUrl({
    redemptionCode: txResult.redemption.code,
    itemTitle: txResult.item.title,
    pointsSpent: txResult.redemption.pointsSpent,
    displayName: txResult.user.displayName,
    referralCode: txResult.user.referralCode,
    email: txResult.user.email,
  })

  return {
    redemption: {
      id: txResult.redemption.id,
      code: txResult.redemption.code,
      pointsSpent: txResult.redemption.pointsSpent,
      status: txResult.redemption.status,
      trackingNumber: null,
      adminNote: null,
      createdAt: txResult.redemption.createdAt.toISOString(),
      reviewedAt: null,
      item: {
        id: txResult.item.id,
        slug: txResult.item.slug,
        title: txResult.item.title,
        category: txResult.item.category,
      },
      whatsappUrl,
    },
    whatsappUrl,
    pointsBalance: txResult.pointsBalance,
    stockRemaining: txResult.stockRemaining,
  }
}

// ---------------------------------------------------------------------------
// Admin Rewards Operations
// ---------------------------------------------------------------------------

export async function getAdminRewardsOverview() {
  const [items, statusCounts, totalPointsIssuedAgg, redeemedPointsAgg] = await Promise.all([
    prisma.rewardItem.findMany({
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      select: {
        id: true,
        slug: true,
        title: true,
        description: true,
        category: true,
        imageUrl: true,
        pointsCost: true,
        monthlyCap: true,
        stockRemaining: true,
        isActive: true,
        sortOrder: true,
        shopeeReferenceUrl: true,
        createdAt: true,
        updatedAt: true,
      },
    }),
    prisma.rewardRedemption.groupBy({
      by: ['status'],
      _count: { _all: true },
      _sum: { pointsSpent: true },
    }),
    prisma.pointLedger.aggregate({
      where: { delta: { gt: 0 }, type: { not: 'REDEMPTION_REFUND' } },
      _sum: { delta: true },
    }),
    prisma.rewardRedemption.aggregate({
      where: { status: { in: ['PENDING', 'APPROVED', 'SHIPPED'] } },
      _sum: { pointsSpent: true },
    }),
  ])

  const countsByStatus: Record<string, number> = {
    PENDING: 0,
    APPROVED: 0,
    SHIPPED: 0,
    REJECTED: 0,
  }
  for (const row of statusCounts) {
    countsByStatus[row.status] = row._count._all
  }

  const activeRedeemedPoints = redeemedPointsAgg._sum.pointsSpent ?? 0

  return {
    totals: {
      totalPointsIssued: totalPointsIssuedAgg._sum.delta ?? 0,
      activeRedeemedPoints,
      activeRedeemedRm: pointsToRm(activeRedeemedPoints),
      pendingCount: countsByStatus.PENDING,
      approvedCount: countsByStatus.APPROVED,
      shippedCount: countsByStatus.SHIPPED,
      rejectedCount: countsByStatus.REJECTED,
    },
    items: items.map((item) => ({
      ...item,
      rmValue: pointsToRm(item.pointsCost),
      createdAt: item.createdAt.toISOString(),
      updatedAt: item.updatedAt.toISOString(),
    })),
  }
}

export async function createAdminRewardItem(input: {
  slug: string
  title: string
  description: string
  category: RewardCategory
  imageUrl?: string | null
  pointsCost: number
  monthlyCap: number
  stockRemaining?: number
  isActive?: boolean
  sortOrder?: number
  shopeeReferenceUrl?: string | null
}) {
  try {
    const created = await prisma.rewardItem.create({
      data: {
        slug: input.slug.trim().toLowerCase(),
        title: input.title.trim(),
        description: input.description.trim(),
        category: input.category,
        imageUrl: input.imageUrl?.trim() || null,
        pointsCost: input.pointsCost,
        monthlyCap: input.monthlyCap,
        stockRemaining: input.stockRemaining ?? input.monthlyCap,
        isActive: input.isActive ?? true,
        sortOrder: input.sortOrder ?? 10,
        shopeeReferenceUrl: input.shopeeReferenceUrl?.trim() || null,
      },
      select: {
        id: true,
        slug: true,
        title: true,
        description: true,
        category: true,
        imageUrl: true,
        pointsCost: true,
        monthlyCap: true,
        stockRemaining: true,
        isActive: true,
        sortOrder: true,
        shopeeReferenceUrl: true,
        createdAt: true,
        updatedAt: true,
      },
    })
    return {
      ...created,
      rmValue: pointsToRm(created.pointsCost),
      createdAt: created.createdAt.toISOString(),
      updatedAt: created.updatedAt.toISOString(),
    }
  } catch (err) {
    if (isPrismaErrorCode(err, 'P2002')) {
      throw new HttpError(409, 'A reward item with that slug already exists.', 'DUPLICATE_SLUG')
    }
    throw err
  }
}

export async function updateAdminRewardItem(
  itemId: string,
  input: {
    title?: string
    description?: string
    category?: RewardCategory
    imageUrl?: string | null
    pointsCost?: number
    monthlyCap?: number
    stockRemaining?: number
    isActive?: boolean
    sortOrder?: number
    shopeeReferenceUrl?: string | null
  },
) {
  try {
    const updated = await prisma.rewardItem.update({
      where: { id: itemId },
      data: {
        ...(input.title !== undefined ? { title: input.title.trim() } : {}),
        ...(input.description !== undefined ? { description: input.description.trim() } : {}),
        ...(input.category !== undefined ? { category: input.category } : {}),
        ...(input.imageUrl !== undefined ? { imageUrl: input.imageUrl?.trim() || null } : {}),
        ...(input.pointsCost !== undefined ? { pointsCost: input.pointsCost } : {}),
        ...(input.monthlyCap !== undefined ? { monthlyCap: input.monthlyCap } : {}),
        ...(input.stockRemaining !== undefined ? { stockRemaining: input.stockRemaining } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
        ...(input.shopeeReferenceUrl !== undefined
          ? { shopeeReferenceUrl: input.shopeeReferenceUrl?.trim() || null }
          : {}),
      },
      select: {
        id: true,
        slug: true,
        title: true,
        description: true,
        category: true,
        imageUrl: true,
        pointsCost: true,
        monthlyCap: true,
        stockRemaining: true,
        isActive: true,
        sortOrder: true,
        shopeeReferenceUrl: true,
        createdAt: true,
        updatedAt: true,
      },
    })
    return {
      ...updated,
      rmValue: pointsToRm(updated.pointsCost),
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    }
  } catch (err) {
    if (isPrismaErrorCode(err, 'P2025')) {
      throw new HttpError(404, 'Reward item not found', 'NOT_FOUND')
    }
    throw err
  }
}

export async function resetMonthlyRewardStock(): Promise<{ updatedCount: number }> {
  const count = await prisma.$executeRaw`
    UPDATE "reward_items"
    SET "stock_remaining" = "monthly_cap", "updated_at" = NOW()
    WHERE "is_active" = true
  `
  return { updatedCount: Number(count) }
}

export async function getAdminRedemptions(params: {
  status?: RedemptionStatus | 'ALL'
  limit?: number
}) {
  const safeLimit = Math.min(Math.max(Math.floor(params.limit ?? 100), 1), 200)
  const statusFilter = params.status && params.status !== 'ALL' ? params.status : undefined

  const rows = await prisma.rewardRedemption.findMany({
    where: statusFilter ? { status: statusFilter } : undefined,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: safeLimit,
    select: {
      id: true,
      code: true,
      pointsSpent: true,
      status: true,
      trackingNumber: true,
      adminNote: true,
      createdAt: true,
      reviewedAt: true,
      user: {
        select: {
          id: true,
          displayName: true,
          email: true,
          referralCode: true,
          pointsBalance: true,
          currentStreak: true,
        },
      },
      rewardItem: {
        select: {
          id: true,
          slug: true,
          title: true,
          category: true,
          shopeeReferenceUrl: true,
        },
      },
    },
  })

  const fraudMap = await getFraudFlagsForUsers(rows.map((r) => r.user.id))

  return {
    items: rows.map((r) => {
      const fraud = fraudMap.get(r.user.id) ?? { flags: [], sharedDeviceUserNames: [] }
      return {
        id: r.id,
        code: r.code,
        pointsSpent: r.pointsSpent,
        rmValue: pointsToRm(r.pointsSpent),
        status: r.status,
        trackingNumber: r.trackingNumber,
        adminNote: r.adminNote,
        createdAt: r.createdAt.toISOString(),
        reviewedAt: r.reviewedAt ? r.reviewedAt.toISOString() : null,
        user: {
          ...r.user,
          fraudFlags: fraud.flags,
          sharedDeviceUserNames: fraud.sharedDeviceUserNames,
        },
        item: r.rewardItem,
      }
    }),
  }
}

export async function reviewAdminRedemption(
  redemptionId: string,
  input: {
    status: Exclude<RedemptionStatus, 'PENDING'>
    trackingNumber?: string | null
    adminNote?: string | null
  },
) {
  const txResult = await prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<
      Array<{
        id: string
        code: string
        user_id: string
        reward_item_id: string
        points_spent: number
        status: string
      }>
    >`
      SELECT id, code, user_id, reward_item_id, points_spent, status
      FROM "reward_redemptions"
      WHERE id = ${redemptionId}
      FOR UPDATE
    `
    const existing = locked[0]
    if (!existing) {
      throw new HttpError(404, 'Redemption not found', 'NOT_FOUND')
    }

    if (existing.status === 'REJECTED') {
      throw new HttpError(409, 'This redemption was already rejected and refunded.', 'ALREADY_REJECTED')
    }
    if (existing.status === 'SHIPPED' && input.status === 'REJECTED') {
      throw new HttpError(409, 'Cannot reject a redemption that is already shipped.', 'ALREADY_SHIPPED')
    }

    const now = new Date()
    const updated = await tx.rewardRedemption.update({
      where: { id: redemptionId },
      data: {
        status: input.status,
        ...(input.trackingNumber !== undefined
          ? { trackingNumber: input.trackingNumber?.trim() || null }
          : {}),
        ...(input.adminNote !== undefined ? { adminNote: input.adminNote?.trim() || null } : {}),
        reviewedAt: now,
      },
      select: {
        id: true,
        code: true,
        pointsSpent: true,
        status: true,
        trackingNumber: true,
        adminNote: true,
        createdAt: true,
        reviewedAt: true,
        rewardItem: {
          select: { id: true, title: true, monthlyCap: true, stockRemaining: true },
        },
      },
    })

    let refunded = false
    if (input.status === 'REJECTED') {
      const { totalDelta } = await awardIdempotentCreditsTx(tx, existing.user_id, [
        {
          delta: existing.points_spent,
          type: 'REDEMPTION_REFUND',
          idempotencyKey: redemptionRefundIdempotencyKey(existing.id),
          metadata: {
            redemptionId: existing.id,
            code: existing.code,
            reason: input.adminNote?.trim() || 'Rejected by admin',
          },
        },
      ])
      refunded = totalDelta > 0

      if (refunded && updated.rewardItem.stockRemaining < updated.rewardItem.monthlyCap) {
        await tx.rewardItem.updateMany({
          where: {
            id: existing.reward_item_id,
            stockRemaining: { lt: updated.rewardItem.monthlyCap },
          },
          data: { stockRemaining: { increment: 1 } },
        })
      }
    }

    return {
      userId: existing.user_id,
      updated,
      refunded,
    }
  })

  // External push / notification happens strictly AFTER the DB transaction commits
  if (input.status === 'SHIPPED') {
    const trackingSuffix = txResult.updated.trackingNumber
      ? ` Tracking: ${txResult.updated.trackingNumber}`
      : ''
    void createAndPushNotifications([
      {
        userId: txResult.userId,
        type: 'GIFT',
        title: 'Your PetDesk gift is on the way! 🎁',
        body: `${txResult.updated.rewardItem.title} (${txResult.updated.code}) has been fulfilled.${trackingSuffix}`,
        targetUrl: '/rewards?tab=gifts',
      },
    ]).catch(() => {
      // Non-critical notification dispatch
    })
  } else if (input.status === 'REJECTED' && txResult.refunded) {
    void createAndPushNotifications([
      {
        userId: txResult.userId,
        type: 'GIFT',
        title: 'Points refunded for your redemption',
        body: `${txResult.updated.pointsSpent} pts were refunded for ${txResult.updated.rewardItem.title} (${txResult.updated.code}).`,
        targetUrl: '/rewards?tab=gifts',
      },
    ]).catch(() => {
      // Non-critical notification dispatch
    })
  }

  return {
    id: txResult.updated.id,
    code: txResult.updated.code,
    pointsSpent: txResult.updated.pointsSpent,
    status: txResult.updated.status,
    trackingNumber: txResult.updated.trackingNumber,
    adminNote: txResult.updated.adminNote,
    createdAt: txResult.updated.createdAt.toISOString(),
    reviewedAt: txResult.updated.reviewedAt ? txResult.updated.reviewedAt.toISOString() : null,
    refunded: txResult.refunded,
  }
}
