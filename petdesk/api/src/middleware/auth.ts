import type { NextFunction, Request, Response } from 'express'
import { prisma } from '../lib/prisma.js'
import { HttpError, isPrismaErrorCode } from '../lib/errors.js'
import { isFirebaseAdminConfigured, verifyFirebaseIdToken, type VerifiedIdentity } from '../lib/firebaseAdmin.js'
import { buildWelcomeNotification, isAdminEmail } from '../lib/notificationRules.js'
import { createAndPushNotifications } from '../services/notificationService.js'
import type { UserPreferencesPatch } from '../lib/userPreferences.js'
import { resolveActivePlan } from '../lib/billingRules.js'

export interface AuthedUser {
  id: string
  firebaseUid: string
  email: string | null
  displayName: string
  avatarUrl: string | null
  bio: string | null
  postsCount: number
  followersCount: number
  followingCount: number
  plan: string
  planInterval: string | null
  planExpiresAt: string | null
  locale: string
  theme: string
  referralCode: string | null
  referredById: string | null
  pointsBalance: number
  currentStreak: number
  longestStreak: number
  lastStreakDate: string | null
  isAdmin: boolean
}

export interface AuthedRequest extends Request {
  user?: AuthedUser
  identity?: VerifiedIdentity
  isApiKeyAdmin?: boolean
}

export const USER_SELECT = {
  id: true,
  firebaseUid: true,
  email: true,
  displayName: true,
  avatarUrl: true,
  bio: true,
  postsCount: true,
  followersCount: true,
  followingCount: true,
  plan: true,
  planInterval: true,
  planExpiresAt: true,
  locale: true,
  theme: true,
  referralCode: true,
  referredById: true,
  pointsBalance: true,
  currentStreak: true,
  longestStreak: true,
  lastStreakDate: true,
} as const

export function toAuthedUser(
  row: {
    id: string
    firebaseUid: string
    email: string | null
    displayName: string
    avatarUrl: string | null
    bio: string | null
    postsCount: number
    followersCount: number
    followingCount: number
    plan: string
    planInterval?: string | null
    planExpiresAt?: Date | null
    locale: string
    theme: string
    referralCode: string | null
    referredById: string | null
    pointsBalance: number
    currentStreak: number
    longestStreak: number
    lastStreakDate: string | null
  },
  isAdmin: boolean,
): AuthedUser {
  const activePlan = resolveActivePlan(row.plan, row.planExpiresAt ?? null)
  const isPlus = activePlan === 'PLUS'
  return {
    ...row,
    plan: activePlan,
    planInterval: isPlus ? (row.planInterval ?? null) : null,
    planExpiresAt:
      isPlus && row.planExpiresAt ? row.planExpiresAt.toISOString() : null,
    isAdmin,
  }
}

// Throttle lastActiveAt updates in-memory (at most once per 5 mins per user)
const LAST_ACTIVE_TOUCH_TTL_MS = 5 * 60 * 1000
const lastActiveTouchCache = new Map<string, number>()

function touchUserLastActive(userId: string): void {
  const now = Date.now()
  const prev = lastActiveTouchCache.get(userId) ?? 0
  if (now - prev < LAST_ACTIVE_TOUCH_TTL_MS) return
  lastActiveTouchCache.set(userId, now)

  if (lastActiveTouchCache.size > 5000) {
    lastActiveTouchCache.clear()
    lastActiveTouchCache.set(userId, now)
  }

  void prisma.user
    .update({
      where: { id: userId },
      data: { lastActiveAt: new Date(now) },
      select: { id: true },
    })
    .catch(() => {
      // Non-critical activity timestamp update
    })
}

export function resolveIsAdmin(req: Request, email: string | null): boolean {
  if (isAdminEmail(email)) return true
  const allowDevBypass =
    process.env.DEV_AUTH_BYPASS === 'true' && process.env.NODE_ENV !== 'production'
  if (allowDevBypass && req.header('x-dev-admin')?.trim().toLowerCase() === 'true') {
    return true
  }
  return false
}

