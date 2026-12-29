import { hasPendingUploads } from '../contexts/UploadQueueContext'
import { isBodyScrollLocked } from '../hooks/useBodyScrollLock'

export const CURRENT_APP_BUILD_ID =
  typeof __APP_BUILD_ID__ === 'string' && __APP_BUILD_ID__.trim().length > 0
    ? __APP_BUILD_ID__.trim()
    : 'dev'

export const VERSION_MANIFEST_PATH = '/version.json'
export const RELOAD_GUARD_STORAGE_KEY = 'petdesk_app_update_reload_v1'
export const VERSION_CHECK_MIN_INTERVAL_MS = 30_000
export const BACKGROUND_POLL_INTERVAL_MS = 3 * 60_000
export const AUTO_RELOAD_COOLDOWN_MS = 60_000
export const MANUAL_RELOAD_COOLDOWN_MS = 10_000
export const VERSION_FETCH_TIMEOUT_MS = 2_500

export interface AppUpdateCheckResult {
  updateAvailable: boolean
  remoteBuildId: string | null
}

export interface AutoReloadSafetyInput {
  isBodyScrollLocked: boolean
  hasPendingUploads: boolean
  isEditingInput: boolean
  hasUnsavedTextDraft: boolean
  pathname: string
}

interface ReloadGuardRecord {
  buildId: string
  at: number
}

export interface AppUpdateControllerDeps {
  currentBuildId?: string
  fetchImpl?: typeof fetch
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null
  now?: () => number
  isOnline?: () => boolean
  isSafeToReload?: () => boolean
  hasPendingUploads?: () => boolean
  reload?: () => void
  navigate?: (url: string) => void
}

export interface ReloadIfUpdateOptions {
  forceCheck?: boolean
  targetUrl?: string
  cooldownMs?: number
  ignoreIdleCheck?: boolean
}

export function parseRemoteBuildId(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') return null
  const raw = (payload as { buildId?: unknown }).buildId
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  return trimmed.length > 0 ? trimmed : null
}

export function isBuildUpdateAvailable(
  currentBuildId: string,
  remoteBuildId: string | null,
): boolean {
  const current = currentBuildId.trim()
  if (!current || current === 'dev') return false
  if (!remoteBuildId) return false
  const remote = remoteBuildId.trim()
  if (!remote || remote === 'dev') return false
  return remote !== current
}

export function canReloadForBuild(params: {
  storage: Pick<Storage, 'getItem'> | null
  targetBuildId: string
  now: number
  cooldownMs: number
}): boolean {
  const { storage, targetBuildId, now, cooldownMs } = params
  if (!storage) return true
  try {
    const raw = storage.getItem(RELOAD_GUARD_STORAGE_KEY)
    if (!raw) return true
    const parsed = JSON.parse(raw) as Partial<ReloadGuardRecord> | null
    if (!parsed || typeof parsed.buildId !== 'string' || typeof parsed.at !== 'number') {
      return true
    }
    if (parsed.buildId !== targetBuildId) {
      return true
    }
    const elapsed = now - parsed.at
    if (elapsed < 0) return true
    return elapsed >= cooldownMs
  } catch {
    return true
  }
}

export function recordReloadForBuild(
  storage: Pick<Storage, 'setItem'> | null,
  targetBuildId: string,
  now: number,
): void {
  if (!storage) return
  try {
    const payload: ReloadGuardRecord = { buildId: targetBuildId, at: now }
    storage.setItem(RELOAD_GUARD_STORAGE_KEY, JSON.stringify(payload))
  } catch {
    // Ignore sessionStorage quota / private browsing errors
  }
}

export function isSafeToAutoReload(input: AutoReloadSafetyInput): boolean {
  if (
    input.isBodyScrollLocked ||
    input.hasPendingUploads ||
    input.isEditingInput ||
    input.hasUnsavedTextDraft
  ) {
    return false
  }
  const normalizedPath = input.pathname.toLowerCase()
  if (normalizedPath === '/login' || normalizedPath.startsWith('/r/')) {
    return false
  }
  return true
}

