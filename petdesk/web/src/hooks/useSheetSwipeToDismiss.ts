import { useEffect, useRef, type RefObject } from 'react'
import { blurActiveFormControl } from './useBodyScrollLock'
import {
  computeBackdropOpacity,
  evaluateSheetSwipeMove,
  isSheetSwipeBlockedTarget,
  shouldDismissSheetSwipe,
} from '../lib/sheetSwipe'

const SHEET_EASE = 'cubic-bezier(0.32, 0.72, 0, 1)'
const DISMISS_DURATION_MS = 220
const SNAP_BACK_DURATION_MS = 240

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  )
}

function finishRunningAnimations(el: HTMLElement | null) {
  if (!el || typeof el.getAnimations !== 'function') return
  for (const anim of el.getAnimations()) {
    try {
      anim.finish()
    } catch {
      // Ignore animations that cannot be finished synchronously
    }
  }
}

function hasScrolledAncestorWithin(target: EventTarget | null, boundary: HTMLElement): boolean {
  if (!(target instanceof HTMLElement)) return false
  let node: HTMLElement | null = target
  while (node && node !== boundary) {
    if (node.scrollTop > 1 && node.scrollHeight > node.clientHeight + 1) {
      return true
    }
    node = node.parentElement
  }
  if (boundary.scrollTop > 1 && boundary.scrollHeight > boundary.clientHeight + 1) {
    return true
  }
  return false
}

function isBlockedElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return isSheetSwipeBlockedTarget(
    target.tagName,
    target.isContentEditable,
    Boolean(target.closest('[data-sheet-no-drag]')),
  )
}

export interface UseSheetSwipeToDismissOptions {
  /** Whether the sheet portal is currently open and rendered */
  open: boolean
  /** Called immediately once the swipe-down exit transition finishes */
  onDismiss: () => void
  /** Temporarily disable swipe dismissal (e.g. while submitting or already closing) */
  disabled?: boolean
  /** Optional guard evaluated at gesture start (e.g. disable on desktop side-drawer layout) */
  canStart?: () => boolean
}

export interface UseSheetSwipeToDismissResult {
  backdropRef: RefObject<HTMLDivElement | null>
  sheetRef: RefObject<HTMLDivElement | null>
}

/**
 * Enables native-feeling 60fps swipe-down-to-dismiss on bottom sheets and modals:
 * - Touch drag from any `[data-sheet-drag-handle]` header/grabber (always active)
 * - Touch drag from anywhere in the sheet body when scrolled to the top (`scrollTop <= 1`)
 * - Mouse drag from `[data-sheet-drag-handle]` for desktop/trackpad testing & convenience
 * - Smooth 1:1 follow, progressive backdrop fade, flick-velocity detection, and spring snap-back
 */
