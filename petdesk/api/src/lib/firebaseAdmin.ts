import { cert, getApps, initializeApp, type App } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getMessaging } from 'firebase-admin/messaging'
import { chunkArray, isInvalidFcmErrorCode, resolveWebpushLink } from './notificationRules.js'

export interface VerifiedIdentity {
  firebaseUid: string
  email: string | null
  displayName: string
  avatarUrl: string | null
}

export interface PushMessagePayload {
  title: string
  body: string
  targetUrl: string
  type: string
  notificationId?: string
  imageUrl?: string | null
  unreadCount?: number
}

export interface MulticastPushResult {
  attempted: number
  sent: number
  failed: number
  invalidTokens: string[]
}

let firebaseApp: App | null = null

function cleanEnvValue(value: string | undefined): string | null {
  const trimmed = value?.trim()
  if (!trimmed) return null
  if (
    trimmed.includes('your-firebase-project-id') ||
    trimmed.includes('firebase-adminsdk-xxxxx') ||
    trimmed.includes('\n...\n') ||
    trimmed.includes('\\n...\\n')
  ) {
    return null
  }
  return trimmed
}

export function hasFirebaseServiceAccount(): boolean {
  return Boolean(
    cleanEnvValue(process.env.FIREBASE_PROJECT_ID) &&
      cleanEnvValue(process.env.FIREBASE_CLIENT_EMAIL) &&
      cleanEnvValue(process.env.FIREBASE_PRIVATE_KEY),
  )
}

export function isFirebaseAdminConfigured(): boolean {
  return Boolean(cleanEnvValue(process.env.FIREBASE_PROJECT_ID))
}

function getFirebaseApp(): App {
  if (firebaseApp) return firebaseApp
  const existing = getApps()[0]
  if (existing) {
    firebaseApp = existing
    return firebaseApp
  }

  const projectId = cleanEnvValue(process.env.FIREBASE_PROJECT_ID)
  const clientEmail = cleanEnvValue(process.env.FIREBASE_CLIENT_EMAIL)
  const privateKey = cleanEnvValue(process.env.FIREBASE_PRIVATE_KEY)?.replace(/\\n/g, '\n')

  if (!projectId) {
    throw new Error('Firebase Admin credentials are not configured')
  }

  if (clientEmail && privateKey) {
    firebaseApp = initializeApp({
      credential: cert({ projectId, clientEmail, privateKey }),
      projectId,
    })
    return firebaseApp
  }

  // Project-ID-only initialization verifies Firebase ID token RS256 signatures,
  // audience, issuer, subject, and expiration against Google's public x509 certs.
  firebaseApp = initializeApp({ projectId })
  return firebaseApp
}

export async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedIdentity> {
  const app = getFirebaseApp()
  const checkRevoked = hasFirebaseServiceAccount()
  const decoded = await getAuth(app).verifyIdToken(idToken, checkRevoked)
  const fallbackName = decoded.email ? decoded.email.split('@')[0] : 'Pet Parent'

  return {
    firebaseUid: decoded.uid,
    email: decoded.email ?? null,
    displayName: decoded.name?.trim() || fallbackName,
    avatarUrl: decoded.picture ?? null,
  }
}

export async function sendMulticastPush(
  tokens: string[],
  payload: PushMessagePayload,
): Promise<MulticastPushResult> {
  const uniqueTokens = Array.from(new Set(tokens.map((t) => t.trim()).filter(Boolean)))
  if (uniqueTokens.length === 0 || !hasFirebaseServiceAccount()) {
    return { attempted: 0, sent: 0, failed: 0, invalidTokens: [] }
  }

  const app = getFirebaseApp()
  const messaging = getMessaging(app)
  const batches = chunkArray(uniqueTokens, 500)

  let attempted = 0
  let sent = 0
  let failed = 0
  const invalidTokens: string[] = []

  const data: Record<string, string> = {
    title: payload.title,
    body: payload.body,
    url: payload.targetUrl,
    type: payload.type,
    ...(payload.notificationId ? { notificationId: payload.notificationId } : {}),
    ...(payload.imageUrl ? { imageUrl: payload.imageUrl } : {}),
    ...(payload.unreadCount !== undefined ? { unreadCount: String(payload.unreadCount) } : {}),
  }

  const webpushLink = resolveWebpushLink(payload.targetUrl, process.env.WEB_ORIGIN)

  for (const batch of batches) {
    attempted += batch.length
    try {
      const response = await messaging.sendEachForMulticast({
        tokens: batch,
        notification: {
          title: payload.title,
          body: payload.body,
          ...(payload.imageUrl ? { imageUrl: payload.imageUrl } : {}),
        },
        data,
        webpush: {
          headers: {
            Urgency: 'high',
          },
          notification: {
            title: payload.title,
            body: payload.body,
            icon: '/icons/icon-192.png',
            badge: '/icons/icon-192.png',
            ...(payload.imageUrl ? { image: payload.imageUrl } : {}),
            tag: payload.notificationId ?? `petdesk-${payload.type.toLowerCase()}`,
          },
          ...(webpushLink ? { fcmOptions: { link: webpushLink } } : {}),
        },
      })

      sent += response.successCount
      failed += response.failureCount

      response.responses.forEach((resItem, idx) => {
        if (!resItem.success) {
          if (isInvalidFcmErrorCode(resItem.error?.code)) {
            const badToken = batch[idx]
            if (badToken) invalidTokens.push(badToken)
          } else if (process.env.NODE_ENV !== 'test') {
            console.warn(
              '[petdesk-api] FCM token delivery failed:',
              resItem.error?.code ?? 'unknown',
              resItem.error?.message ?? '',
            )
          }
        }
      })
    } catch (err) {
      failed += batch.length
      if (process.env.NODE_ENV !== 'test') {
        console.warn(
          '[petdesk-api] FCM multicast batch failed:',
          err instanceof Error ? err.message : err,
        )
      }
    }
  }

  return { attempted, sent, failed, invalidTokens }
}
