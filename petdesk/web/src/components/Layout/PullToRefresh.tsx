import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AlertCircle, ArrowDown, Check, Loader2 } from 'lucide-react'
import { useLanguage } from '../../contexts/LanguageContext'
import { isBodyScrollLocked } from '../../hooks/useBodyScrollLock'
import {
  evaluatePullMove,
  isPullBlockedTarget,
  PULL_REFRESH_THRESHOLD,
} from '../../lib/pullToRefresh'

type PullPhase = 'idle' | 'pulling' | 'armed' | 'refreshing' | 'done' | 'error'

interface PullToRefreshProps {
  onRefresh: () => Promise<boolean>
  children: ReactNode
}

const MIN_REFRESH_SPIN_MS = 380
const DONE_HOLD_MS = 650
const REFRESH_CONTENT_OFFSET = 52
const SETTLED_PILL_Y = 10
const HIDDEN_PILL_Y = -64

function getWindowScrollTop(): number {
  return Math.max(window.scrollY || 0, document.documentElement?.scrollTop || 0)
}

function hasScrolledContainerAncestor(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  let node: HTMLElement | null = target
  while (node && node !== document.body && node !== document.documentElement) {
    if (node.scrollTop > 0 && node.scrollHeight > node.clientHeight) {
      return true
    }
    node = node.parentElement
  }
  return false
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  )
}

