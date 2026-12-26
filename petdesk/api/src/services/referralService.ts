import { Prisma } from '@prisma/client'
import { prisma } from '../lib/prisma.js'
import { HttpError } from '../lib/errors.js'
import {
  countCompletedOnboardingTasks,
  deriveReferralPrefix,
  formatReferralCode,
  isReferredUserQualified,
  isValidReferralCodeFormat,
  isWithinReferralApplyWindow,
  normalizeReferralCode,
  REFERRAL_APPLY_WINDOW_HOURS,
  type ClientEnvironment,
  type PushPermissionState,
} from '../lib/referralRules.js'
import type { FraudFlagCode } from '../lib/fraudRules.js'
import { getFraudFlagsForUsers } from './rewardsService.js'

export interface ReferrerSummary {
  id: string
  displayName: string
  referralCode: string
}

export interface MyReferralSummary {
  referralCode: string | null
  referredBy: ReferrerSummary | null
  referredAt: string | null
  canApplyReferral: boolean
  stats: {
    signupsCount: number
    addedToHomeScreenCount: number
    notificationsOnCount: number
    createdPetCount: number
    sharedPostCount: number
    commentedAndLikedCount: number
    qualifiedCount: number
  }
}

export interface MyReferredUserItem {
  id: string
  displayName: string
  avatarUrl: string | null
  createdAt: string
  referredAt: string | null
  addedToHomeScreen: boolean
  notificationsOn: boolean
  createdPet: boolean
  sharedPost: boolean
  commentedPost: boolean
  likedPost: boolean
  commentedAndLikedPost: boolean
  completedTasksCount: number
  isQualified: boolean
}

export interface AdminReferrerRow {
  referrerId: string
  displayName: string
  email: string | null
  referralCode: string | null
  createdAt: string
  signupsCount: number
  addedToHomeScreenCount: number
  notificationsOnCount: number
  createdPetCount: number
  sharedPostCount: number
  commentedPostCount: number
  likedPostCount: number
  commentedAndLikedCount: number
  qualifiedCount: number
  fraudFlags: FraudFlagCode[]
  flaggedReferredCount: number
}

export interface AdminReferralOverview {
  totals: {
    totalReferrers: number
    totalReferredSignups: number
    totalAddedToHomeScreen: number
    totalNotificationsOn: number
    totalCreatedPet: number
    totalSharedPost: number
    totalCommentedAndLiked: number
    totalQualified: number
  }
  items: AdminReferrerRow[]
  totalCount: number
}

export interface AdminReferredUserDetail {
  id: string
  displayName: string
  email: string | null
  createdAt: string
  referredAt: string | null
  pwaInstalledAt: string | null
  pushEnabledAt: string | null
  pushPermission: string | null
  lastClientEnv: string | null
  addedToHomeScreen: boolean
  notificationsOn: boolean
  createdPet: boolean
  sharedPost: boolean
  commentedPost: boolean
  likedPost: boolean
  commentedAndLikedPost: boolean
  completedTasksCount: number
  isQualified: boolean
  fraudFlags: FraudFlagCode[]
  sharedDeviceUserNames: string[]
}

export async function lookupReferralCodePublic(
  rawCode: string,
): Promise<{ code: string; referrerName: string } | null> {
  const code = normalizeReferralCode(rawCode)
  if (!isValidReferralCodeFormat(code)) return null

  const row = await prisma.user.findUnique({
    where: { referralCode: code },
    select: { referralCode: true, displayName: true },
  })
  if (!row || !row.referralCode) return null
  return { code: row.referralCode, referrerName: row.displayName }
}

/**
 * Generates (or returns existing) unique referral code for a user using a row lock
 * and PostgreSQL sequence starting at 100.
 */
