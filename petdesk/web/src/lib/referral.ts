export const PENDING_REFERRAL_STORAGE_KEY = 'petdesk_pending_ref_v1'

const REFERRAL_CODE_PATTERN = /^[A-Z0-9]{3,24}$/

export function normalizeReferralCode(raw: string | null | undefined): string {
  if (!raw) return ''
  return raw.replace(/\s+/g, '').trim().toUpperCase()
}

export function isValidReferralCode(raw: string | null | undefined): boolean {
  return REFERRAL_CODE_PATTERN.test(normalizeReferralCode(raw))
}

export function extractReferralCodeFromUrl(pathname: string, search: string): string | null {
  const pathMatch = pathname.match(/^\/r\/([^/?#]+)/i)
  if (pathMatch?.[1]) {
    const candidate = normalizeReferralCode(decodeURIComponent(pathMatch[1]))
    if (isValidReferralCode(candidate)) return candidate
  }

  if (search) {
    const params = new URLSearchParams(search)
    const refParam = params.get('ref')
    if (refParam) {
      const candidate = normalizeReferralCode(refParam)
      if (isValidReferralCode(candidate)) return candidate
    }
  }

  return null
}

export function buildReferralLink(
  code: string,
  configuredBase: string | undefined = import.meta.env.VITE_REFERRAL_BASE_URL as string | undefined,
  fallbackOrigin: string = typeof window !== 'undefined' ? window.location.origin : '',
): string {
  const cleanCode = normalizeReferralCode(code)
  const rawBase = (configuredBase?.trim() || fallbackOrigin.trim()).replace(/\/+$/, '')
  if (!rawBase) return `/r/${cleanCode}`
  return `${rawBase}/r/${cleanCode}`
}

export function capturePendingReferralCode(raw: string | null | undefined): string | null {
  const normalized = normalizeReferralCode(raw)
  if (!isValidReferralCode(normalized)) return null
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(PENDING_REFERRAL_STORAGE_KEY, normalized)
    } catch {
      // Ignore storage errors in private mode
    }
  }
  syncDynamicReferralManifest(normalized)
  return normalized
}

export function readPendingReferralCode(): string | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(PENDING_REFERRAL_STORAGE_KEY)
    const normalized = normalizeReferralCode(raw)
    return isValidReferralCode(normalized) ? normalized : null
  } catch {
    return null
  }
}

export function clearPendingReferralCode(): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(PENDING_REFERRAL_STORAGE_KEY)
  } catch {
    // Ignore storage errors
  }
}

export function syncDynamicReferralManifest(code: string | null | undefined): void {
  if (typeof document === 'undefined') return
  const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]')
  if (!link) return
  const normalized = normalizeReferralCode(code)
  if (isValidReferralCode(normalized)) {
    const targetHref = `/manifest.webmanifest?ref=${encodeURIComponent(normalized)}`
    if (link.getAttribute('href') !== targetHref) {
      link.setAttribute('href', targetHref)
    }
  }
}
