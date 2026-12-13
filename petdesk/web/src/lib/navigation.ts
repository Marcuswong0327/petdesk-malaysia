import type { NavigateFunction } from 'react-router-dom'

/**
 * Navigates back to the previous in-app route when browser history has an earlier
 * React Router entry (`window.history.state.idx > 0`); otherwise falls back to
 * `fallback` so deep-linked users still have a working back arrow.
 */
export function navigateBackOrFallback(
  navigate: NavigateFunction,
  fallback = '/feed',
): void {
  const historyIdx =
    typeof window !== 'undefined' &&
    window.history.state &&
    typeof (window.history.state as { idx?: unknown }).idx === 'number'
      ? (window.history.state as { idx: number }).idx
      : 0

  if (historyIdx > 0) {
    navigate(-1)
  } else {
    navigate(fallback, { replace: true })
  }
}
