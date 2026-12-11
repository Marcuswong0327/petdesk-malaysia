import { describe, expect, it } from 'vitest'
import {
  computePullDistance,
  evaluatePullMove,
  isPullBlockedTarget,
  shouldAutoPollFeed,
} from './pullToRefresh'

describe('computePullDistance', () => {
  it('returns 0 for non-positive or non-finite downward travel', () => {
    expect(computePullDistance(0)).toBe(0)
    expect(computePullDistance(-45)).toBe(0)
    expect(computePullDistance(Number.NaN)).toBe(0)
    expect(computePullDistance(Number.POSITIVE_INFINITY)).toBe(0)
  })

  it('applies rubber-band damping and caps pull distance below 108px', () => {
    expect(computePullDistance(110)).toBe(54)
    expect(computePullDistance(130)).toBe(58.5)
    expect(computePullDistance(220)).toBe(72)
    expect(computePullDistance(10_000)).toBe(106.8)
    expect(computePullDistance(10_000)).toBeLessThan(108)
  })
})

describe('evaluatePullMove', () => {
  const base = {
    startX: 100,
    startY: 100,
    currentX: 100,
    currentY: 230,
    scrollTop: 0,
    isLocked: false,
    isRefreshing: false,
    isDragging: false,
  }

  it('ignores gestures when scrolled down, body-locked, or already refreshing', () => {
    expect(evaluatePullMove({ ...base, scrollTop: 12 })).toEqual({ status: 'ignore' })
    expect(evaluatePullMove({ ...base, isLocked: true })).toEqual({ status: 'ignore' })
    expect(evaluatePullMove({ ...base, isRefreshing: true })).toEqual({ status: 'ignore' })
  })

  it('cancels upward swipes and horizontal swipes before drag starts', () => {
    expect(evaluatePullMove({ ...base, currentY: 80 })).toEqual({ status: 'cancel' })
    expect(evaluatePullMove({ ...base, currentX: 160, currentY: 130 })).toEqual({
      status: 'cancel',
    })
  })

  it('waits until vertical travel exceeds the activation slop', () => {
    expect(evaluatePullMove({ ...base, currentY: 108 })).toEqual({ status: 'wait' })
  })

  it('reports pulling before threshold and ready once crossing threshold', () => {
    const pulling = evaluatePullMove({ ...base, currentY: 210 })
    expect(pulling).toEqual({
      status: 'pull',
      pullDistance: 54,
      progress: 0.93,
      ready: false,
    })

    const ready = evaluatePullMove({ ...base, currentY: 230 })
    expect(ready).toEqual({
      status: 'pull',
      pullDistance: 58.5,
      progress: 1,
      ready: true,
    })
  })

  it('keeps an active drag alive despite mild horizontal thumb drift', () => {
    const dragging = evaluatePullMove({
      ...base,
      isDragging: true,
      currentX: 190,
      currentY: 230,
    })
    expect(dragging).toEqual({
      status: 'pull',
      pullDistance: 58.5,
      progress: 1,
      ready: true,
    })
  })
})

describe('shouldAutoPollFeed', () => {
  it('enables polling on page 1 when idle and not searching', () => {
    expect(
      shouldAutoPollFeed({ pageCount: 0, hasOptimisticItems: false, isSearchActive: false }),
    ).toBe(true)
    expect(
      shouldAutoPollFeed({ pageCount: 1, hasOptimisticItems: false, isSearchActive: false }),
    ).toBe(true)
  })

  it('pauses polling when paginated past page 1, uploading optimistically, or searching', () => {
    expect(
      shouldAutoPollFeed({ pageCount: 2, hasOptimisticItems: false, isSearchActive: false }),
    ).toBe(false)
    expect(
      shouldAutoPollFeed({ pageCount: 1, hasOptimisticItems: true, isSearchActive: false }),
    ).toBe(false)
    expect(
      shouldAutoPollFeed({ pageCount: 1, hasOptimisticItems: false, isSearchActive: true }),
    ).toBe(false)
  })
})

describe('isPullBlockedTarget', () => {
  it('blocks form controls, contenteditable regions, and opted-out elements', () => {
    expect(isPullBlockedTarget('INPUT', false, false)).toBe(true)
    expect(isPullBlockedTarget('textarea', false, false)).toBe(true)
    expect(isPullBlockedTarget('SELECT', false, false)).toBe(true)
    expect(isPullBlockedTarget('DIV', true, false)).toBe(true)
    expect(isPullBlockedTarget('DIV', false, true)).toBe(true)
    expect(isPullBlockedTarget('ARTICLE', false, false)).toBe(false)
    expect(isPullBlockedTarget(null, false, false)).toBe(false)
  })
})
