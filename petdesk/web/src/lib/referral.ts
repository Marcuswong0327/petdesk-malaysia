export const PENDING_REFERRAL_STORAGE_KEY = 'petdesk_pending_ref_v1'
const PENDING_REFERRAL_COOKIE_MAX_AGE_SEC = 60 * 60 * 24 * 7

const REFERRAL_CODE_PATTERN = /^[A-Z0-9]{3,24}$/

function writeReferralCookie(code: string): void {
  if (typeof document === 'undefined') return
  try {
    document.cookie = `${PENDING_REFERRAL_STORAGE_KEY}=${encodeURIComponent(code)}; path=/; max-age=${PENDING_REFERRAL_COOKIE_MAX_AGE_SEC}; SameSite=Lax`
  } catch {
    // Ignore cookie write failures
  }
}

function readReferralCookie(): string | null {
  if (typeof document === 'undefined' || !document.cookie) return null
  try {
    const prefix = `${PENDING_REFERRAL_STORAGE_KEY}=`
    const pair = document.cookie
      .split(';')
      .map((part) => part.trim())
      .find((part) => part.startsWith(prefix))
    if (!pair) return null
    const decoded = decodeURIComponent(pair.slice(prefix.length))
    const normalized = normalizeReferralCode(decoded)
    return isValidReferralCode(normalized) ? normalized : null
  } catch {
    return null
  }
}

function clearReferralCookie(): void {
  if (typeof document === 'undefined') return
  try {
    document.cookie = `${PENDING_REFERRAL_STORAGE_KEY}=; path=/; max-age=0; SameSite=Lax`
  } catch {
    // Ignore cookie clear failures
  }
}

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
  writeReferralCookie(normalized)
  syncDynamicReferralManifest(normalized)
  return normalized
}

export function readPendingReferralCode(): string | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(PENDING_REFERRAL_STORAGE_KEY)
    const normalized = normalizeReferralCode(raw)
    if (isValidReferralCode(normalized)) return normalized
  } catch {
    // Fall back to cookie
  }
  return readReferralCookie()
}

export function clearPendingReferralCode(): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(PENDING_REFERRAL_STORAGE_KEY)
  } catch {
    // Ignore storage errors
  }
  clearReferralCookie()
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
