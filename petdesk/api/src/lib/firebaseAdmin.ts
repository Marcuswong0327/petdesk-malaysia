import { cert, getApps, initializeApp, type App } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'

export interface VerifiedIdentity {
  firebaseUid: string
  email: string | null
  displayName: string
  avatarUrl: string | null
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
