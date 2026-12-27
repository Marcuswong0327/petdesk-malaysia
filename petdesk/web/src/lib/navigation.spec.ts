import { afterEach, describe, expect, it, vi } from 'vitest'
import type { NavigateFunction } from 'react-router-dom'
import {
  consumeVetSummarySheetReopen,
  navigateBackOrFallback,
  requestVetSummarySheetReopen,
} from './navigation'

describe('navigateBackOrFallback', () => {
  const originalWindow = globalThis.window

  afterEach(() => {
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window
    } else {
      Object.defineProperty(globalThis, 'window', {
        value: originalWindow,
        configurable: true,
        writable: true,
      })
    }
  })

  it('calls navigate(-1) when React Router history has a prior entry (idx > 0)', () => {
    Object.defineProperty(globalThis, 'window', {
      value: { history: { state: { idx: 2 } } },
      configurable: true,
      writable: true,
    })
    const navigate = vi.fn() as unknown as NavigateFunction

    navigateBackOrFallback(navigate, '/feed')

    expect(navigate).toHaveBeenCalledTimes(1)
    expect(navigate).toHaveBeenCalledWith(-1)
  })

  it('replaces to the fallback route when opened directly (idx === 0 or missing)', () => {
    Object.defineProperty(globalThis, 'window', {
      value: { history: { state: { idx: 0 } } },
      configurable: true,
      writable: true,
    })
    const navigate = vi.fn() as unknown as NavigateFunction

    navigateBackOrFallback(navigate, '/feed')

    expect(navigate).toHaveBeenCalledTimes(1)
    expect(navigate).toHaveBeenCalledWith('/feed', { replace: true })
  })
})

describe('Vet Summary sheet reopen handoff', () => {
  it('returns the requested petId during the same tick and clears after microtask', async () => {
    requestVetSummarySheetReopen('pet-teddy')
    expect(consumeVetSummarySheetReopen()).toBe('pet-teddy')
    // StrictMode second synchronous initializer call still observes the same petId
    expect(consumeVetSummarySheetReopen()).toBe('pet-teddy')

    await Promise.resolve()
    expect(consumeVetSummarySheetReopen()).toBeNull()
  })
})
