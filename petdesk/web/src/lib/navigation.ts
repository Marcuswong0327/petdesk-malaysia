import type { NavigateFunction } from 'react-router-dom'

const REOPEN_SHEET_TTL_MS = 5_000

let pendingVetSummaryReopen: { petId: string; expiresAt: number } | null = null
let clearReopenScheduled = false

export function hasPriorHistoryEntry(): boolean {
  const historyIdx =
    typeof window !== 'undefined' &&
    window.history.state &&
    typeof (window.history.state as { idx?: unknown }).idx === 'number'
      ? (window.history.state as { idx: number }).idx
      : 0
  return historyIdx > 0
}

/**
 * Navigates back to the previous in-app route when browser history has an earlier
 * React Router entry (`window.history.state.idx > 0`); otherwise falls back to
 * `fallback` so deep-linked users still have a working back arrow.
 */
export function navigateBackOrFallback(
  navigate: NavigateFunction,
  fallback = '/feed',
): void {
  if (hasPriorHistoryEntry()) {
    navigate(-1)
  } else {
    navigate(fallback, { replace: true })
  }
}

/**
 * Marks a pet's Vet Summary sheet to reopen once when returning to the previous
 * page (e.g. My Pets or Calendar) from the Vet Summary Report page.
 */
export function requestVetSummarySheetReopen(petId: string): void {
  pendingVetSummaryReopen = {
    petId,
    expiresAt: Date.now() + REOPEN_SHEET_TTL_MS,
  }
  clearReopenScheduled = false
}

/**
 * Consumes a pending Vet Summary sheet reopen request. Clears on the next
 * microtask so React StrictMode double-invoked state initializers both observe
 * the same value during a single render pass.
 */
export function consumeVetSummarySheetReopen(): string | null {
  const entry = pendingVetSummaryReopen
  if (!entry) return null
  if (Date.now() > entry.expiresAt) {
    pendingVetSummaryReopen = null
    return null
  }
  if (!clearReopenScheduled) {
    clearReopenScheduled = true
    queueMicrotask(() => {
      pendingVetSummaryReopen = null
      clearReopenScheduled = false
    })
  }
  return entry.petId
}
