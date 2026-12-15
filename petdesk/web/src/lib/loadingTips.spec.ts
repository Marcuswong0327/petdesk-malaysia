import { describe, expect, it, vi } from 'vitest'
import { DICTIONARIES } from '../i18n'
import {
  dismissBootSplash,
  getNextCyclingIndex,
  LOADING_MASCOTS,
  LOADING_TIP_KEYS,
  pickInitialIndex,
} from './loadingTips'

describe('loadingTips helpers', () => {
  it('provides non-empty localized loading tips across en, zh, and ms', () => {
    expect(LOADING_TIP_KEYS.length).toBeGreaterThanOrEqual(6)
    for (const key of LOADING_TIP_KEYS) {
      expect(DICTIONARIES.en[key].trim().length).toBeGreaterThan(10)
      expect(DICTIONARIES.zh[key].trim().length).toBeGreaterThan(5)
      expect(DICTIONARIES.ms[key].trim().length).toBeGreaterThan(10)
    }
  })

  it('defines cute Mochi mascots with valid configs', () => {
    expect(LOADING_MASCOTS.length).toBeGreaterThanOrEqual(3)
    const ids = new Set(LOADING_MASCOTS.map((m) => m.id))
    expect(ids.size).toBe(LOADING_MASCOTS.length)
  })

  it('picks bounded initial indices and cycles cleanly without going out of range', () => {
    expect(pickInitialIndex(8, () => 0)).toBe(0)
    expect(pickInitialIndex(8, () => 0.99)).toBe(7)
    expect(pickInitialIndex(0, () => 0.5)).toBe(0)

    expect(getNextCyclingIndex(0, 8)).toBe(1)
    expect(getNextCyclingIndex(7, 8)).toBe(0)
    expect(getNextCyclingIndex(0, 1)).toBe(0)
  })

  it('calls window.__petdeskBootSplash.dismiss safely when present', () => {
    const dismiss = vi.fn()
    const origWindow = globalThis.window
    const origDocument = globalThis.document
    try {
      Object.defineProperty(globalThis, 'window', {
        value: { __petdeskBootSplash: { dismiss } },
        configurable: true,
      })
      Object.defineProperty(globalThis, 'document', {
        value: { getElementById: vi.fn() },
        configurable: true,
      })
      dismissBootSplash()
      expect(dismiss).toHaveBeenCalledTimes(1)
    } finally {
      Object.defineProperty(globalThis, 'window', { value: origWindow, configurable: true })
      Object.defineProperty(globalThis, 'document', { value: origDocument, configurable: true })
    }
  })
})
