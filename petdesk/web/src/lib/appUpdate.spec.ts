import { describe, expect, it, vi } from 'vitest'
import {
  AUTO_RELOAD_COOLDOWN_MS,
  MANUAL_RELOAD_COOLDOWN_MS,
  VERSION_CHECK_MIN_INTERVAL_MS,
  canReloadForBuild,
  createAppUpdateController,
  isBuildUpdateAvailable,
  isSafeToAutoReload,
  parseRemoteBuildId,
  recordReloadForBuild,
} from './appUpdate'

function createMemoryStorage(): Pick<Storage, 'getItem' | 'setItem'> {
  const map = new Map<string, string>()
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value)
    },
  }
}

describe('parseRemoteBuildId', () => {
  it('extracts a trimmed buildId from a valid version manifest payload', () => {
    expect(parseRemoteBuildId({ buildId: 'abc123-xyz', builtAt: '2026-12-26T00:00:00Z' })).toBe(
      'abc123-xyz',
    )
    expect(parseRemoteBuildId({ buildId: '  abc123  ' })).toBe('abc123')
  })

  it('returns null for missing, blank, or malformed payloads', () => {
    expect(parseRemoteBuildId(null)).toBeNull()
    expect(parseRemoteBuildId('abc123')).toBeNull()
    expect(parseRemoteBuildId({})).toBeNull()
    expect(parseRemoteBuildId({ buildId: '   ' })).toBeNull()
    expect(parseRemoteBuildId({ buildId: 42 })).toBeNull()
  })
})

describe('isBuildUpdateAvailable', () => {
  it('detects updates only when non-dev build IDs differ', () => {
    expect(isBuildUpdateAvailable('build-1', 'build-2')).toBe(true)
    expect(isBuildUpdateAvailable('build-1', 'build-1')).toBe(false)
    expect(isBuildUpdateAvailable('build-1', null)).toBe(false)
    expect(isBuildUpdateAvailable('dev', 'build-2')).toBe(false)
    expect(isBuildUpdateAvailable('', 'build-2')).toBe(false)
  })
})

describe('reload cooldown loop guard', () => {
  it('blocks repeated reloads for the same build within cooldown and allows after cooldown or for a newer build', () => {
    const storage = createMemoryStorage()
    const t0 = 1_700_000_000_000

    expect(
      canReloadForBuild({
        storage,
        targetBuildId: 'build-2',
        now: t0,
        cooldownMs: AUTO_RELOAD_COOLDOWN_MS,
      }),
    ).toBe(true)

    recordReloadForBuild(storage, 'build-2', t0)

    expect(
      canReloadForBuild({
        storage,
        targetBuildId: 'build-2',
        now: t0 + AUTO_RELOAD_COOLDOWN_MS - 1,
        cooldownMs: AUTO_RELOAD_COOLDOWN_MS,
      }),
    ).toBe(false)

    // Newer build bypasses previous build's cooldown
    expect(
      canReloadForBuild({
        storage,
        targetBuildId: 'build-3',
        now: t0 + 1_000,
        cooldownMs: AUTO_RELOAD_COOLDOWN_MS,
      }),
    ).toBe(true)

    // Same build is allowed again once cooldown expires
    expect(
      canReloadForBuild({
        storage,
        targetBuildId: 'build-2',
        now: t0 + AUTO_RELOAD_COOLDOWN_MS,
        cooldownMs: AUTO_RELOAD_COOLDOWN_MS,
      }),
    ).toBe(true)
  })

  it('recovers gracefully when storage contains corrupted JSON or throws', () => {
    const brokenStorage: Pick<Storage, 'getItem' | 'setItem'> = {
      getItem: () => '{bad-json',
      setItem: () => {
        throw new Error('QuotaExceededError')
      },
    }

    expect(
      canReloadForBuild({
        storage: brokenStorage,
        targetBuildId: 'build-2',
        now: 1000,
        cooldownMs: 60_000,
      }),
    ).toBe(true)
    expect(() => recordReloadForBuild(brokenStorage, 'build-2', 1000)).not.toThrow()
  })
})

