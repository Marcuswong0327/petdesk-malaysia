const REFERRAL_CODE_REGEX = /^[A-Z0-9]{3,24}$/

export function extractReferralCodeFromRequestUrl(rawUrl: string | undefined): string | null {
  if (!rawUrl) return null
  try {
    const parsed = new URL(rawUrl, 'http://localhost')
    const pathMatch = parsed.pathname.match(/^\/r\/([^/?#]+)/i)
    if (pathMatch?.[1]) {
      const candidate = decodeURIComponent(pathMatch[1]).replace(/\s+/g, '').trim().toUpperCase()
      if (REFERRAL_CODE_REGEX.test(candidate)) return candidate
    }

    const rawRef = parsed.searchParams.get('ref')?.replace(/\s+/g, '').trim().toUpperCase() || ''
    if (rawRef && REFERRAL_CODE_REGEX.test(rawRef)) {
      return rawRef
    }
  } catch {
    return null
  }
  return null
}

export function injectReferralManifestIntoHtml(html: string, referralCode: string | null): string {
  if (!referralCode || !REFERRAL_CODE_REGEX.test(referralCode)) {
    return html
  }
  const encoded = encodeURIComponent(referralCode)
  return html.replace(
    /(<link\b[^>]*rel=["']manifest["'][^>]*href=["'])\/manifest\.webmanifest(["'][^>]*>)/i,
    `$1/manifest.webmanifest?ref=${encoded}$2`,
  )
}

export function buildDynamicReferralManifest(
  baseManifest: Record<string, unknown>,
  referralCode: string,
): Record<string, unknown> {
  return {
    ...baseManifest,
    id: typeof baseManifest.id === 'string' ? baseManifest.id : '/',
    start_url: `/login?ref=${encodeURIComponent(referralCode)}`,
  }
}
