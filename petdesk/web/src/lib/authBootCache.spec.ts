import { describe, expect, it } from 'vitest'
import type { UserProfile } from './api'
import {
  AUTH_REDIRECT_PENDING_TTL_MS,
  CACHED_PROFILE_TTL_MS,
  clearAuthRedirectPending,
  clearCachedUserProfile,
  hasAuthRedirectPending,
  markAuthRedirectPending,
  readCachedUserProfile,
  writeCachedUserProfile,
} from './authBootCache'

function createMemoryStorage(): Storage {
  const map = new Map<string, string>()
  return {
    get length() {
      return map.size
    },
    clear: () => map.clear(),
    getItem: (key: string) => map.get(key) ?? null,
    key: (index: number) => Array.from(map.keys())[index] ?? null,
    removeItem: (key: string) => {
      map.delete(key)
    },
    setItem: (key: string, value: string) => {
      map.set(key, value)
    },
  }
}

const SAMPLE_USER: UserProfile = {
  id: 'usr_1',
  firebaseUid: 'fb_1',
  email: 'marcus@example.com',
  displayName: 'Marcus',
  avatarUrl: null,
  bio: null,
  postsCount: 2,
  followersCount: 5,
  followingCount: 3,
}

describe('authBootCache', () => {
  it('tracks pending OAuth redirect flag with expiry and clear support', () => {
    const storage = createMemoryStorage()
    const t0 = 1_700_000_000_000

    expect(hasAuthRedirectPending(t0, storage)).toBe(false)

    markAuthRedirectPending(t0, storage)
    expect(hasAuthRedirectPending(t0 + 10_000, storage)).toBe(true)

    expect(hasAuthRedirectPending(t0 + AUTH_REDIRECT_PENDING_TTL_MS + 1, storage)).toBe(false)

    markAuthRedirectPending(t0, storage)
    clearAuthRedirectPending(storage)
    expect(hasAuthRedirectPending(t0 + 1000, storage)).toBe(false)
  })

  it('caches and hydrates UserProfile only for the matching sessionKey within TTL', () => {
    const storage = createMemoryStorage()
    const t0 = 1_700_000_000_000

    writeCachedUserProfile('fb_1', SAMPLE_USER, t0, storage)

    expect(readCachedUserProfile('fb_1', t0 + 5_000, storage)).toEqual(SAMPLE_USER)
    expect(readCachedUserProfile('fb_other', t0 + 5_000, storage)).toBeUndefined()
    expect(readCachedUserProfile(null, t0 + 5_000, storage)).toBeUndefined()
    expect(readCachedUserProfile('fb_1', t0 + CACHED_PROFILE_TTL_MS + 1, storage)).toBeUndefined()

    writeCachedUserProfile('fb_1', SAMPLE_USER, t0, storage)
    clearCachedUserProfile(storage)
    expect(readCachedUserProfile('fb_1', t0 + 1000, storage)).toBeUndefined()
  })
})
