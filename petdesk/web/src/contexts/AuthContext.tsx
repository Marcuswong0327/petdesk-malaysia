import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  getFirebaseAuth,
  isFirebaseConfigured,
  resolveFirebaseRedirectResult,
  sendPasswordReset as sendFirebasePasswordReset,
  signInWithEmailPassword,
  signInWithGoogleOneClick,
  signOutFirebase,
  signUpWithEmailPassword,
} from '../lib/firebase'
import { api, setAuthHeaderProvider, type UserProfile } from '../lib/api'
import {
  clearStoredPushToken,
  getBrowserNotificationPermission,
  readStoredPushToken,
} from '../lib/pushNotifications'
import { probeCurrentBrowserEnvironment } from '../lib/pushPlatform'
import {
  clearPendingReferralCode,
  readPendingReferralCode,
} from '../lib/referral'
import { readStoredLanguage } from '../lib/i18n'
import { readStoredThemePreference } from '../lib/theme'
import {
  clearAuthRedirectPending,
  clearCachedUserProfile,
  hasAuthRedirectPending,
  readCachedUserProfile,
  writeCachedUserProfile,
} from '../lib/authBootCache'
import { useLanguage } from './LanguageContext'
import { useTheme } from './ThemeContext'

const DEV_STORAGE_KEY = 'petdesk_dev_session_v2'

interface DevSession {
  uid: string
  email: string
  name: string
}

function readDevSession(): DevSession | null {
  try {
    const raw = localStorage.getItem(DEV_STORAGE_KEY)
    return raw ? (JSON.parse(raw) as DevSession) : null
  } catch {
    return null
  }
}