export function useSheetSwipeToDismiss({
  open,
  onDismiss,
  disabled = false,
  canStart,
}: UseSheetSwipeToDismissOptions): UseSheetSwipeToDismissResult {
  const backdropRef = useRef<HTMLDivElement | null>(null)
  const sheetRef = useRef<HTMLDivElement | null>(null)

  const onDismissRef = useRef(onDismiss)
  const disabledRef = useRef(disabled)
  const canStartRef = useRef(canStart)

  // Keep latest callbacks/flags readable by native DOM listeners without re-binding (AGENTS.md 4.6)
  useEffect(() => {
    onDismissRef.current = onDismiss
    disabledRef.current = disabled
    canStartRef.current = canStart
  })

  // External native DOM touch & mouse gesture listeners (AGENTS.md Section 4.6)
  useEffect(() => {
    if (!open) return
    const sheetEl = sheetRef.current
    if (!sheetEl) return

    let tracking = false
    let dragging = false
    let dismissing = false
    let fromDragHandle = false
    let dragMode: 'touch' | 'mouse' | null = null
    let startX = 0
    let startY = 0
    let lastY = 0
    let lastTime = 0
    let velocityY = 0
    let currentOffsetY = 0
    let sheetHeight = 0
    let snapBackTimer: number | null = null
    let dismissTimer: number | null = null
    let suppressClickTimer: number | null = null
    let activeClickSwallower: ((e: MouseEvent) => void) | null = null
    let dismissHandler: ((e: TransitionEvent) => void) | null = null
    let disposed = false

    const clearSuppressClick = () => {
      if (suppressClickTimer !== null) {
        window.clearTimeout(suppressClickTimer)
        suppressClickTimer = null
      }
      if (activeClickSwallower) {
        window.removeEventListener('click', activeClickSwallower, true)
        activeClickSwallower = null
      }
    }

    const clearSnapBackTimer = () => {
      if (snapBackTimer !== null) {
        window.clearTimeout(snapBackTimer)
        snapBackTimer = null
      }
    }

    const clearDismissCleanup = () => {
      if (dismissTimer !== null) {
        window.clearTimeout(dismissTimer)
        dismissTimer = null
      }
      if (dismissHandler) {
        sheetEl.removeEventListener('transitionend', dismissHandler)
        dismissHandler = null
      }
    }

    const clearInlineDragStyles = () => {
      const backdropEl = backdropRef.current
      sheetEl.style.transition = ''
      sheetEl.style.transform = ''
      sheetEl.style.willChange = ''
      if (backdropEl) {
        backdropEl.style.transition = ''
        backdropEl.style.opacity = ''
      }
    }

    const suppressTrailingClick = () => {
      clearSuppressClick()
      const swallowClick = (clickEvent: MouseEvent) => {
        clickEvent.preventDefault()
        clickEvent.stopPropagation()
        clearSuppressClick()
      }
      activeClickSwallower = swallowClick
      window.addEventListener('click', swallowClick, true)
      suppressClickTimer = window.setTimeout(clearSuppressClick, 120)
    }

    const beginDragVisuals = () => {
      const backdropEl = backdropRef.current
      clearSnapBackTimer()
      finishRunningAnimations(sheetEl)
      finishRunningAnimations(backdropEl)
      sheetEl.style.transition = 'none'
      sheetEl.style.willChange = 'transform'
      if (backdropEl) {
        backdropEl.style.transition = 'none'
      }
    }

    const applyDragOffset = (offsetY: number) => {
      const backdropEl = backdropRef.current
      currentOffsetY = offsetY
      sheetEl.style.transform = `translate3d(0, ${offsetY}px, 0)`
      if (backdropEl) {
        backdropEl.style.opacity = String(computeBackdropOpacity(offsetY, sheetHeight))
      }
    }

    const animateSnapBack = () => {
      const backdropEl = backdropRef.current
      const durationMs = prefersReducedMotion() ? 1 : SNAP_BACK_DURATION_MS
      sheetEl.style.transition = `transform ${durationMs}ms ${SHEET_EASE}`
      sheetEl.style.transform = 'translate3d(0, 0, 0)'
      if (backdropEl) {
        backdropEl.style.transition = `opacity ${Math.min(durationMs, 200)}ms ease-out`
        backdropEl.style.opacity = '1'
      }
      clearSnapBackTimer()
      snapBackTimer = window.setTimeout(() => {
        snapBackTimer = null
        if (!dragging && !dismissing && !disposed) {
          clearInlineDragStyles()
        }
      }, durationMs + 40)
    }

    const animateDismiss = () => {
      const backdropEl = backdropRef.current
      dismissing = true
      blurActiveFormControl()
      const durationMs = prefersReducedMotion() ? 1 : DISMISS_DURATION_MS
      const rect = sheetEl.getBoundingClientRect()
      const exitY =
        rect.height > 0 && window.innerHeight > 0
          ? `${Math.ceil(currentOffsetY + Math.max(0, window.innerHeight - rect.top) + 24)}px`
          : '100%'

      sheetEl.style.pointerEvents = 'none'
      sheetEl.style.transition = `transform ${durationMs}ms ${SHEET_EASE}`
      sheetEl.style.transform = `translate3d(0, ${exitY}, 0)`

      if (backdropEl) {
        backdropEl.style.pointerEvents = 'none'
        backdropEl.style.transition = `opacity ${Math.min(durationMs, 200)}ms ease-in`
        backdropEl.style.opacity = '0'
      }

      let finished = false
      const finishDismiss = () => {
        if (finished || disposed) return
        finished = true
        clearDismissCleanup()
        onDismissRef.current()
      }

      dismissHandler = (e: TransitionEvent) => {
        if (e.target === sheetEl && e.propertyName === 'transform') {
          finishDismiss()
        }
      }
      sheetEl.addEventListener('transitionend', dismissHandler)
      dismissTimer = window.setTimeout(finishDismiss, durationMs + 60)
    }

    const finishGesture = (cancelled: boolean) => {
      const wasDragging = dragging
      const wasMouse = dragMode === 'mouse'
      tracking = false
      dragging = false
      dragMode = null

      if (!wasDragging) return
      if (wasMouse) suppressTrailingClick()

      if (
        !cancelled &&
        !disabledRef.current &&
        shouldDismissSheetSwipe({
          offsetY: currentOffsetY,
          sheetHeight,
          velocityY,
        })
      ) {
        animateDismiss()
      } else {
        animateSnapBack()
      }
    }

    const updateVelocity = (nextY: number) => {
      const now = performance.now()
      const dt = now - lastTime
      if (dt > 0) {
        const instantVelocity = (nextY - lastY) / dt
        velocityY = velocityY * 0.4 + instantVelocity * 0.6
        lastY = nextY
        lastTime = now
      }
    }

    const onTouchStart = (e: TouchEvent) => {
      if (disabledRef.current || dismissing || e.touches.length !== 1) return
      if (canStartRef.current && !canStartRef.current()) return
      if (isBlockedElement(e.target)) return

      const targetEl = e.target instanceof HTMLElement ? e.target : null
      const inHandle = Boolean(targetEl?.closest('[data-sheet-drag-handle]'))
      if (!inHandle && hasScrolledAncestorWithin(e.target, sheetEl)) return

      const touch = e.touches[0]
      if (!touch) return

      tracking = true
      dragging = false
      dragMode = 'touch'
      fromDragHandle = inHandle
      startX = touch.clientX
      startY = touch.clientY
      lastY = touch.clientY
      lastTime = performance.now()
      velocityY = 0
      currentOffsetY = 0
      sheetHeight = sheetEl.getBoundingClientRect().height || window.innerHeight * 0.85
    }

    const onTouchMove = (e: TouchEvent) => {
      if (!tracking || dragMode !== 'touch' || dismissing) return
      if (disabledRef.current || e.touches.length !== 1) {
        finishGesture(true)
        return
      }

      const touch = e.touches[0]
      if (!touch) return

      const result = evaluateSheetSwipeMove({
        startX,
        startY,
        currentX: touch.clientX,
        currentY: touch.clientY,
        isDragging: dragging,
        fromDragHandle,
        hasScrolledAncestor: !fromDragHandle && hasScrolledAncestorWithin(e.target, sheetEl),
      })

      if (result.status === 'cancel') {
        tracking = false
        dragMode = null
        return
      }
      if (result.status === 'wait') return

      if (!dragging) {
        dragging = true
        beginDragVisuals()
      }

      if (e.cancelable) {
        e.preventDefault()
      }

      updateVelocity(touch.clientY)
      applyDragOffset(result.offsetY)
    }

    const onTouchEnd = () => {
      if (!tracking || dragMode !== 'touch') return
      finishGesture(false)
    }

    const onTouchCancel = () => {
      if (!tracking || dragMode !== 'touch') return
      finishGesture(true)
    }

    // Mouse drag on the drag handle strip for desktop & trackpad convenience
    const onMouseMove = (e: MouseEvent) => {
      if (!tracking || dragMode !== 'mouse' || dismissing) return
      if (disabledRef.current) {
        window.removeEventListener('mousemove', onMouseMove)
        window.removeEventListener('mouseup', onMouseUp)
        finishGesture(true)
        return
      }

      const result = evaluateSheetSwipeMove({
        startX,
        startY,
        currentX: e.clientX,
        currentY: e.clientY,
        isDragging: dragging,
        fromDragHandle: true,
        hasScrolledAncestor: false,
      })

      if (result.status === 'cancel') {
        tracking = false
        dragMode = null
        window.removeEventListener('mousemove', onMouseMove)
        window.removeEventListener('mouseup', onMouseUp)
        return
      }
      if (result.status === 'wait') return

      if (!dragging) {
        dragging = true
        beginDragVisuals()
      }

      e.preventDefault()
      updateVelocity(e.clientY)
      applyDragOffset(result.offsetY)
    }

    const onMouseUp = () => {
      window.removeEventListener('mousemove', onMouseMove)
      window.removeEventListener('mouseup', onMouseUp)
      if (!tracking || dragMode !== 'mouse') return
      finishGesture(false)
    }

    const onMouseDown = (e: MouseEvent) => {
      if (e.button !== 0 || disabledRef.current || dismissing) return
      if (canStartRef.current && !canStartRef.current()) return
      if (isBlockedElement(e.target)) return

      const targetEl = e.target instanceof HTMLElement ? e.target : null
      if (!targetEl?.closest('[data-sheet-drag-handle]')) return

      tracking = true
      dragging = false
      dragMode = 'mouse'
      fromDragHandle = true
      startX = e.clientX
      startY = e.clientY
      lastY = e.clientY
      lastTime = performance.now()
      velocityY = 0
      currentOffsetY = 0
      sheetHeight = sheetEl.getBoundingClientRect().height || window.innerHeight * 0.85

      window.addEventListener('mousemove', onMouseMove)
      window.addEventListener('mouseup', onMouseUp)
    }

    sheetEl.addEventListener('touchstart', onTouchStart, { passive: true })
    sheetEl.addEventListener('touchmove', onTouchMove, { passive: false })
    sheetEl.addEventListener('touchend', onTouchEnd, { passive: true })
    sheetEl.addEventListener('touchcancel', onTouchCancel, { passive: true })
    sheetEl.addEventListener('mousedown', onMouseDown)

    return () => {
      disposed = true
      clearSnapBackTimer()
      clearDismissCleanup()
      clearSuppressClick()
      sheetEl.removeEventListener('touchstart', onTouchStart)
      sheetEl.removeEventListener('touchmove', onTouchMove)
      sheetEl.removeEventListener('touchend', onTouchEnd)
      sheetEl.removeEventListener('touchcancel', onTouchCancel)
      sheetEl.removeEventListener('mousedown', onMouseDown)
      window.removeEventListener('mousemove', onMouseMove)
      window.removeEventListener('mouseup', onMouseUp)
    }
  }, [open])

  return { backdropRef, sheetRef }
}