export async function generateUserReferralCode(userId: string): Promise<{
  referralCode: string
  created: boolean
}> {
  return prisma.$transaction(async (tx) => {
    const lockedRows = await tx.$queryRaw<
      Array<{ id: string; display_name: string; email: string | null; referral_code: string | null }>
    >`
      SELECT id, display_name, email, referral_code
      FROM "users"
      WHERE id = ${userId}
      FOR UPDATE
    `
    const userRow = lockedRows[0]
    if (!userRow) {
      throw new HttpError(404, 'User not found', 'NOT_FOUND')
    }
    if (userRow.referral_code) {
      return { referralCode: userRow.referral_code, created: false }
    }

    const prefix = deriveReferralPrefix(userRow.display_name, userRow.email)
    const seqRows = await tx.$queryRaw<Array<{ seq: bigint }>>`
      SELECT nextval('referral_code_seq')::bigint AS seq
    `
    const seqNum = Number(seqRows[0]?.seq ?? 100n)
    const code = formatReferralCode(prefix, seqNum)

    await tx.user.update({
      where: { id: userId },
      data: { referralCode: code },
      select: { id: true },
    })

    return { referralCode: code, created: true }
  })
}

/**
 * Applies a referral code once for a signed-in user.
 * Locks the caller row to prevent race-condition overwrites, blocks self-referrals,
 * and rejects once a referrer is already linked.
 */
export async function applyReferralCode(
  userId: string,
  rawCode: string,
): Promise<{ referredBy: ReferrerSummary; referredAt: string }> {
  const code = normalizeReferralCode(rawCode)
  if (!isValidReferralCodeFormat(code)) {
    throw new HttpError(400, 'Please enter a valid referral code.', 'INVALID_REFERRAL_CODE')
  }

  return prisma.$transaction(async (tx) => {
    const callerRows = await tx.$queryRaw<
      Array<{ id: string; referred_by_id: string | null; created_at: Date }>
    >`
      SELECT id, referred_by_id, created_at
      FROM "users"
      WHERE id = ${userId}
      FOR UPDATE
    `
    const caller = callerRows[0]
    if (!caller) {
      throw new HttpError(404, 'User not found', 'NOT_FOUND')
    }
    if (caller.referred_by_id) {
      throw new HttpError(
        409,
        'A referral code has already been applied to your account.',
        'REFERRAL_ALREADY_SET',
      )
    }

    const now = new Date()
    if (!isWithinReferralApplyWindow(caller.created_at, now)) {
      throw new HttpError(
        403,
        `Referral codes can only be applied to new accounts within ${REFERRAL_APPLY_WINDOW_HOURS} hours of sign-up.`,
        'REFERRAL_WINDOW_EXPIRED',
      )
    }

    const referrer = await tx.user.findUnique({
      where: { referralCode: code },
      select: { id: true, displayName: true, referralCode: true },
    })
    if (!referrer || !referrer.referralCode) {
      throw new HttpError(404, 'Referral code not found. Please double-check and try again.', 'REFERRAL_CODE_NOT_FOUND')
    }
    if (referrer.id === userId) {
      throw new HttpError(400, 'You cannot apply your own referral code.', 'SELF_REFERRAL')
    }

    await tx.user.update({
      where: { id: userId },
      data: {
        referredById: referrer.id,
        referredAt: now,
      },
      select: { id: true },
    })

    return {
      referredBy: {
        id: referrer.id,
        displayName: referrer.displayName,
        referralCode: referrer.referralCode,
      },
      referredAt: now.toISOString(),
    }
  })
}

/**
 * Best-effort referral attribution during auth sync (from /r/CODE or /?ref=CODE).
 * Never throws so sign-in succeeds even if the code is invalid, self-owned, or already set.
 */
export async function tryAutoApplyPendingReferral(
  userId: string,
  rawCode: string | null | undefined,
): Promise<boolean> {
  const code = normalizeReferralCode(rawCode)
  if (!isValidReferralCodeFormat(code)) return false
  try {
    await applyReferralCode(userId, code)
    return true
  } catch (err) {
    if (
      err instanceof HttpError &&
      (err.code === 'REFERRAL_ALREADY_SET' ||
        err.code === 'REFERRAL_WINDOW_EXPIRED' ||
        err.code === 'REFERRAL_CODE_NOT_FOUND' ||
        err.code === 'SELF_REFERRAL' ||
        err.code === 'INVALID_REFERRAL_CODE')
    ) {
      return false
    }
    throw err
  }
}

export interface ClientStatusInput {
  isStandalone?: boolean
  clientEnv?: ClientEnvironment
  pushPermission?: PushPermissionState
}

/**
 * Records PWA standalone install timestamp (set once) and latest client/push status.
 */
