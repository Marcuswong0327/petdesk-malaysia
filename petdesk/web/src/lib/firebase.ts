import { initializeApp, getApps, type FirebaseApp, type FirebaseOptions } from 'firebase/app'
import {
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type Auth,
} from 'firebase/auth'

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
      return 'Sign-in popup was closed before completing. Please try again.'
    case 'auth/unauthorized-domain':
      return 'This domain is not authorized in Firebase Auth. Add it under Firebase Console → Authentication → Settings → Authorized domains.'
    case 'auth/operation-not-allowed':
      return 'Google Sign-In is not enabled yet in Firebase Console → Authentication → Sign-in method.'
    case 'auth/network-request-failed':
      return 'Network error while contacting Firebase Auth. Check your connection and try again.'
    default:
      return err instanceof Error ? err.message : 'Google Sign-In failed. Please try again.'
  }
}

export async function resolveFirebaseRedirectError(): Promise<string | null> {
  const auth = getFirebaseAuth()
  if (!auth) return null
  try {
    await getRedirectResult(auth)
    return null
  } catch (err) {
    return formatFirebaseAuthError(err)
  }
}

export async function signInWithGoogleOneClick(): Promise<void> {
  const auth = getFirebaseAuth()
  if (!auth) {
    throw new Error('Firebase Auth environment variables are not configured yet.')
  }
  const provider = new GoogleAuthProvider()
  provider.setCustomParameters({ prompt: 'select_account' })

  try {
    await signInWithPopup(auth, provider)
  } catch (err) {
    const code = (err as { code?: string })?.code
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      await signInWithRedirect(auth, provider)
      return
    }
    throw new Error(formatFirebaseAuthError(err))
  }
}

export async function signOutFirebase(): Promise<void> {
  const auth = getFirebaseAuth()
  if (auth) {
    await signOut(auth)
  }
}
