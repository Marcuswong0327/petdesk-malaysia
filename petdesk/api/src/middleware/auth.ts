import type { NextFunction, Request, Response } from 'express'
import { prisma } from '../lib/prisma.js'
import { HttpError } from '../lib/errors.js'
import { isFirebaseAdminConfigured, verifyFirebaseIdToken, type VerifiedIdentity } from '../lib/firebaseAdmin.js'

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
}

export interface AuthedRequest extends Request {
  user?: AuthedUser
  identity?: VerifiedIdentity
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
} as const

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

export async function upsertUserFromIdentity(identity: VerifiedIdentity): Promise<AuthedUser> {
  return prisma.user.upsert({
    where: { firebaseUid: identity.firebaseUid },
    update: {
      email: identity.email ?? undefined,
      avatarUrl: identity.avatarUrl ?? undefined,
    },
    create: {
      firebaseUid: identity.firebaseUid,
      email: identity.email,
      displayName: identity.displayName,
      avatarUrl: identity.avatarUrl,
    },
    select: USER_SELECT,
  })
}

export async function requireAuth(
  req: AuthedRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const identity = await extractVerifiedIdentity(req)
    req.identity = identity

    let user = await prisma.user.findUnique({
      where: { firebaseUid: identity.firebaseUid },
      select: USER_SELECT,
    })

    if (!user) {
      user = await upsertUserFromIdentity(identity)
    }

    req.user = user
    next()
  } catch (err) {
    next(err)
  }
}
