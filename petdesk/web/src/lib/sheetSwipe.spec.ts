import { describe, expect, it } from 'vitest'
import {
  computeBackdropOpacity,
  computeSheetDismissThreshold,
  evaluateSheetSwipeMove,
  isSheetSwipeBlockedTarget,
  shouldDismissSheetSwipe,
} from './sheetSwipe'

describe('computeSheetDismissThreshold', () => {
  it('scales with sheet height and clamps between 56px and 100px', () => {
    expect(computeSheetDismissThreshold(700)).toBe(100)
    expect(computeSheetDismissThreshold(400)).toBe(80)
    expect(computeSheetDismissThreshold(200)).toBe(56)
    expect(computeSheetDismissThreshold(0)).toBe(100)
    expect(computeSheetDismissThreshold(Number.NaN)).toBe(100)
  })
})

describe('computeBackdropOpacity', () => {
  it('stays 1 at rest and fades smoothly toward 0 while dragging down', () => {
    expect(computeBackdropOpacity(0, 600)).toBe(1)
    expect(computeBackdropOpacity(-20, 600)).toBe(1)
    expect(computeBackdropOpacity(270, 600)).toBe(0.5)
    expect(computeBackdropOpacity(600, 600)).toBe(0)
  })
})

describe('evaluateSheetSwipeMove', () => {
  const base = {
    startX: 120,
    startY: 100,
    currentX: 120,
    currentY: 160,
    isDragging: false,
    fromDragHandle: false,
    hasScrolledAncestor: false,
  }

  it('cancels when starting in a scrolled body container', () => {
    expect(evaluateSheetSwipeMove({ ...base, hasScrolledAncestor: true })).toEqual({
      status: 'cancel',
    })
  })

  it('allows dragging from the drag handle even if hasScrolledAncestor is true', () => {
    expect(
      evaluateSheetSwipeMove({ ...base, fromDragHandle: true, hasScrolledAncestor: true }),
    ).toEqual({
      status: 'drag',
      offsetY: 60,
    })
  })

  it('cancels upward swipes and horizontal swipes before drag activates', () => {
    expect(evaluateSheetSwipeMove({ ...base, currentY: 85 })).toEqual({ status: 'cancel' })
    expect(evaluateSheetSwipeMove({ ...base, currentX: 180, currentY: 130 })).toEqual({
      status: 'cancel',
    })
  })

  it('waits within tap slop so header button taps are never hijacked', () => {
    expect(evaluateSheetSwipeMove({ ...base, currentY: 106 })).toEqual({ status: 'wait' })
  })

  it('activates drag once downward slop is exceeded and clamps offset >= 0 while dragging', () => {
    expect(evaluateSheetSwipeMove({ ...base, currentY: 108 })).toEqual({
      status: 'drag',
      offsetY: 8,
    })
    expect(
      evaluateSheetSwipeMove({ ...base, isDragging: true, currentX: 220, currentY: 145 }),
    ).toEqual({
      status: 'drag',
      offsetY: 45,
    })
    expect(evaluateSheetSwipeMove({ ...base, isDragging: true, currentY: 80 })).toEqual({
      status: 'drag',
      offsetY: 0,
    })
  })
})

describe('shouldDismissSheetSwipe', () => {
  it('dismisses when dragged past distance threshold', () => {
    expect(shouldDismissSheetSwipe({ offsetY: 100, sheetHeight: 700, velocityY: 0.05 })).toBe(true)
    expect(shouldDismissSheetSwipe({ offsetY: 80, sheetHeight: 400, velocityY: 0 })).toBe(true)
    expect(shouldDismissSheetSwipe({ offsetY: 75, sheetHeight: 700, velocityY: 0.1 })).toBe(false)
  })

  it('dismisses on a quick downward flick even before the distance threshold', () => {
    expect(shouldDismissSheetSwipe({ offsetY: 42, sheetHeight: 700, velocityY: 0.6 })).toBe(true)
    expect(shouldDismissSheetSwipe({ offsetY: 20, sheetHeight: 700, velocityY: 0.9 })).toBe(false)
  })

  it('never dismisses for non-positive or invalid offsets', () => {
    expect(shouldDismissSheetSwipe({ offsetY: 0, sheetHeight: 700, velocityY: 1 })).toBe(false)
    expect(shouldDismissSheetSwipe({ offsetY: -10, sheetHeight: 700, velocityY: 1 })).toBe(false)
    expect(shouldDismissSheetSwipe({ offsetY: Number.NaN, sheetHeight: 700, velocityY: 1 })).toBe(
      false,
    )
  })
})

describe('isSheetSwipeBlockedTarget', () => {
  it('blocks form controls, contenteditable regions, and opted-out subtrees', () => {
    expect(isSheetSwipeBlockedTarget('INPUT', false, false)).toBe(true)
    expect(isSheetSwipeBlockedTarget('textarea', false, false)).toBe(true)
    expect(isSheetSwipeBlockedTarget('SELECT', false, false)).toBe(true)
    expect(isSheetSwipeBlockedTarget('OPTION', false, false)).toBe(true)
    expect(isSheetSwipeBlockedTarget('DIV', true, false)).toBe(true)
    expect(isSheetSwipeBlockedTarget('DIV', false, true)).toBe(true)
    expect(isSheetSwipeBlockedTarget('BUTTON', false, false)).toBe(false)
    expect(isSheetSwipeBlockedTarget(null, false, false)).toBe(false)
  })
})
