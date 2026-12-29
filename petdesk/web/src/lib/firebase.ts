import { initializeApp, getApps, type FirebaseApp, type FirebaseOptions } from 'firebase/app'
import {
  createUserWithEmailAndPassword,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
  type Auth,
  type User as FirebaseUser,
} from 'firebase/auth'
import {
  isMobileAuthDevice,
  shouldFallbackToRedirectOnPopupError,
  shouldPreferRedirectAuth,
} from './authFlow'
import {
  clearAuthRedirectPending,
  markAuthRedirectPending,
} from './authBootCache'

const firebaseConfig: FirebaseOptions = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || undefined,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || undefined,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || undefined,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || undefined,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || undefined,
  appId: import.meta.env.VITE_FIREBASE_APP_ID || undefined,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || undefined,
}

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.authDomain && firebaseConfig.projectId,
)

let appInstance: FirebaseApp | null = null
let authInstance: Auth | null = null

export function getFirebaseAppInstance(): FirebaseApp | null {
  if (!isFirebaseConfigured) return null
  if (appInstance) return appInstance
  appInstance = getApps()[0] ?? initializeApp(firebaseConfig)
  return appInstance
}

export function getFirebaseAuth(): Auth | null {
  if (!isFirebaseConfigured) return null
  if (authInstance) return authInstance
  const app = getFirebaseAppInstance()
  if (!app) return null
  authInstance = getAuth(app)
  return authInstance
}

export function formatFirebaseAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code
  switch (code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Sign-in popup was closed. Try again.'
    case 'auth/unauthorized-domain':
      return 'This domain is not authorized in Firebase Auth.'
    case 'auth/operation-not-allowed':
      return 'This sign-in method is not enabled in Firebase Auth.'
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password.'
    case 'auth/invalid-email':
      return 'Enter a valid email address.'
    case 'auth/email-already-in-use':
      return 'This email is already registered. Sign in with your password or Google instead.'
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.'
    case 'auth/too-many-requests':
      return 'Too many attempts. Wait a moment and try again.'
    case 'auth/user-disabled':
      return 'This account has been disabled.'
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists with this email. Sign in with your existing method.'
    case 'auth/network-request-failed':
      return 'Network error. Check your connection and try again.'
    default:
      return err instanceof Error ? err.message : 'Sign-in failed. Try again.'
  }
}

function isCurrentWindowStandalone(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false
  const nav = navigator as Navigator & { standalone?: boolean }
  return (
    Boolean(nav.standalone) ||
    Boolean(window.matchMedia?.('(display-mode: standalone)').matches)
  )
}

export async function resolveFirebaseRedirectResult(): Promise<{
  user: FirebaseUser | null
  error: string | null
}> {
  const auth = getFirebaseAuth()
  if (!auth) return { user: null, error: null }
  try {
    const credential = await getRedirectResult(auth)
    return { user: credential?.user ?? null, error: null }
  } catch (err) {
    return { user: null, error: formatFirebaseAuthError(err) }
  } finally {
    clearAuthRedirectPending()
  }
}

export async function signInWithGoogleOneClick(): Promise<void> {
  const auth = getFirebaseAuth()
  if (!auth) {
    throw new Error('Firebase Auth environment variables are not configured yet.')
  }
  const provider = new GoogleAuthProvider()
  provider.setCustomParameters({ prompt: 'select_account' })

  const userAgent = typeof navigator !== 'undefined' ? navigator.userAgent || '' : ''
  const maxTouchPoints = typeof navigator !== 'undefined' ? navigator.maxTouchPoints ?? 0 : 0
  const isStandalone = isCurrentWindowStandalone()
  const isMobile = isMobileAuthDevice(userAgent, maxTouchPoints)
  const hostname = typeof window !== 'undefined' ? window.location.hostname : ''

  if (
    shouldPreferRedirectAuth({
      userAgent,
      maxTouchPoints,
      isStandalone,
      hostname,
      authDomain: firebaseConfig.authDomain,
    })
  ) {
    markAuthRedirectPending()
    await signInWithRedirect(auth, provider)
    return
  }

  const startedAt = Date.now()
  try {
    await signInWithPopup(auth, provider)
  } catch (err) {
    const code = (err as { code?: string })?.code
    const elapsedMs = Date.now() - startedAt
    if (
      shouldFallbackToRedirectOnPopupError({
        code,
        isStandalone,
        isMobile,
        elapsedMs,
      })
    ) {
      markAuthRedirectPending()
      await signInWithRedirect(auth, provider)
      return
    }
    throw new Error(formatFirebaseAuthError(err))
  }
}

export async function signInWithEmailPassword(email: string, password: string): Promise<void> {
  const auth = getFirebaseAuth()
  if (!auth) {
    throw new Error('Firebase Auth environment variables are not configured yet.')
  }
  const cleanEmail = email.trim()
  if (!cleanEmail || !password) {
    throw new Error('Enter your email and password.')
  }
  try {
    await signInWithEmailAndPassword(auth, cleanEmail, password)
  } catch (err) {
    throw new Error(formatFirebaseAuthError(err))
  }
}

export async function signUpWithEmailPassword(input: {
  name: string
  email: string
  password: string
}): Promise<void> {
  const auth = getFirebaseAuth()
  if (!auth) {
    throw new Error('Firebase Auth environment variables are not configured yet.')
  }
  const cleanName = input.name.trim()
  const cleanEmail = input.email.trim()
  if (!cleanEmail || !input.password) {
    throw new Error('Enter your email and password.')
  }
  try {
    const credential = await createUserWithEmailAndPassword(auth, cleanEmail, input.password)
    if (cleanName) {
      await updateProfile(credential.user, { displayName: cleanName })
      await credential.user.getIdToken(true)
    }
    void sendEmailVerification(credential.user).catch(() => {
      // Non-blocking verification email
    })
  } catch (err) {
    throw new Error(formatFirebaseAuthError(err))
  }
}

export async function sendPasswordReset(email: string): Promise<void> {
  const auth = getFirebaseAuth()
  if (!auth) {
    throw new Error('Firebase Auth environment variables are not configured yet.')
  }
  const cleanEmail = email.trim()
  if (!cleanEmail) {
    throw new Error('Enter your email address.')
  }
  try {
    await sendPasswordResetEmail(auth, cleanEmail)
  } catch (err) {
    throw new Error(formatFirebaseAuthError(err))
  }
}

export async function signOutFirebase(): Promise<void> {
  const auth = getFirebaseAuth()
  if (auth) {
    await signOut(auth)
  }
}
