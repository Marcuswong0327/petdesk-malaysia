import type { UserProfile } from './api'

export const AUTH_REDIRECT_PENDING_KEY = 'petdesk_auth_redirect_pending_v1'
export const AUTH_REDIRECT_PENDING_TTL_MS = 5 * 60 * 1000

export const CACHED_PROFILE_STORAGE_KEY = 'petdesk_cached_profile_v1'
export const CACHED_PROFILE_TTL_MS = 7 * 24 * 60 * 60 * 1000

interface CachedProfileEnvelope {
  sessionKey: string
  user: UserProfile
  savedAt: number
}

function getSafeStorage(kind: 'local' | 'session'): Storage | null {
  if (typeof window === 'undefined') return null
  try {
    return kind === 'local' ? window.localStorage : window.sessionStorage
  } catch {
    return null
  }
}

export function markAuthRedirectPending(
  now: number = Date.now(),
  storage: Pick<Storage, 'setItem'> | null = getSafeStorage('session'),
): void {
  if (!storage) return
  try {
    storage.setItem(AUTH_REDIRECT_PENDING_KEY, String(now))
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function hasAuthRedirectPending(
  now: number = Date.now(),
  storage: Pick<Storage, 'getItem' | 'removeItem'> | null = getSafeStorage('session'),
): boolean {
  if (!storage) return false
  try {
    const raw = storage.getItem(AUTH_REDIRECT_PENDING_KEY)
    if (!raw) return false
    const ts = Number(raw)
    if (!Number.isFinite(ts) || now - ts > AUTH_REDIRECT_PENDING_TTL_MS || now - ts < -60_000) {
      storage.removeItem(AUTH_REDIRECT_PENDING_KEY)
      return false
    }
    return true
  } catch {
    return false
  }
}

export function clearAuthRedirectPending(
  storage: Pick<Storage, 'removeItem'> | null = getSafeStorage('session'),
): void {
  if (!storage) return
  try {
    storage.removeItem(AUTH_REDIRECT_PENDING_KEY)
  } catch {
    // Ignore storage errors
  }
}

export function readCachedUserProfile(
  sessionKey: string | null | undefined,
  now: number = Date.now(),
  storage: Pick<Storage, 'getItem' | 'removeItem'> | null = getSafeStorage('local'),
): UserProfile | undefined {
  if (!sessionKey || !storage) return undefined
  try {
    const raw = storage.getItem(CACHED_PROFILE_STORAGE_KEY)
    if (!raw) return undefined
    const parsed = JSON.parse(raw) as Partial<CachedProfileEnvelope> | null
    if (
      !parsed ||
      parsed.sessionKey !== sessionKey ||
      !parsed.user ||
      typeof parsed.user.id !== 'string' ||
      typeof parsed.savedAt !== 'number'
    ) {
      return undefined
    }
    if (now - parsed.savedAt > CACHED_PROFILE_TTL_MS || now - parsed.savedAt < -60_000) {
      storage.removeItem(CACHED_PROFILE_STORAGE_KEY)
      return undefined
    }
    return parsed.user
  } catch {
    return undefined
  }
}

export function writeCachedUserProfile(
  sessionKey: string,
  user: UserProfile,
  now: number = Date.now(),
  storage: Pick<Storage, 'setItem'> | null = getSafeStorage('local'),
): void {
  if (!sessionKey || !storage) return
  try {
    const payload: CachedProfileEnvelope = {
      sessionKey,
      user,
      savedAt: now,
    }
    storage.setItem(CACHED_PROFILE_STORAGE_KEY, JSON.stringify(payload))
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function clearCachedUserProfile(
  storage: Pick<Storage, 'removeItem'> | null = getSafeStorage('local'),
): void {
  if (!storage) return
  try {
    storage.removeItem(CACHED_PROFILE_STORAGE_KEY)
  } catch {
    // Ignore storage errors
  }
}