export function PullToRefresh({ onRefresh, children }: PullToRefreshProps) {
  const { t } = useLanguage()
  const [phase, setPhase] = useState<PullPhase>('idle')
  const contentRef = useRef<HTMLDivElement | null>(null)
  const pillRef = useRef<HTMLDivElement | null>(null)
  const arrowRef = useRef<HTMLSpanElement | null>(null)
  const onRefreshRef = useRef(onRefresh)

  useEffect(() => {
    onRefreshRef.current = onRefresh
  }, [onRefresh])

  // External browser touch gesture listeners for PWA & mobile pull-to-refresh (AGENTS.md 4.6)
  useEffect(() => {
    let tracking = false
    let dragging = false
    let armed = false
    let refreshing = false
    let startX = 0
    let startY = 0
    let currentPhase: PullPhase = 'idle'
    let disposed = false
    let settleTimer: number | null = null
    let cleanupTimer: number | null = null

    const clearTimers = () => {
      if (settleTimer !== null) {
        window.clearTimeout(settleTimer)
        settleTimer = null
      }
      if (cleanupTimer !== null) {
        window.clearTimeout(cleanupTimer)
        cleanupTimer = null
      }
    }

    const updatePhase = (next: PullPhase) => {
      if (disposed) return
      if (currentPhase !== next) {
        currentPhase = next
        setPhase(next)
      }
    }

    const applyTransformInstant = (pullDistance: number, progress: number) => {
      const content = contentRef.current
      const pill = pillRef.current
      const arrow = arrowRef.current

      if (content) {
        content.style.transition = 'none'
        content.style.transform = `translate3d(0, ${pullDistance}px, 0)`
      }

      if (pill) {
        const pillY =
          pullDistance <= PULL_REFRESH_THRESHOLD
            ? HIDDEN_PILL_Y + (SETTLED_PILL_Y - HIDDEN_PILL_Y) * progress
            : SETTLED_PILL_Y + (pullDistance - PULL_REFRESH_THRESHOLD) * 0.3
        const opacity = Math.min(1, pullDistance / 24)
        const scale = 0.92 + 0.08 * progress
        pill.style.transition = 'none'
        pill.style.opacity = String(opacity)
        pill.style.transform = `translate3d(0, ${Math.round(pillY * 10) / 10}px, 0) scale(${scale})`
      }

      if (arrow) {
        arrow.style.transform = `rotate(${Math.round(progress * 180)}deg)`
      }
    }

    const clearContentTransform = () => {
      const content = contentRef.current
      if (content) {
        content.style.transition = ''
        content.style.transform = ''
      }
    }

    const hidePillAndReset = () => {
      const reduced = prefersReducedMotion()
      const duration = reduced ? 1 : 240
      const content = contentRef.current
      const pill = pillRef.current
      const arrow = arrowRef.current

      if (content) {
        content.style.transition = reduced ? 'none' : `transform ${duration}ms var(--ease-sheet)`
        content.style.transform = 'translate3d(0, 0, 0)'
      }

      if (pill) {
        pill.style.transition = reduced
          ? 'none'
          : `transform ${duration}ms var(--ease-sheet), opacity 180ms ease`
        pill.style.opacity = '0'
        pill.style.transform = `translate3d(0, ${HIDDEN_PILL_Y}px, 0) scale(0.92)`
      }

      if (arrow) {
        arrow.style.transform = 'rotate(0deg)'
      }

      cleanupTimer = window.setTimeout(() => {
        clearContentTransform()
        updatePhase('idle')
        cleanupTimer = null
      }, duration + 20)
    }

    const settleIntoRefreshing = () => {
      const reduced = prefersReducedMotion()
      const content = contentRef.current
      const pill = pillRef.current

      if (content) {
        content.style.transition = reduced ? 'none' : 'transform 220ms var(--ease-sheet)'
        content.style.transform = `translate3d(0, ${REFRESH_CONTENT_OFFSET}px, 0)`
      }

      if (pill) {
        pill.style.transition = reduced
          ? 'none'
          : 'transform 220ms var(--ease-sheet), opacity 160ms ease'
        pill.style.opacity = '1'
        pill.style.transform = `translate3d(0, ${SETTLED_PILL_Y}px, 0) scale(1)`
      }
    }

    const runRefresh = async () => {
      refreshing = true
      updatePhase('refreshing')
      settleIntoRefreshing()

      const startedAt = Date.now()
      let ok = true
      try {
        ok = await onRefreshRef.current()
      } catch {
        ok = false
      }

      const elapsed = Date.now() - startedAt
      if (elapsed < MIN_REFRESH_SPIN_MS) {
        await new Promise((resolve) => {
          window.setTimeout(resolve, MIN_REFRESH_SPIN_MS - elapsed)
        })
      }

      if (disposed) return

      const reduced = prefersReducedMotion()
      const content = contentRef.current
      if (content) {
        content.style.transition = reduced ? 'none' : 'transform 240ms var(--ease-sheet)'
        content.style.transform = 'translate3d(0, 0, 0)'
      }

      updatePhase(ok ? 'done' : 'error')

      settleTimer = window.setTimeout(() => {
        refreshing = false
        hidePillAndReset()
        settleTimer = null
      }, DONE_HOLD_MS)
    }

    const onTouchStart = (e: TouchEvent) => {
      if (refreshing || e.touches.length !== 1 || isBodyScrollLocked()) {
        tracking = false
        return
      }

      if (getWindowScrollTop() > 2 || hasScrolledContainerAncestor(e.target)) {
        tracking = false
        return
      }

      const targetEl = e.target instanceof HTMLElement ? e.target : null
      if (
        isPullBlockedTarget(
          targetEl?.tagName,
          Boolean(targetEl?.isContentEditable),
          Boolean(targetEl?.closest('[data-no-pull-refresh]')),
        )
      ) {
        tracking = false
        return
      }

      if (cleanupTimer !== null) {
        window.clearTimeout(cleanupTimer)
        cleanupTimer = null
        clearContentTransform()
        updatePhase('idle')
      }
      const touch = e.touches[0]
      startX = touch.clientX
      startY = touch.clientY
      tracking = true
      dragging = false
      armed = false
    }

    const onTouchMove = (e: TouchEvent) => {
      if (!tracking || refreshing) return

      if (e.touches.length !== 1) {
        tracking = false
        if (dragging) {
          dragging = false
          armed = false
          hidePillAndReset()
        }
        return
      }

      const touch = e.touches[0]
      const verdict = evaluatePullMove({
        startX,
        startY,
        currentX: touch.clientX,
        currentY: touch.clientY,
        scrollTop: getWindowScrollTop(),
        isLocked: isBodyScrollLocked(),
        isRefreshing: refreshing,
        isDragging: dragging,
      })

      if (verdict.status === 'ignore' || verdict.status === 'cancel') {
        tracking = false
        if (dragging) {
          dragging = false
          armed = false
          hidePillAndReset()
        }
        return
      }

      if (verdict.status === 'wait') return

      // Prevent native iOS rubber-band bounce / Android overscroll while pulling
      if (e.cancelable) {
        e.preventDefault()
      }

      dragging = true
      applyTransformInstant(verdict.pullDistance, verdict.progress)

      if (verdict.ready && !armed) {
        armed = true
        updatePhase('armed')
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          try {
            navigator.vibrate(10)
          } catch {
            // Ignore unsupported vibration API errors
          }
        }
      } else if (!verdict.ready) {
        armed = false
        updatePhase('pulling')
      }
    }

    const onTouchEndOrCancel = () => {
      if (!tracking) return
      tracking = false

      if (!dragging) return
      dragging = false

      if (armed) {
        armed = false
        void runRefresh()
      } else {
        hidePillAndReset()
      }
    }

    window.addEventListener('touchstart', onTouchStart, { passive: true })
    window.addEventListener('touchmove', onTouchMove, { passive: false })
    window.addEventListener('touchend', onTouchEndOrCancel, { passive: true })
    window.addEventListener('touchcancel', onTouchEndOrCancel, { passive: true })

    return () => {
      disposed = true
      clearTimers()
      clearContentTransform()
      window.removeEventListener('touchstart', onTouchStart)
      window.removeEventListener('touchmove', onTouchMove)
      window.removeEventListener('touchend', onTouchEndOrCancel)
      window.removeEventListener('touchcancel', onTouchEndOrCancel)
    }
  }, [])

  const isVisible = phase !== 'idle'

  return (
    <>
      {/* Floating Pull-to-Refresh Status Pill */}
      <div
        aria-live="polite"
        aria-hidden={!isVisible}
        className="pointer-events-none fixed inset-x-0 top-0 z-40 flex justify-center pt-[max(0.75rem,env(safe-area-inset-top))] md:pl-64"
      >
        <div
          ref={pillRef}
          className="ptr-pill flex items-center gap-2 rounded-full border border-[var(--color-border)] bg-white/95 px-3.5 py-2 text-xs font-bold text-[var(--color-text)] shadow-lg backdrop-blur"
        >
          {phase === 'refreshing' ? (
            <>
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              </span>
              <span>{t('ptr.refreshing')}</span>
            </>
          ) : phase === 'done' ? (
            <>
              <span
                key="ptr-done-icon"
                className="motion-pop flex h-5 w-5 items-center justify-center rounded-full bg-[var(--color-secondary-soft)] text-[var(--color-secondary-hover)]"
              >
                <Check className="h-3.5 w-3.5 stroke-[2.5]" />
              </span>
              <span>{t('ptr.updated')}</span>
            </>
          ) : phase === 'error' ? (
            <>
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-red-50 text-red-600">
                <AlertCircle className="h-3.5 w-3.5" />
              </span>
              <span>{t('ptr.failed')}</span>
            </>
          ) : (
            <>
              <span
                className={`flex h-5 w-5 items-center justify-center rounded-full transition-colors duration-150 ${
                  phase === 'armed'
                    ? 'bg-[var(--color-primary-soft)] text-[var(--color-primary)]'
                    : 'bg-[var(--color-cream-soft)] text-[var(--color-text-soft)]'
                }`}
              >
                <span ref={arrowRef} className="inline-flex">
                  <ArrowDown className="h-3.5 w-3.5" />
                </span>
              </span>
              <span>{phase === 'armed' ? t('ptr.release') : t('ptr.pull')}</span>
            </>
          )}
        </div>
      </div>

      {/* Main Content Container Translated Smoothly During Pull */}
      <div ref={contentRef}>{children}</div>
    </>
  )
}