describe('isSafeToAutoReload', () => {
  const safeBase = {
    isBodyScrollLocked: false,
    hasPendingUploads: false,
    isEditingInput: false,
    hasUnsavedTextDraft: false,
    pathname: '/feed',
  }

  it('allows auto-reload when idle on standard app routes', () => {
    expect(isSafeToAutoReload(safeBase)).toBe(true)
    expect(isSafeToAutoReload({ ...safeBase, pathname: '/calendar' })).toBe(true)
  })

  it('blocks auto-reload when a modal/sheet, upload, input focus, unsaved draft, or auth route is active', () => {
    expect(isSafeToAutoReload({ ...safeBase, isBodyScrollLocked: true })).toBe(false)
    expect(isSafeToAutoReload({ ...safeBase, hasPendingUploads: true })).toBe(false)
    expect(isSafeToAutoReload({ ...safeBase, isEditingInput: true })).toBe(false)
    expect(isSafeToAutoReload({ ...safeBase, hasUnsavedTextDraft: true })).toBe(false)
    expect(isSafeToAutoReload({ ...safeBase, pathname: '/login' })).toBe(false)
    expect(isSafeToAutoReload({ ...safeBase, pathname: '/r/PET123' })).toBe(false)
  })
})

describe('createAppUpdateController', () => {
  function makeController(overrides?: {
    currentBuildId?: string
    remoteBuildId?: string | null
    fetchOk?: boolean
    isOnline?: boolean
    safeToAutoReload?: boolean
    hasPendingUploads?: boolean
    startTime?: number
  }) {
    let now = overrides?.startTime ?? 1_700_000_000_000
    let online = overrides?.isOnline ?? true
    let safe = overrides?.safeToAutoReload ?? true
    let uploading = overrides?.hasPendingUploads ?? false
    let remote = overrides?.remoteBuildId === undefined ? 'build-2' : overrides.remoteBuildId
    const storage = createMemoryStorage()
    const reload = vi.fn()
    const navigate = vi.fn()
    const fetchMock = vi.fn(async () => {
      if (overrides?.fetchOk === false) {
        return { ok: false, json: async () => ({}) } as Response
      }
      return {
        ok: true,
        json: async () => (remote === null ? {} : { buildId: remote }),
      } as Response
    })

    const controller = createAppUpdateController({
      currentBuildId: overrides?.currentBuildId ?? 'build-1',
      fetchImpl: fetchMock,
      storage,
      now: () => now,
      isOnline: () => online,
      isSafeToReload: () => safe,
      hasPendingUploads: () => uploading,
      reload,
      navigate,
    })

    return {
      controller,
      fetchMock,
      reload,
      navigate,
      advanceTime: (ms: number) => {
        now += ms
      },
      setOnline: (value: boolean) => {
        online = value
      },
      setSafe: (value: boolean) => {
        safe = value
      },
      setUploading: (value: boolean) => {
        uploading = value
      },
      setRemote: (value: string | null) => {
        remote = value
      },
    }
  }

  it('reloads immediately on pull-to-refresh when a new build is deployed and prevents reload loops', async () => {
    const ctx = makeController({ currentBuildId: 'build-1', remoteBuildId: 'build-2' })

    const reloaded = await ctx.controller.reloadIfUpdateAvailable({
      forceCheck: true,
      ignoreIdleCheck: true,
      cooldownMs: MANUAL_RELOAD_COOLDOWN_MS,
    })

    expect(reloaded).toBe(true)
    expect(ctx.reload).toHaveBeenCalledTimes(1)
    expect(ctx.fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/^\/version\.json\?t=\d+$/),
      expect.objectContaining({ cache: 'no-store' }),
    )

    // Immediate retry for the exact same build is blocked by cooldown guard
    const reloadedAgain = await ctx.controller.reloadIfUpdateAvailable({
      forceCheck: true,
      ignoreIdleCheck: true,
      cooldownMs: MANUAL_RELOAD_COOLDOWN_MS,
    })
    expect(reloadedAgain).toBe(false)
    expect(ctx.reload).toHaveBeenCalledTimes(1)
  })

  it('does not reload when remote build matches current build or while offline', async () => {
    const ctx = makeController({ currentBuildId: 'build-1', remoteBuildId: 'build-1' })
    const reloaded = await ctx.controller.reloadIfUpdateAvailable({
      forceCheck: true,
      ignoreIdleCheck: true,
    })
    expect(reloaded).toBe(false)
    expect(ctx.reload).not.toHaveBeenCalled()

    ctx.setRemote('build-2')
    ctx.setOnline(false)
    const offlineCheck = await ctx.controller.checkForUpdate({ force: true })
    expect(offlineCheck).toEqual({ updateAvailable: false, remoteBuildId: null })
  })

  it('defers auto-reload when user is editing or has a modal open, then silently hard-navigates on tab switch', async () => {
    const ctx = makeController({
      currentBuildId: 'build-1',
      remoteBuildId: 'build-2',
      safeToAutoReload: false,
    })

    ctx.advanceTime(VERSION_CHECK_MIN_INTERVAL_MS + 1)
    const autoReloaded = await ctx.controller.reloadIfUpdateAvailable({
      forceCheck: false,
      ignoreIdleCheck: false,
    })

    expect(autoReloaded).toBe(false)
    expect(ctx.reload).not.toHaveBeenCalled()
    expect(ctx.controller.getPendingBuildId()).toBe('build-2')

    // When user switches bottom-nav tab, pending update triggers a clean hard navigation
    const intercepted = ctx.controller.consumePendingUpdateForNavigation('/calendar')
    expect(intercepted).toBe(true)
    expect(ctx.navigate).toHaveBeenCalledWith('/calendar')
  })

  it('never reloads or hard-navigates while an optimistic upload is pending', async () => {
    const ctx = makeController({
      currentBuildId: 'build-1',
      remoteBuildId: 'build-2',
      hasPendingUploads: true,
    })

    const reloaded = await ctx.controller.reloadIfUpdateAvailable({
      forceCheck: true,
      ignoreIdleCheck: true,
    })
    expect(reloaded).toBe(false)
    expect(ctx.reload).not.toHaveBeenCalled()
    expect(ctx.controller.getPendingBuildId()).toBe('build-2')

    expect(ctx.controller.consumePendingUpdateForNavigation('/profile')).toBe(false)
    expect(ctx.navigate).not.toHaveBeenCalled()

    // Once upload completes, tab switch applies the pending update
    ctx.setUploading(false)
    expect(ctx.controller.consumePendingUpdateForNavigation('/profile')).toBe(true)
    expect(ctx.navigate).toHaveBeenCalledWith('/profile')
  })

  it('throttles non-forced checks within the minimum interval and honors forced checks immediately', async () => {
    const ctx = makeController({ currentBuildId: 'build-1', remoteBuildId: 'build-1' })

    // Within throttle window since construction, non-forced check skips fetch
    await ctx.controller.checkForUpdate({ force: false })
    expect(ctx.fetchMock).toHaveBeenCalledTimes(0)

    // Forced check (pull-to-refresh) always hits /version.json
    await ctx.controller.checkForUpdate({ force: true })
    expect(ctx.fetchMock).toHaveBeenCalledTimes(1)

    // Non-forced check after interval elapses hits /version.json again
    ctx.advanceTime(VERSION_CHECK_MIN_INTERVAL_MS)
    await ctx.controller.checkForUpdate({ force: false })
    expect(ctx.fetchMock).toHaveBeenCalledTimes(2)
  })

  it('reloads once on Vite preload error and guards against reload loops', () => {
    const ctx = makeController({ currentBuildId: 'build-1', remoteBuildId: 'build-1' })

    expect(ctx.controller.handlePreloadError()).toBe(true)
    expect(ctx.reload).toHaveBeenCalledTimes(1)

    // Second preload error inside cooldown does not infinite-loop
    expect(ctx.controller.handlePreloadError()).toBe(false)
    expect(ctx.reload).toHaveBeenCalledTimes(1)
  })

  it('reloads a previously deferred update immediately once safe without waiting for throttle', async () => {
    const ctx = makeController({
      currentBuildId: 'build-1',
      remoteBuildId: 'build-2',
      safeToAutoReload: false,
    })

    // Background poll discovers build-2 while user is busy
    ctx.advanceTime(VERSION_CHECK_MIN_INTERVAL_MS + 1)
    await ctx.controller.checkForUpdate({ force: false })
    expect(ctx.controller.getPendingBuildId()).toBe('build-2')

    // 2 seconds later (inside throttle window), user becomes idle and resumes app
    ctx.advanceTime(2_000)
    ctx.setSafe(true)
    const reloaded = await ctx.controller.reloadIfUpdateAvailable({
      forceCheck: false,
      ignoreIdleCheck: false,
    })
    expect(reloaded).toBe(true)
    expect(ctx.reload).toHaveBeenCalledTimes(1)
  })

  it('ignores non-ok HTTP responses and rejects non-internal navigation URLs', async () => {
    const ctx = makeController({
      currentBuildId: 'build-1',
      remoteBuildId: 'build-2',
      fetchOk: false,
    })

    const res = await ctx.controller.checkForUpdate({ force: true })
    expect(res).toEqual({ updateAvailable: false, remoteBuildId: null })

    const openCtx = makeController({ currentBuildId: 'build-1', remoteBuildId: 'build-2' })
    await openCtx.controller.checkForUpdate({ force: true })
    expect(openCtx.controller.consumePendingUpdateForNavigation('https://evil.example')).toBe(false)
    expect(openCtx.controller.consumePendingUpdateForNavigation('//evil.example')).toBe(false)
    expect(openCtx.navigate).not.toHaveBeenCalled()
  })
})
