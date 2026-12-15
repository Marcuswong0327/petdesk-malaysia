export type DeepLinkActionSheetView = 'quick-logs' | 'reminder-category'

const PENDING_AUTH_REDIRECT_KEY = 'petdesk_pending_auth_redirect_v1'

export interface NormalizedNotificationTarget {
  internalPath: string | null
  externalUrl: string | null
}

/**
 * Maps `?action=quick-log` or `?action=reminder` to the corresponding 88% QuickActionSheet view.
 */
export function parseQuickActionFromSearch(search: string): DeepLinkActionSheetView | null {
  if (!search) return null
  const params = new URLSearchParams(search)
  const raw = params.get('action')?.trim().toLowerCase()
  if (!raw) return null
  if (raw === 'quick-log' || raw === 'quick-logs') return 'quick-logs'
  if (raw === 'reminder' || raw === 'reminders') return 'reminder-category'
  return null
}

/**
 * Removes only the `action` query param so refreshing or back navigation does not re-open the sheet.
 */
export function stripQuickActionFromSearch(search: string): string {
  if (!search) return ''
  const params = new URLSearchParams(search)
  if (!params.has('action')) return search
  params.delete('action')
  const remaining = params.toString()
  return remaining ? `?${remaining}` : ''
}

/**
 * Normalizes a notification target URL into either an in-app SPA path (preserving query/hash even
 * when FCM supplied a full same-origin HTTPS link) or a safe third-party HTTPS URL.
 */
export function normalizeNotificationTargetUrl(
  rawUrl: string | null | undefined,
  currentOrigin = typeof window !== 'undefined' ? window.location.origin : '',
): NormalizedNotificationTarget {
  const trimmed = rawUrl?.trim()
  if (!trimmed) {
    return { internalPath: '/feed', externalUrl: null }
  }

  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return { internalPath: trimmed, externalUrl: null }
  }

  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol === 'https:') {
      if (currentOrigin && parsed.origin === currentOrigin) {
        const internal = `${parsed.pathname}${parsed.search}${parsed.hash}` || '/feed'
        return { internalPath: internal, externalUrl: null }
      }
      return { internalPath: null, externalUrl: parsed.href }
    }
  } catch {
    // Fall through to safe internal default
  }

  return { internalPath: '/feed', externalUrl: null }
}

/**
 * Allows only safe, non-login internal SPA paths for post-login redirect restoration.
 */
export function sanitizeInternalRedirectPath(rawPath: string | null | undefined): string | null {
  const trimmed = rawPath?.trim()
  if (!trimmed) return null
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return null
  if (trimmed === '/login' || trimmed.startsWith('/login?') || trimmed.startsWith('/login/')) {
    return null
  }
  return trimmed
}

export function capturePendingAuthRedirect(pathWithSearch: string): void {
  const safe = sanitizeInternalRedirectPath(pathWithSearch)
  if (!safe) return
  try {
    sessionStorage.setItem(PENDING_AUTH_REDIRECT_KEY, safe)
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function peekPendingAuthRedirect(): string | null {
  try {
    return sanitizeInternalRedirectPath(sessionStorage.getItem(PENDING_AUTH_REDIRECT_KEY))
  } catch {
    return null
  }
}

export function clearPendingAuthRedirect(): void {
  try {
    sessionStorage.removeItem(PENDING_AUTH_REDIRECT_KEY)
  } catch {
    // Ignore storage errors
  }
}

export function consumePendingAuthRedirect(): string | null {
  const safe = peekPendingAuthRedirect()
  clearPendingAuthRedirect()
  return safe
}
