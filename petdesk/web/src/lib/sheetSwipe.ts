export const SHEET_SWIPE_ACTIVATE_SLOP = 8
export const SHEET_DISMISS_MAX_DISTANCE = 100
export const SHEET_DISMISS_MIN_DISTANCE = 56
export const SHEET_DISMISS_HEIGHT_RATIO = 0.2
export const SHEET_FLICK_MIN_DISTANCE = 36
export const SHEET_FLICK_VELOCITY_PX_PER_MS = 0.45

const BLOCKED_TARGET_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT', 'OPTION'])

export interface SheetSwipeMoveInput {
  startX: number
  startY: number
  currentX: number
  currentY: number
  isDragging: boolean
  fromDragHandle: boolean
  hasScrolledAncestor: boolean
}

export type SheetSwipeMoveResult =
  | { status: 'cancel' }
  | { status: 'wait' }
  | { status: 'drag'; offsetY: number }

export function computeSheetDismissThreshold(sheetHeight: number): number {
  if (!Number.isFinite(sheetHeight) || sheetHeight <= 0) {
    return SHEET_DISMISS_MAX_DISTANCE
  }
  const scaled = Math.round(sheetHeight * SHEET_DISMISS_HEIGHT_RATIO)
  return Math.max(SHEET_DISMISS_MIN_DISTANCE, Math.min(SHEET_DISMISS_MAX_DISTANCE, scaled))
}

export function computeBackdropOpacity(offsetY: number, sheetHeight: number): number {
  if (!Number.isFinite(offsetY) || offsetY <= 0) return 1
  const fadeRange =
    Number.isFinite(sheetHeight) && sheetHeight > 0 ? sheetHeight * 0.9 : 500
  const opacity = 1 - offsetY / fadeRange
  return Math.max(0, Math.min(1, Math.round(opacity * 1000) / 1000))
}

export function evaluateSheetSwipeMove(input: SheetSwipeMoveInput): SheetSwipeMoveResult {
  const deltaY = input.currentY - input.startY
  const deltaX = input.currentX - input.startX

  if (!input.isDragging) {
    if (!input.fromDragHandle && input.hasScrolledAncestor) {
      return { status: 'cancel' }
    }
    if (deltaY <= 0) {
      return { status: 'cancel' }
    }
    if (Math.abs(deltaX) > Math.abs(deltaY) * 1.15) {
      return { status: 'cancel' }
    }
    if (deltaY < SHEET_SWIPE_ACTIVATE_SLOP) {
      return { status: 'wait' }
    }
  }

  const offsetY = Math.max(0, Math.round(deltaY * 10) / 10)
  return { status: 'drag', offsetY }
}

export function shouldDismissSheetSwipe(input: {
  offsetY: number
  sheetHeight: number
  velocityY: number
}): boolean {
  if (!Number.isFinite(input.offsetY) || input.offsetY <= 0) return false

  if (input.offsetY >= computeSheetDismissThreshold(input.sheetHeight)) {
    return true
  }

  if (
    Number.isFinite(input.velocityY) &&
    input.offsetY >= SHEET_FLICK_MIN_DISTANCE &&
    input.velocityY >= SHEET_FLICK_VELOCITY_PX_PER_MS
  ) {
    return true
  }

  return false
}

export function isSheetSwipeBlockedTarget(
  tagName: string | null | undefined,
  isContentEditable: boolean,
  hasOptOutAncestor: boolean,
): boolean {
  if (isContentEditable || hasOptOutAncestor) return true
  if (!tagName) return false
  return BLOCKED_TARGET_TAGS.has(tagName.toUpperCase())
}
