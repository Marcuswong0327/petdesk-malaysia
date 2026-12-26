import { useEffect } from 'react'

let activeLocks = 0
let savedBodyOverflow = ''

export function isBodyScrollLocked(): boolean {
  return activeLocks > 0
}

/**
 * Blurs any currently focused text input, textarea, select, or contenteditable
 * element so mobile keyboards dismiss cleanly when closing sheets/modals.
 */
export function blurActiveFormControl(): void {
  if (typeof document === 'undefined') return
  const active = document.activeElement
  if (
    active instanceof HTMLInputElement ||
    active instanceof HTMLTextAreaElement ||
    active instanceof HTMLSelectElement ||
    (active instanceof HTMLElement && active.isContentEditable)
  ) {
    active.blur()
  }
}

/**
 * Locks background document scrolling while an overlay/sheet/modal is open.
 * Reference-counted so overlapping dialogs never prematurely unlock scroll.
 */
export function useBodyScrollLock(locked: boolean) {
  useEffect(() => {
    if (!locked) return

    if (activeLocks === 0) {
      savedBodyOverflow = document.body.style.overflow
      document.body.style.overflow = 'hidden'
    }
    activeLocks += 1

    return () => {
      blurActiveFormControl()
      activeLocks = Math.max(0, activeLocks - 1)
      if (activeLocks === 0) {
        document.body.style.overflow = savedBodyOverflow
      }
    }
  }, [locked])
}