export async function recordUserClientStatus(
  userId: string,
  input: ClientStatusInput,
): Promise<{
  pwaInstalledAt: string | null
  pushEnabledAt: string | null
  pushPermission: string | null
  lastClientEnv: string | null
}> {
  const now = new Date()

  const updated = await prisma.$transaction(async (tx) => {
    if (input.isStandalone === true) {
      await tx.user.updateMany({
        where: { id: userId, pwaInstalledAt: null },
        data: { pwaInstalledAt: now },
      })
    }

    if (input.pushPermission === 'granted') {
      await tx.user.updateMany({
        where: { id: userId, pushEnabledAt: null },
        data: { pushEnabledAt: now },
      })
    }

    if (input.clientEnv !== undefined || input.pushPermission !== undefined) {
      await tx.user.update({
        where: { id: userId },
        data: {
          ...(input.clientEnv !== undefined ? { lastClientEnv: input.clientEnv } : {}),
          ...(input.pushPermission !== undefined ? { pushPermission: input.pushPermission } : {}),
        },
        select: { id: true },
      })
    }

    return tx.user.findUnique({
      where: { id: userId },
      select: {
        pwaInstalledAt: true,
        pushEnabledAt: true,
        pushPermission: true,
        lastClientEnv: true,
      },
    })
  })

  return {
    pwaInstalledAt: updated?.pwaInstalledAt ? updated.pwaInstalledAt.toISOString() : null,
    pushEnabledAt: updated?.pushEnabledAt ? updated.pushEnabledAt.toISOString() : null,
    pushPermission: updated?.pushPermission ?? null,
    lastClientEnv: updated?.lastClientEnv ?? null,
  }
}

export async function getMyReferralSummary(userId: string): Promise<MyReferralSummary> {
  const [userRow, statRows] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        referralCode: true,
        referredById: true,
        referredAt: true,
        createdAt: true,
        referredBy: {
          select: {
            id: true,
            displayName: true,
            referralCode: true,
          },
        },
      },
    }),
    prisma.$queryRaw<
      Array<{
        signups_count: number
        added_to_home_screen_count: number
        notifications_on_count: number
        created_pet_count: number
        shared_post_count: number
        commented_and_liked_count: number
        qualified_count: number
      }>
    >`
      WITH referred_flags AS (
        SELECT
          u.id,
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
        WHERE u.referred_by_id = ${userId}
      )
      SELECT
        COUNT(*)::int AS signups_count,
        COUNT(*) FILTER (WHERE added_to_home_screen)::int AS added_to_home_screen_count,
        COUNT(*) FILTER (WHERE notifications_on)::int AS notifications_on_count,
        COUNT(*) FILTER (WHERE created_pet)::int AS created_pet_count,
        COUNT(*) FILTER (WHERE shared_post)::int AS shared_post_count,
        COUNT(*) FILTER (WHERE commented_post AND liked_post)::int AS commented_and_liked_count,
        COUNT(*) FILTER (
          WHERE added_to_home_screen AND notifications_on AND created_pet AND shared_post AND commented_post AND liked_post
        )::int AS qualified_count
      FROM referred_flags
    `,
  ])

  if (!userRow) {
    throw new HttpError(404, 'User not found', 'NOT_FOUND')
  }

  const stats = statRows[0] ?? {
    signups_count: 0,
    added_to_home_screen_count: 0,
    notifications_on_count: 0,
    created_pet_count: 0,
    shared_post_count: 0,
    commented_and_liked_count: 0,
    qualified_count: 0,
  }

  return {
    referralCode: userRow.referralCode,
    referredBy:
      userRow.referredBy && userRow.referredBy.referralCode
        ? {
            id: userRow.referredBy.id,
            displayName: userRow.referredBy.displayName,
            referralCode: userRow.referredBy.referralCode,
          }
        : null,
    referredAt: userRow.referredAt ? userRow.referredAt.toISOString() : null,
    canApplyReferral:
      !userRow.referredById && isWithinReferralApplyWindow(userRow.createdAt),
    stats: {
      signupsCount: stats.signups_count,
      addedToHomeScreenCount: stats.added_to_home_screen_count,
      notificationsOnCount: stats.notifications_on_count,
      createdPetCount: stats.created_pet_count,
      sharedPostCount: stats.shared_post_count,
      commentedAndLikedCount: stats.commented_and_liked_count,
      qualifiedCount: stats.qualified_count,
    },
  }
}

