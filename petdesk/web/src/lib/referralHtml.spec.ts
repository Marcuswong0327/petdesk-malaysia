import { describe, expect, it } from 'vitest'
import {
  buildDynamicReferralManifest,
  extractReferralCodeFromRequestUrl,
  injectReferralManifestIntoHtml,
} from './referralHtml'

describe('referralHtml server-side manifest helpers', () => {
  it('extracts referral codes from /r/:code paths and ?ref= query strings', () => {
    expect(extractReferralCodeFromRequestUrl('/r/sarah100')).toBe('SARAH100')
    expect(extractReferralCodeFromRequestUrl('/r/marcus%20101')).toBe('MARCUS101')
    expect(extractReferralCodeFromRequestUrl('/login?ref=alice102')).toBe('ALICE102')
    expect(extractReferralCodeFromRequestUrl('/manifest.webmanifest?ref=bob103')).toBe('BOB103')
    expect(extractReferralCodeFromRequestUrl('/feed')).toBeNull()
    expect(extractReferralCodeFromRequestUrl('/r/ab')).toBeNull()
    expect(extractReferralCodeFromRequestUrl('/login?ref=bad_code!')).toBeNull()
  })

  it('injects ?ref=CODE into the static manifest link tag in HTML', () => {
    const html = `
      <head>
        <link rel="manifest" id="petdesk-manifest-link" href="/manifest.webmanifest" />
      </head>
    `
    const injected = injectReferralManifestIntoHtml(html, 'SARAH100')
    expect(injected).toContain(
      '<link rel="manifest" id="petdesk-manifest-link" href="/manifest.webmanifest?ref=SARAH100" />',
    )
    expect(injectReferralManifestIntoHtml(html, null)).toBe(html)
    expect(injectReferralManifestIntoHtml(html, 'bad!')).toBe(html)
  })

  it('builds a dynamic manifest with stable app id and referral start_url', () => {
    const dynamic = buildDynamicReferralManifest(
      { name: 'PetDesk', start_url: '/feed', scope: '/' },
      'MARCUS101',
    )
    expect(dynamic).toEqual({
      name: 'PetDesk',
      id: '/',
      start_url: '/login?ref=MARCUS101',
      scope: '/',
    })
  })
})
