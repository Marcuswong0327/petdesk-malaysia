import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from './AuthContext'
import { api } from '../lib/api'
import { normalizeNotificationTargetUrl } from '../lib/quickActionDeepLink'
import {
  enableWebPushNotifications,
  getBrowserNotificationPermission,
  subscribeForegroundPush,
  syncAppBadge,
  syncExistingPushToken,
  type EnableWebPushResult,
  type ForegroundPushMessage,
} from '../lib/pushNotifications'
import { probeCurrentBrowserEnvironment, type PushEnvironment } from '../lib/pushPlatform'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

const ONBOARDING_SEEN_PREFIX = 'petdesk_push_onboarding_seen_v1_'

function hasSeenOnboardingPrompt(userId: string): boolean {
  try {
    return localStorage.getItem(`${ONBOARDING_SEEN_PREFIX}${userId}`) === '1'
  } catch {
    return false
  }
}

function markOnboardingPromptSeen(userId: string): void {
  try {
    localStorage.setItem(`${ONBOARDING_SEEN_PREFIX}${userId}`, '1')
  } catch {
    // Ignore storage quota errors
  }
}

interface NotificationContextValue {
  unreadCount: number
  drawerOpen: boolean
  openDrawer: () => void
  closeDrawer: () => void
  setupSheetOpen: boolean
  openSetupSheet: () => void
  closeSetupSheet: () => void
  pushEnvironment: PushEnvironment
  permissionState: NotificationPermission | 'unsupported'
  canTriggerAndroidInstall: boolean
  isInstalledPwa: boolean
  isEnablingPush: boolean
  lastPushFeedback: EnableWebPushResult | null
  foregroundToast: ForegroundPushMessage | null
  dismissForegroundToast: () => void
  triggerAndroidInstall: () => Promise<'accepted' | 'dismissed' | 'unavailable'>
  enablePhoneAlerts: () => Promise<EnableWebPushResult>
}

const NotificationContext = createContext<NotificationContextValue | null>(null)