interface AuthContextValue {
  user: UserProfile | null
  isLoading: boolean
  isAuthenticated: boolean
  authMode: 'firebase' | 'dev-demo'
  authError: string | null
  signInWithGoogle: () => Promise<void>
  signInWithEmail: (email: string, password: string) => Promise<void>
  signUpWithEmail: (input: { name: string; email: string; password: string }) => Promise<void>
  sendPasswordReset: (email: string) => Promise<void>
  signInDemo: () => Promise<void>
  signOut: () => Promise<void>
  refreshUser: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const { hydrateFromAccount: hydrateLanguage } = useLanguage()
  const { hydrateFromAccount: hydrateTheme } = useTheme()
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null)
  const [firebaseReady, setFirebaseReady] = useState<boolean>(() => !isFirebaseConfigured)
  const [isUpdatingProfile, setIsUpdatingProfile] = useState(false)
  const [redirectError, setRedirectError] = useState<string | null>(null)
  const [devSession, setDevSession] = useState<DevSession | null>(() =>
    isFirebaseConfigured ? null : readDevSession(),
  )

  // External Firebase SDK subscription only (AGENTS.md Section 4.6)
  useEffect(() => {
    const auth = getFirebaseAuth()
    if (!auth) return
    let active = true
    let authStateSettled = false
    const needsRedirectCheck = hasAuthRedirectPending()
    let redirectSettled = !needsRedirectCheck

    const markReadyIfSettled = () => {
      if (active && authStateSettled && redirectSettled) {
        setFirebaseReady(true)
      }
    }

    if (needsRedirectCheck) {
      void resolveFirebaseRedirectResult().then(({ user: redirectUser, error }) => {
        if (!active) return
        if (redirectUser) {
          setFirebaseUser(redirectUser)
        }
        if (error) {
          setRedirectError(error)
        }
        redirectSettled = true
        markReadyIfSettled()
      })
    }

    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      if (!active) return
      setFirebaseUser(fbUser)
      authStateSettled = true
      markReadyIfSettled()
    })
    return () => {
      active = false
      unsubscribe()
    }
  }, [])

  const sessionKey = isFirebaseConfigured
    ? firebaseUser?.uid ?? null
    : devSession?.uid ?? null

  setAuthHeaderProvider(async (): Promise<Record<string, string>> => {
    if (isFirebaseConfigured && firebaseUser) {
      const token = await firebaseUser.getIdToken()
      return { Authorization: `Bearer ${token}` }
    }
    if (!isFirebaseConfigured && devSession) {
      return {
        'x-dev-firebase-uid': devSession.uid,
        'x-dev-email': devSession.email,
        'x-dev-name': devSession.name,
      }
    }
    return {}
  })

  const cachedProfile = readCachedUserProfile(sessionKey)

  const profileQuery = useQuery({
    queryKey: ['auth', 'me', sessionKey],
    queryFn: async () => {
      const clientEnv = probeCurrentBrowserEnvironment()
      const isStandalone = clientEnv === 'ios-pwa' || clientEnv === 'android-pwa'
      const pushPermission = getBrowserNotificationPermission()
      const pendingReferralCode = readPendingReferralCode()

      const res = await api.syncAuth({
        isStandalone,
        clientEnv,
        pushPermission,
        preferredLocale: readStoredLanguage(),
        preferredTheme: readStoredThemePreference(),
        ...(pendingReferralCode ? { pendingReferralCode } : {}),
      })
      if (pendingReferralCode) {
        clearPendingReferralCode()
      }
      if (res.user.locale) {
        hydrateLanguage(res.user.locale)
      }
      if (res.user.theme) {
        hydrateTheme(res.user.theme)
      }
      if (sessionKey) {
        writeCachedUserProfile(sessionKey, res.user)
      }
      return res.user
    },
    initialData: cachedProfile,
    initialDataUpdatedAt: cachedProfile ? 0 : undefined,
    enabled: Boolean(sessionKey) && firebaseReady && !isUpdatingProfile,
    staleTime: 60_000,
    retry: 1,
  })

  // External browser PWA install event sync (AGENTS.md Section 4.6)
  useEffect(() => {
    if (typeof window === 'undefined' || !sessionKey) return
    const handleAppInstalled = () => {
      const env = probeCurrentBrowserEnvironment()
      const nextEnv = env === 'android-browser' ? 'android-pwa' : env
      void api
        .reportClientStatus({
          isStandalone: true,
          clientEnv: nextEnv,
          pushPermission: getBrowserNotificationPermission(),
        })
        .catch(() => {})
    }
    window.addEventListener('appinstalled', handleAppInstalled)
    return () => {
      window.removeEventListener('appinstalled', handleAppInstalled)
    }
  }, [sessionKey])

  const signInWithGoogle = async () => {
    setRedirectError(null)
    await signInWithGoogleOneClick()
  }

  const signInWithEmail = async (email: string, password: string) => {
    setRedirectError(null)
    await signInWithEmailPassword(email, password)
  }

  const signUpWithEmail = async (input: { name: string; email: string; password: string }) => {
    setRedirectError(null)
    setIsUpdatingProfile(true)
    try {
      await signUpWithEmailPassword(input)
    } finally {
      setIsUpdatingProfile(false)
    }
  }

  const sendPasswordReset = async (email: string) => {
    setRedirectError(null)
    await sendFirebasePasswordReset(email)
  }

  const signInDemo = async () => {
    const session: DevSession = {
      uid: 'demo-petparent-harman',
      email: 'harman@petdesk.local',
      name: 'Harman & Milo',
    }
    localStorage.setItem(DEV_STORAGE_KEY, JSON.stringify(session))
    setDevSession(session)
    await queryClient.invalidateQueries({ queryKey: ['auth', 'me'] })
  }

  const signOut = async () => {
    const storedToken = readStoredPushToken()
    if (storedToken) {
      try {
        await api.unregisterPushDevice(storedToken)
      } catch {
        // Non-blocking cleanup on sign-out
      }
      clearStoredPushToken()
    }
    await signOutFirebase()
    localStorage.removeItem(DEV_STORAGE_KEY)
    clearCachedUserProfile()
    clearAuthRedirectPending()
    setDevSession(null)
    setFirebaseUser(null)
    setRedirectError(null)
    queryClient.clear()
  }

  const refreshUser = async () => {
    await queryClient.invalidateQueries({ queryKey: ['auth', 'me'] })
  }

  const isLoading =
    !firebaseReady || isUpdatingProfile || (Boolean(sessionKey) && profileQuery.isLoading)
  const user = sessionKey ? (profileQuery.data ?? null) : null
  const syncError =
    sessionKey && profileQuery.error instanceof Error ? profileQuery.error.message : null
  const authError = redirectError ?? syncError

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isAuthenticated: Boolean(user),
        authMode: isFirebaseConfigured ? 'firebase' : 'dev-demo',
        authError,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        sendPasswordReset,
        signInDemo,
        signOut,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
