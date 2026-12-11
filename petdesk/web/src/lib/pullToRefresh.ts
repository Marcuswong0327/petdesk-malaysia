export const PULL_REFRESH_THRESHOLD = 58
export const PULL_REFRESH_MAX = 108
export const PULL_REFRESH_RESISTANCE = 110
export const PULL_REFRESH_ACTIVATE_SLOP = 10

const BLOCKED_TARGET_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT', 'OPTION'])

export interface PullMoveInput {
  startX: number
  startY: number
  currentX: number
  currentY: number
  scrollTop: number
  isLocked: boolean
  isRefreshing: boolean
  isDragging: boolean
}

export type PullMoveResult =
  | { status: 'ignore' }
  | { status: 'cancel' }
  | { status: 'wait' }
  | { status: 'pull'; pullDistance: number; progress: number; ready: boolean }

export function computePullDistance(rawDeltaY: number): number {
  if (!Number.isFinite(rawDeltaY) || rawDeltaY <= 0) return 0
  const damped = (rawDeltaY * PULL_REFRESH_MAX) / (rawDeltaY + PULL_REFRESH_RESISTANCE)
  return Math.round(damped * 10) / 10
}

export function evaluatePullMove(input: PullMoveInput): PullMoveResult {
  if (input.isLocked || input.isRefreshing || input.scrollTop > 2) {
    return { status: 'ignore' }
  }

  const deltaY = input.currentY - input.startY
  const deltaX = input.currentX - input.startX

  if (deltaY <= 0) {
    return { status: 'cancel' }
  }

  if (!input.isDragging) {
    if (Math.abs(deltaX) > Math.abs(deltaY) * 1.1) {
      return { status: 'cancel' }
    }
    if (deltaY < PULL_REFRESH_ACTIVATE_SLOP) {
      return { status: 'wait' }
    }
  }

  const pullDistance = computePullDistance(deltaY)
  const progress = Math.min(1, Math.round((pullDistance / PULL_REFRESH_THRESHOLD) * 100) / 100)

  return {
    status: 'pull',
    pullDistance,
    progress,
    ready: pullDistance >= PULL_REFRESH_THRESHOLD,
  }
}

export function shouldAutoPollFeed(input: {
  pageCount: number
  hasOptimisticItems: boolean
  isSearchActive: boolean
}): boolean {
  if (input.pageCount > 1) return false
  if (input.hasOptimisticItems) return false
  if (input.isSearchActive) return false
  return true
}

export function isPullBlockedTarget(
  tagName: string | null | undefined,
  isContentEditable: boolean,
  hasOptOutAncestor: boolean,
): boolean {
  if (isContentEditable || hasOptOutAncestor) return true
  if (!tagName) return false
  return BLOCKED_TARGET_TAGS.has(tagName.toUpperCase())
}