/**
 * Returns only the authenticated promoter's own referred users and their live milestone progress.
 * Scoped strictly to `referred_by_id = userId` and omits sensitive PII like email addresses.
 */
export async function getMyReferredUsers(
  userId: string,
  limit = 100,
): Promise<{ users: MyReferredUserItem[] }> {
  const safeLimit = Math.min(Math.max(Math.floor(limit), 1), 200)

  const rows = await prisma.$queryRaw<
    Array<{
      id: string
      display_name: string
      avatar_url: string | null
      created_at: Date
      referred_at: Date | null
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
      u.display_name,
      u.avatar_url,
      u.created_at,
      u.referred_at,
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
    WHERE u.referred_by_id = ${userId}
    ORDER BY u.created_at DESC, u.id DESC
    LIMIT ${safeLimit}
  `

  return {
    users: rows.map((row) => {
      const flags = {
        addedToHomeScreen: row.added_to_home_screen,
        notificationsOn: row.notifications_on,
        createdPet: row.created_pet,
        sharedPost: row.shared_post,
        commentedPost: row.commented_post,
        likedPost: row.liked_post,
      }
      return {
        id: row.id,
        displayName: row.display_name,
        avatarUrl: row.avatar_url,
        createdAt: row.created_at.toISOString(),
        referredAt: row.referred_at ? row.referred_at.toISOString() : null,
        ...flags,
        commentedAndLikedPost: row.commented_post && row.liked_post,
        completedTasksCount: countCompletedOnboardingTasks(flags),
        isQualified: isReferredUserQualified(flags),
      }
    }),
  }
}

export async function getAdminReferralStats(params: {
  q?: string
  onlyWithReferrals?: boolean
  limit?: number
  offset?: number
}): Promise<AdminReferralOverview> {
  const q = params.q?.trim() || ''
  const onlyWithReferrals = params.onlyWithReferrals ?? false
  const limit = Math.min(Math.max(params.limit ?? 50, 1), 200)
  const offset = Math.max(params.offset ?? 0, 0)

  const likePattern = `%${q}%`
  const searchFilter = q
    ? Prisma.sql`AND (
        r.display_name ILIKE ${likePattern}
        OR COALESCE(r.email, '') ILIKE ${likePattern}
        OR COALESCE(r.referral_code, '') ILIKE ${likePattern}
      )`
    : Prisma.empty

  const havingSignupsFilter = onlyWithReferrals
    ? Prisma.sql`AND COALESCE(agg.signups_count, 0) > 0`
    : Prisma.sql`AND (r.referral_code IS NOT NULL OR COALESCE(agg.signups_count, 0) > 0)`

  const [totalsRows, countRows, rows] = await Promise.all([
    prisma.$queryRaw<
      Array<{
        total_referrers: number
        total_referred_signups: number
        total_added_to_home_screen: number
        total_notifications_on: number
        total_created_pet: number
        total_shared_post: number
        total_commented_and_liked: number
        total_qualified: number
      }>
    >`
      WITH referred_flags AS (
        SELECT
          u.id,
          u.referred_by_id,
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
        WHERE u.referred_by_id IS NOT NULL
      )
      SELECT
        (SELECT COUNT(*)::int FROM "users" WHERE referral_code IS NOT NULL) AS total_referrers,
        COUNT(*)::int AS total_referred_signups,
        COUNT(*) FILTER (WHERE added_to_home_screen)::int AS total_added_to_home_screen,
        COUNT(*) FILTER (WHERE notifications_on)::int AS total_notifications_on,
        COUNT(*) FILTER (WHERE created_pet)::int AS total_created_pet,
        COUNT(*) FILTER (WHERE shared_post)::int AS total_shared_post,
        COUNT(*) FILTER (WHERE commented_post AND liked_post)::int AS total_commented_and_liked,
        COUNT(*) FILTER (
          WHERE added_to_home_screen AND notifications_on AND created_pet AND shared_post AND commented_post AND liked_post
        )::int AS total_qualified
      FROM referred_flags
    `,
    prisma.$queryRaw<Array<{ total_count: number }>>`
      WITH agg AS (
        SELECT referred_by_id, COUNT(*)::int AS signups_count
        FROM "users"
        WHERE referred_by_id IS NOT NULL
        GROUP BY referred_by_id
      )
      SELECT COUNT(*)::int AS total_count
      FROM "users" r
      LEFT JOIN agg ON agg.referred_by_id = r.id
      WHERE 1 = 1
      ${havingSignupsFilter}
      ${searchFilter}
    `,
    prisma.$queryRaw<
      Array<{
        referrer_id: string
        display_name: string
        email: string | null
        referral_code: string | null
        created_at: Date
        signups_count: number
        added_to_home_screen_count: number
        notifications_on_count: number
        created_pet_count: number
        shared_post_count: number
        commented_post_count: number
        liked_post_count: number
        commented_and_liked_count: number
        qualified_count: number
      }>
    >`
      WITH referred_flags AS (
        SELECT
          u.id,
          u.referred_by_id,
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
        WHERE u.referred_by_id IS NOT NULL
      ),
      agg AS (
        SELECT
          referred_by_id,
          COUNT(*)::int AS signups_count,
          COUNT(*) FILTER (WHERE added_to_home_screen)::int AS added_to_home_screen_count,
          COUNT(*) FILTER (WHERE notifications_on)::int AS notifications_on_count,
          COUNT(*) FILTER (WHERE created_pet)::int AS created_pet_count,
          COUNT(*) FILTER (WHERE shared_post)::int AS shared_post_count,
          COUNT(*) FILTER (WHERE commented_post)::int AS commented_post_count,
          COUNT(*) FILTER (WHERE liked_post)::int AS liked_post_count,
          COUNT(*) FILTER (WHERE commented_post AND liked_post)::int AS commented_and_liked_count,
          COUNT(*) FILTER (
            WHERE added_to_home_screen AND notifications_on AND created_pet AND shared_post AND commented_post AND liked_post
          )::int AS qualified_count
        FROM referred_flags
        GROUP BY referred_by_id
      )
      SELECT
        r.id AS referrer_id,
        r.display_name,
        r.email,
        r.referral_code,
        r.created_at,
        COALESCE(agg.signups_count, 0)::int AS signups_count,
        COALESCE(agg.added_to_home_screen_count, 0)::int AS added_to_home_screen_count,
        COALESCE(agg.notifications_on_count, 0)::int AS notifications_on_count,
        COALESCE(agg.created_pet_count, 0)::int AS created_pet_count,
        COALESCE(agg.shared_post_count, 0)::int AS shared_post_count,
        COALESCE(agg.commented_post_count, 0)::int AS commented_post_count,
        COALESCE(agg.liked_post_count, 0)::int AS liked_post_count,
        COALESCE(agg.commented_and_liked_count, 0)::int AS commented_and_liked_count,
        COALESCE(agg.qualified_count, 0)::int AS qualified_count
      FROM "users" r
      LEFT JOIN agg ON agg.referred_by_id = r.id
      WHERE 1 = 1
      ${havingSignupsFilter}
      ${searchFilter}
      ORDER BY
        COALESCE(agg.qualified_count, 0) DESC,
        COALESCE(agg.signups_count, 0) DESC,
        r.created_at DESC
      LIMIT ${limit}
      OFFSET ${offset}
    `,
  ])

  const referrerIds = rows.map((r) => r.referrer_id)
  const referredMembers =
    referrerIds.length > 0
      ? await prisma.user.findMany({
          where: { referredById: { in: referrerIds } },
          select: { id: true, referredById: true },
        })
      : []

  const fraudMap = await getFraudFlagsForUsers([
    ...referrerIds,
    ...referredMembers.map((m) => m.id),
  ])

  const flaggedReferredByReferrer = new Map<string, number>()
  for (const member of referredMembers) {
    if (!member.referredById) continue
    const flags = fraudMap.get(member.id)?.flags ?? []
    if (flags.length > 0) {
      flaggedReferredByReferrer.set(
        member.referredById,
        (flaggedReferredByReferrer.get(member.referredById) ?? 0) + 1,
      )
    }
  }

  const totals = totalsRows[0] ?? {
    total_referrers: 0,
    total_referred_signups: 0,
    total_added_to_home_screen: 0,
    total_notifications_on: 0,
    total_created_pet: 0,
    total_shared_post: 0,
    total_commented_and_liked: 0,
    total_qualified: 0,
  }

  return {
    totals: {
      totalReferrers: totals.total_referrers,
      totalReferredSignups: totals.total_referred_signups,
      totalAddedToHomeScreen: totals.total_added_to_home_screen,
      totalNotificationsOn: totals.total_notifications_on,
      totalCreatedPet: totals.total_created_pet,
      totalSharedPost: totals.total_shared_post,
      totalCommentedAndLiked: totals.total_commented_and_liked,
      totalQualified: totals.total_qualified,
    },
    items: rows.map((row) => ({
      referrerId: row.referrer_id,
      displayName: row.display_name,
      email: row.email,
      referralCode: row.referral_code,
      createdAt: row.created_at.toISOString(),
      signupsCount: row.signups_count,
      addedToHomeScreenCount: row.added_to_home_screen_count,
      notificationsOnCount: row.notifications_on_count,
      createdPetCount: row.created_pet_count,
      sharedPostCount: row.shared_post_count,
      commentedPostCount: row.commented_post_count,
      likedPostCount: row.liked_post_count,
      commentedAndLikedCount: row.commented_and_liked_count,
      qualifiedCount: row.qualified_count,
      fraudFlags: fraudMap.get(row.referrer_id)?.flags ?? [],
      flaggedReferredCount: flaggedReferredByReferrer.get(row.referrer_id) ?? 0,
    })),
    totalCount: countRows[0]?.total_count ?? 0,
  }
}

export async function getAdminReferrerUsers(referrerId: string): Promise<{
  referrer: {
    id: string
    displayName: string
    email: string | null
    referralCode: string | null
  }
  users: AdminReferredUserDetail[]
}> {
  const referrer = await prisma.user.findUnique({
    where: { id: referrerId },
    select: {
      id: true,
      displayName: true,
      email: true,
      referralCode: true,
    },
  })
  if (!referrer) {
    throw new HttpError(404, 'Referrer not found', 'NOT_FOUND')
  }

  const rows = await prisma.$queryRaw<
    Array<{
      id: string
      display_name: string
      email: string | null
      created_at: Date
      referred_at: Date | null
      pwa_installed_at: Date | null
      push_enabled_at: Date | null
      push_permission: string | null
      last_client_env: string | null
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
      u.display_name,
      u.email,
      u.created_at,
      u.referred_at,
      u.pwa_installed_at,
      u.push_enabled_at,
      u.push_permission,
      u.last_client_env,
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
    WHERE u.referred_by_id = ${referrerId}
    ORDER BY COALESCE(u.referred_at, u.created_at) DESC, u.id DESC
    LIMIT 500
  `

  const fraudMap = await getFraudFlagsForUsers(rows.map((r) => r.id))

  return {
    referrer,
    users: rows.map((row) => {
      const fraud = fraudMap.get(row.id) ?? { flags: [], sharedDeviceUserNames: [] }
      const flags = {
        addedToHomeScreen: row.added_to_home_screen,
        notificationsOn: row.notifications_on,
        createdPet: row.created_pet,
        sharedPost: row.shared_post,
        commentedPost: row.commented_post,
        likedPost: row.liked_post,
      }
      return {
        id: row.id,
        displayName: row.display_name,
        email: row.email,
        createdAt: row.created_at.toISOString(),
        referredAt: row.referred_at ? row.referred_at.toISOString() : null,
        pwaInstalledAt: row.pwa_installed_at ? row.pwa_installed_at.toISOString() : null,
        pushEnabledAt: row.push_enabled_at ? row.push_enabled_at.toISOString() : null,
        pushPermission: row.push_permission,
        lastClientEnv: row.last_client_env,
        ...flags,
        commentedAndLikedPost: row.commented_post && row.liked_post,
        completedTasksCount: countCompletedOnboardingTasks(flags),
        isQualified: isReferredUserQualified(flags),
        fraudFlags: fraud.flags,
        sharedDeviceUserNames: fraud.sharedDeviceUserNames,
      }
    }),
  }
}