export async function extractVerifiedIdentity(req: Request): Promise<VerifiedIdentity> {
  const authHeader = req.header('authorization')
  const bearerToken =
    authHeader && authHeader.toLowerCase().startsWith('bearer ')
      ? authHeader.slice(7).trim()
      : null

  const allowDevBypass =
    process.env.DEV_AUTH_BYPASS === 'true' && process.env.NODE_ENV !== 'production'

  const devUid = req.header('x-dev-firebase-uid')?.trim()
  if (allowDevBypass && devUid) {
    const devEmail = req.header('x-dev-email')?.trim() || `${devUid}@petdesk.local`
    const devName = req.header('x-dev-name')?.trim() || 'Pet Parent'
    const devAvatar = req.header('x-dev-avatar')?.trim() || null
    return {
      firebaseUid: devUid,
      email: devEmail,
      displayName: devName,
      avatarUrl: devAvatar,
    }
  }

  if (!bearerToken) {
    throw new HttpError(401, 'Missing Authorization Bearer token', 'UNAUTHORIZED')
  }

  if (!isFirebaseAdminConfigured()) {
    throw new HttpError(
      503,
      'Firebase Admin is not configured on this server (or enable DEV_AUTH_BYPASS in local dev).',
      'AUTH_NOT_CONFIGURED',
    )
  }

  try {
    return await verifyFirebaseIdToken(bearerToken)
  } catch (err) {
    if (process.env.NODE_ENV !== 'test') {
      console.warn(
        '[petdesk-api] Firebase ID token verification failed:',
        err instanceof Error ? err.message : err,
      )
    }
    throw new HttpError(401, 'Invalid or expired Firebase ID token', 'INVALID_TOKEN')
  }
}

export async function upsertUserFromIdentity(
  identity: VerifiedIdentity,
  req?: Request,
  initialPreferences?: UserPreferencesPatch,
): Promise<{ user: AuthedUser; isNewUser: boolean }> {
  const now = new Date()
  const existing = await prisma.user.findUnique({
    where: { firebaseUid: identity.firebaseUid },
    select: USER_SELECT,
  })

  if (existing) {
    const updated = await prisma.user.update({
      where: { id: existing.id },
      data: {
        email: identity.email ?? undefined,
        lastActiveAt: now,
      },
      select: USER_SELECT,
    })
    lastActiveTouchCache.set(updated.id, now.getTime())
    return {
      user: toAuthedUser(
        updated,
        req ? resolveIsAdmin(req, updated.email) : isAdminEmail(updated.email),
      ),
      isNewUser: false,
    }
  }

  try {
    const created = await prisma.user.create({
      data: {
        firebaseUid: identity.firebaseUid,
        email: identity.email,
        displayName: identity.displayName,
        avatarUrl: identity.avatarUrl,
        ...(initialPreferences?.locale ? { locale: initialPreferences.locale } : {}),
        ...(initialPreferences?.theme ? { theme: initialPreferences.theme } : {}),
        lastActiveAt: now,
      },
      select: USER_SELECT,
    })
    lastActiveTouchCache.set(created.id, now.getTime())

    const welcome = buildWelcomeNotification(created.displayName)
    await createAndPushNotifications([
      {
        userId: created.id,
        actorId: null,
        type: welcome.type,
        title: welcome.title,
        body: welcome.body,
        targetUrl: welcome.targetUrl,
      },
    ])

    return {
      user: toAuthedUser(
        created,
        req ? resolveIsAdmin(req, created.email) : isAdminEmail(created.email),
      ),
      isNewUser: true,
    }
  } catch (err) {
    // Handle concurrent first-login race gracefully without throwing or duplicating welcome alert
    if (isPrismaErrorCode(err, 'P2002')) {
      const raced = await prisma.user.findUnique({
        where: { firebaseUid: identity.firebaseUid },
        select: USER_SELECT,
      })
      if (raced) {
        return {
          user: toAuthedUser(
            raced,
            req ? resolveIsAdmin(req, raced.email) : isAdminEmail(raced.email),
          ),
          isNewUser: false,
        }
      }
    }
    throw err
  }
}

export async function requireAuth(
  req: AuthedRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const identity = await extractVerifiedIdentity(req)
    req.identity = identity

    const existing = await prisma.user.findUnique({
      where: { firebaseUid: identity.firebaseUid },
      select: USER_SELECT,
    })

    let user: AuthedUser
    if (!existing) {
      const result = await upsertUserFromIdentity(identity, req)
      user = result.user
    } else {
      user = toAuthedUser(existing, resolveIsAdmin(req, existing.email))
      touchUserLastActive(existing.id)
    }

    req.user = user
    next()
  } catch (err) {
    next(err)
  }
}

export async function requireAdmin(
  req: AuthedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const configuredKey = process.env.ADMIN_API_KEY?.trim()
  const providedKey = req.header('x-admin-key')?.trim()
  if (configuredKey && providedKey && providedKey === configuredKey) {
    req.isApiKeyAdmin = true
    next()
    return
  }

  await requireAuth(req, res, (err) => {
    if (err) {
      next(err)
      return
    }
    if (!req.user?.isAdmin) {
      next(new HttpError(403, 'Admin access required', 'ADMIN_FORBIDDEN'))
      return
    }
    next()
  })
}