export function NotificationProvider({ children }: { children: ReactNode }) {
  const { user, isAuthenticated } = useAuth()
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  const [drawerOpen, setDrawerOpen] = useState(false)
  const [manualSetupOpen, setManualSetupOpen] = useState(false)
  const [dismissedForUserId, setDismissedForUserId] = useState<string | null>(null)
  const [installPromptEvent, setInstallPromptEvent] = useState<BeforeInstallPromptEvent | null>(null)
  const [installedNow, setInstalledNow] = useState(false)
  const [permissionState, setPermissionState] = useState<NotificationPermission | 'unsupported'>(() =>
    getBrowserNotificationPermission(),
  )
  const [isEnablingPush, setIsEnablingPush] = useState(false)
  const [lastPushFeedback, setLastPushFeedback] = useState<EnableWebPushResult | null>(null)
  const [foregroundToast, setForegroundToast] = useState<ForegroundPushMessage | null>(null)
  const lastForegroundSigRef = useRef<{ sig: string; at: number } | null>(null)
  const handledNavIdsRef = useRef<Set<string>>(new Set())

  const pushEnvironment = probeCurrentBrowserEnvironment()
  const isInstalledPwa =
    installedNow || pushEnvironment === 'ios-pwa' || pushEnvironment === 'android-pwa'

  // External browser events: capture Android install prompt & appinstalled lifecycle (AGENTS.md 4.6)
  useEffect(() => {
    const onBeforeInstallPrompt = (e: Event) => {
      e.preventDefault()
      setInstallPromptEvent(e as BeforeInstallPromptEvent)
    }
    const onAppInstalled = () => {
      setInstallPromptEvent(null)
      setInstalledNow(true)
    }

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt)
    window.addEventListener('appinstalled', onAppInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt)
      window.removeEventListener('appinstalled', onAppInstalled)
    }
  }, [])

  // External FCM & Service Worker message listeners (AGENTS.md 4.6)
  useEffect(() => {
    if (!isAuthenticated) return
    let active = true
    let unsubscribe = () => {}

    const showForegroundPush = (msg: ForegroundPushMessage) => {
      const normalized = normalizeNotificationTargetUrl(msg.url)
      const resolvedUrl = normalized.internalPath ?? normalized.externalUrl ?? '/feed'
      const sig = `${msg.type}|${msg.title}|${msg.body}|${resolvedUrl}`
      const now = Date.now()
      if (
        lastForegroundSigRef.current &&
        lastForegroundSigRef.current.sig === sig &&
        now - lastForegroundSigRef.current.at < 2500
      ) {
        return
      }
      lastForegroundSigRef.current = { sig, at: now }
      setForegroundToast({
        title: msg.title || 'PetDesk',
        body: msg.body || '',
        url: resolvedUrl,
        type: msg.type || 'NEWS',
      })
      void queryClient.invalidateQueries({ queryKey: ['notifications'] })
      if (msg.type === 'REMINDER_DUE') {
        void queryClient.invalidateQueries({ queryKey: ['calendar'] })
      }
      if (msg.type === 'DIRECT_MESSAGE') {
        void queryClient.invalidateQueries({ queryKey: ['dm'] })
      }
      if (msg.type === 'NEW_FOLLOWER' || msg.type === 'POST_LIKE') {
        void queryClient.invalidateQueries({ queryKey: ['auth', 'me'] })
        void queryClient.invalidateQueries({ queryKey: ['profile', 'me'] })
        if (msg.type === 'POST_LIKE') {
          void queryClient.invalidateQueries({ queryKey: ['my-posts'] })
        }
      }
    }

    void subscribeForegroundPush((msg) => {
      if (!active) return
      showForegroundPush(msg)
    }).then((unsub) => {
      if (active) {
        unsubscribe = unsub
      } else {
        unsub()
      }
    })

    const postToServiceWorker = (message: Record<string, unknown>) => {
      const swContainer = typeof navigator !== 'undefined' ? navigator.serviceWorker : undefined
      if (!swContainer) return
      if (swContainer.controller) {
        try {
          swContainer.controller.postMessage(message)
          return
        } catch {
          // Fall through to ready registration
        }
      }
      void swContainer.ready
        .then((reg) => {
          reg.active?.postMessage(message)
        })
        .catch(() => {})
    }

    const handleSwMessage = (event: MessageEvent) => {
      if (!active || !event.data || typeof event.data !== 'object') return
      const data = event.data as {
        type?: string
        url?: string
        navId?: string
        payload?: ForegroundPushMessage
      }

      if (data.type === 'PETDESK_PUSH_RECEIVED' && data.payload) {
        showForegroundPush({
          title: data.payload.title || 'PetDesk',
          body: data.payload.body || '',
          url: data.payload.url || '/feed',
          type: data.payload.type || 'NEWS',
        })
        return
      }

      if (data.type === 'PETDESK_NAVIGATE' && typeof data.url === 'string') {
        if (data.navId) {
          postToServiceWorker({ type: 'PETDESK_NAV_ACK', navId: data.navId })
          if (handledNavIdsRef.current.has(data.navId)) {
            return
          }
          handledNavIdsRef.current.add(data.navId)
          if (handledNavIdsRef.current.size > 20) {
            const first = handledNavIdsRef.current.values().next().value
            if (first) handledNavIdsRef.current.delete(first)
          }
        }

        const resolved = normalizeNotificationTargetUrl(data.url)
        setDrawerOpen(false)
        setManualSetupOpen(false)
        setForegroundToast(null)
        if (resolved.externalUrl) {
          window.open(resolved.externalUrl, '_blank', 'noopener,noreferrer')
        } else {
          navigate(resolved.internalPath ?? '/feed')
        }
      }
    }

    const notifySwReady = () => {
      if (!active) return
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
      postToServiceWorker({ type: 'PETDESK_SW_READY' })
    }

    const swContainer = typeof navigator !== 'undefined' ? navigator.serviceWorker : undefined
    swContainer?.addEventListener('message', handleSwMessage)
    document.addEventListener('visibilitychange', notifySwReady)
    notifySwReady()

    return () => {
      active = false
      unsubscribe()
      swContainer?.removeEventListener('message', handleSwMessage)
      document.removeEventListener('visibilitychange', notifySwReady)
    }
  }, [isAuthenticated, navigate, queryClient])

  // External browser PushManager token sync when permission is already granted (AGENTS.md 4.6)
  useEffect(() => {
    if (!isAuthenticated || !user?.id || permissionState !== 'granted') return
    let active = true
    void syncExistingPushToken().then((res) => {
      if (!active || !res) return
      void api
        .registerPushDevice({
          token: res.token,
          platform: res.platform,
          userAgent: navigator.userAgent.slice(0, 240),
        })
        .catch(() => {})
    })
    return () => {
      active = false
    }
  }, [isAuthenticated, permissionState, user?.id])

  const unreadQuery = useQuery({
    queryKey: ['notifications', 'unread-count', user?.id ?? null],
    queryFn: () => api.getUnreadNotificationCount(),
    enabled: isAuthenticated,
    refetchInterval: 30_000,
    staleTime: 10_000,
  })

  const unreadCount = isAuthenticated ? (unreadQuery.data?.unreadCount ?? 0) : 0

  // Sync external OS PWA app badge whenever unreadCount changes (AGENTS.md 4.6)
  useEffect(() => {
    syncAppBadge(unreadCount)
  }, [unreadCount])

  // Auto-open onboarding home-screen/push prompt ONCE per user right after onboarding
  const autoOnboardingOpen = Boolean(
    isAuthenticated &&
      user &&
      dismissedForUserId !== user.id &&
      !hasSeenOnboardingPrompt(user.id) &&
      permissionState !== 'granted',
  )

  const setupSheetOpen = manualSetupOpen || autoOnboardingOpen

  const openDrawer = () => {
    setDrawerOpen(true)
    void queryClient.invalidateQueries({ queryKey: ['notifications'] })
  }

  const closeDrawer = () => setDrawerOpen(false)

  const openSetupSheet = () => {
    setLastPushFeedback(null)
    setPermissionState(getBrowserNotificationPermission())
    setManualSetupOpen(true)
  }

  const closeSetupSheet = () => {
    if (user) {
      markOnboardingPromptSeen(user.id)
      setDismissedForUserId(user.id)
    }
    setManualSetupOpen(false)
  }

  const triggerAndroidInstall = async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!installPromptEvent) return 'unavailable'
    await installPromptEvent.prompt()
    const choice = await installPromptEvent.userChoice
    setInstallPromptEvent(null)
    if (choice.outcome === 'accepted') {
      setInstalledNow(true)
    }
    return choice.outcome
  }

  const enablePhoneAlerts = async (): Promise<EnableWebPushResult> => {
    setIsEnablingPush(true)
    setLastPushFeedback(null)
    try {
      const result = await enableWebPushNotifications()
      setPermissionState(getBrowserNotificationPermission())

      if (result.ok && result.token && result.platform) {
        await api.registerPushDevice({
          token: result.token,
          platform: result.platform,
          userAgent: navigator.userAgent.slice(0, 240),
        })
        await queryClient.invalidateQueries({ queryKey: ['notifications', 'preferences'] })
      }

      setLastPushFeedback(result)
      return result
    } catch (err) {
      const fallback: EnableWebPushResult = {
        ok: false,
        status: 'error',
        message: err instanceof Error ? err.message : 'Could not enable phone alerts.',
      }
      setLastPushFeedback(fallback)
      return fallback
    } finally {
      setIsEnablingPush(false)
    }
  }

  return (
    <NotificationContext.Provider
      value={{
        unreadCount,
        drawerOpen,
        openDrawer,
        closeDrawer,
        setupSheetOpen,
        openSetupSheet,
        closeSetupSheet,
        pushEnvironment,
        permissionState,
        canTriggerAndroidInstall: Boolean(installPromptEvent),
        isInstalledPwa,
        isEnablingPush,
        lastPushFeedback,
        foregroundToast,
        dismissForegroundToast: () => setForegroundToast(null),
        triggerAndroidInstall,
        enablePhoneAlerts,
      }}
    >
      {children}
    </NotificationContext.Provider>
  )
}

export function useNotifications(): NotificationContextValue {
  const ctx = useContext(NotificationContext)
  if (!ctx) throw new Error('useNotifications must be used inside NotificationProvider')
  return ctx
}