function getDefaultSessionStorage(): Pick<Storage, 'getItem' | 'setItem'> | null {
  if (typeof window === 'undefined') return null
  try {
    return window.sessionStorage
  } catch {
    return null
  }
}

function readBrowserAutoReloadSafety(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return false
  }
  const active = document.activeElement
  const isEditingInput =
    active instanceof HTMLInputElement ||
    active instanceof HTMLTextAreaElement ||
    active instanceof HTMLSelectElement ||
    (active instanceof HTMLElement && active.isContentEditable)

  let hasUnsavedTextDraft = false
  const textareas = document.querySelectorAll('textarea')
  for (const el of textareas) {
    if (el.value.trim().length > 0) {
      hasUnsavedTextDraft = true
      break
    }
  }

  return isSafeToAutoReload({
    isBodyScrollLocked: isBodyScrollLocked(),
    hasPendingUploads: hasPendingUploads(),
    isEditingInput,
    hasUnsavedTextDraft,
    pathname: window.location.pathname,
  })
}

export function createAppUpdateController(deps: AppUpdateControllerDeps = {}) {
  const currentBuildId = deps.currentBuildId ?? CURRENT_APP_BUILD_ID
  const fetchImpl = deps.fetchImpl ?? ((...args: Parameters<typeof fetch>) => fetch(...args))
  const storage = deps.storage !== undefined ? deps.storage : getDefaultSessionStorage()
  const now = deps.now ?? (() => Date.now())
  const isOnline =
    deps.isOnline ?? (() => typeof navigator === 'undefined' || navigator.onLine !== false)
  const isSafeToReload = deps.isSafeToReload ?? readBrowserAutoReloadSafety
  const checkPendingUploads = deps.hasPendingUploads ?? hasPendingUploads
  const reload =
    deps.reload ??
    (() => {
      if (typeof window !== 'undefined') {
        window.location.reload()
      }
    })
  const navigate =
    deps.navigate ??
    ((url: string) => {
      if (typeof window !== 'undefined') {
        window.location.assign(url)
      }
    })

  let pendingBuildId: string | null = null
  let lastCheckAt = now()
  let inFlightCheck: Promise<AppUpdateCheckResult> | null = null

  const checkForUpdate = async (options?: { force?: boolean }): Promise<AppUpdateCheckResult> => {
    const force = Boolean(options?.force)

    if (!isOnline()) {
      return { updateAvailable: false, remoteBuildId: null }
    }

    if (!currentBuildId || currentBuildId === 'dev') {
      return { updateAvailable: false, remoteBuildId: null }
    }

    if (pendingBuildId && !force) {
      return { updateAvailable: true, remoteBuildId: pendingBuildId }
    }

    const currentTime = now()
    if (!force && currentTime - lastCheckAt < VERSION_CHECK_MIN_INTERVAL_MS) {
      return { updateAvailable: Boolean(pendingBuildId), remoteBuildId: pendingBuildId }
    }

    if (inFlightCheck) {
      return inFlightCheck
    }

    lastCheckAt = currentTime

    inFlightCheck = (async () => {
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
      const timeoutId =
        controller && typeof globalThis.setTimeout === 'function'
          ? globalThis.setTimeout(() => controller.abort(), VERSION_FETCH_TIMEOUT_MS)
          : null

      try {
        const res = await fetchImpl(`${VERSION_MANIFEST_PATH}?t=${now()}`, {
          cache: 'no-store',
          headers: { 'Cache-Control': 'no-cache' },
          signal: controller?.signal,
        })
        if (!res.ok) {
          return { updateAvailable: Boolean(pendingBuildId), remoteBuildId: pendingBuildId }
        }
        const data: unknown = await res.json()
        const remoteBuildId = parseRemoteBuildId(data)
        if (isBuildUpdateAvailable(currentBuildId, remoteBuildId)) {
          pendingBuildId = remoteBuildId
          return { updateAvailable: true, remoteBuildId }
        }
        return { updateAvailable: false, remoteBuildId }
      } catch {
        return { updateAvailable: Boolean(pendingBuildId), remoteBuildId: pendingBuildId }
      } finally {
        if (timeoutId !== null) {
          globalThis.clearTimeout(timeoutId)
        }
        inFlightCheck = null
      }
    })()

    return inFlightCheck
  }

  const clearShellCache = () => {
    try {
      if (typeof window !== 'undefined' && 'caches' in window) {
        void window.caches.delete('petdesk-shell-v1').catch(() => {})
      }
      if (typeof navigator !== 'undefined' && navigator.serviceWorker?.controller) {
        navigator.serviceWorker.controller.postMessage({
          type: 'PETDESK_CLEAR_SHELL_CACHE',
        })
      }
    } catch {
      // Ignore cache API errors in restricted contexts
    }
  }

  const executeReload = (
    targetBuildId: string,
    cooldownMs: number,
    targetUrl?: string,
  ): boolean => {
    if (checkPendingUploads()) return false
    const currentTime = now()
    if (
      !canReloadForBuild({
        storage,
        targetBuildId,
        now: currentTime,
        cooldownMs,
      })
    ) {
      return false
    }
    recordReloadForBuild(storage, targetBuildId, currentTime)
    clearShellCache()
    if (targetUrl) {
      navigate(targetUrl)
    } else {
      reload()
    }
    return true
  }

  const reloadIfUpdateAvailable = async (
    options: ReloadIfUpdateOptions = {},
  ): Promise<boolean> => {
    const forceCheck = Boolean(options.forceCheck)
    const ignoreIdleCheck = Boolean(options.ignoreIdleCheck)
    const cooldownMs =
      options.cooldownMs ??
      (ignoreIdleCheck ? MANUAL_RELOAD_COOLDOWN_MS : AUTO_RELOAD_COOLDOWN_MS)

    let targetBuildId = pendingBuildId
    if (forceCheck || !targetBuildId) {
      const result = await checkForUpdate({ force: forceCheck })
      if (!result.updateAvailable || !result.remoteBuildId) {
        return false
      }
      targetBuildId = result.remoteBuildId
    }

    if (checkPendingUploads()) {
      return false
    }

    if (!ignoreIdleCheck && !isSafeToReload()) {
      return false
    }

    return executeReload(targetBuildId, cooldownMs, options.targetUrl)
  }

  const consumePendingUpdateForNavigation = (targetUrl: string): boolean => {
    if (!pendingBuildId) return false
    if (!targetUrl.startsWith('/') || targetUrl.startsWith('//')) return false
    return executeReload(pendingBuildId, MANUAL_RELOAD_COOLDOWN_MS, targetUrl)
  }

  const handlePreloadError = (): boolean => {
    return executeReload('preload-error', AUTO_RELOAD_COOLDOWN_MS)
  }

  const startLifecycleListeners = (): (() => void) => {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return () => {}
    }

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void reloadIfUpdateAvailable({
          forceCheck: false,
          ignoreIdleCheck: false,
          cooldownMs: AUTO_RELOAD_COOLDOWN_MS,
        })
      }
    }

    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        void reloadIfUpdateAvailable({
          forceCheck: false,
          ignoreIdleCheck: false,
          cooldownMs: AUTO_RELOAD_COOLDOWN_MS,
        })
      }
    }

    const onPreloadError = (event: Event) => {
      if (handlePreloadError()) {
        event.preventDefault()
      }
    }

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void checkForUpdate({ force: false })
      }
    }, BACKGROUND_POLL_INTERVAL_MS)

    document.addEventListener('visibilitychange', onVisibilityChange)
    window.addEventListener('pageshow', onPageShow)
    window.addEventListener('vite:preloadError', onPreloadError)

    return () => {
      window.clearInterval(intervalId)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('pageshow', onPageShow)
      window.removeEventListener('vite:preloadError', onPreloadError)
    }
  }

  return {
    checkForUpdate,
    getPendingBuildId: () => pendingBuildId,
    reloadIfUpdateAvailable,
    consumePendingUpdateForNavigation,
    handlePreloadError,
    startLifecycleListeners,
  }
}

export const appUpdater = createAppUpdateController()
