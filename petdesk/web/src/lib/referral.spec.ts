import { describe, expect, it } from 'vitest'
import {
  buildReferralLink,
  extractReferralCodeFromUrl,
  isValidReferralCode,
  normalizeReferralCode,
} from './referral'

describe('web referral helpers', () => {
  it('builds shortform referral links using configured base URL or fallback origin', () => {
    expect(buildReferralLink('sarah100', 'https://petdesk.my/', 'https://long.railway.app')).toBe(
      'https://petdesk.my/r/SARAH100',
    )
    expect(buildReferralLink('MARCUS101', '', 'https://petdesk.up.railway.app/')).toBe(
      'https://petdesk.up.railway.app/r/MARCUS101',
    )
  })

  it('extracts referral codes from both /r/CODE paths and ?ref=CODE query params', () => {
    expect(extractReferralCodeFromUrl('/r/sarah100', '')).toBe('SARAH100')
    expect(extractReferralCodeFromUrl('/login', '?ref=marcus101')).toBe('MARCUS101')
    expect(extractReferralCodeFromUrl('/', '?foo=1&ref=alice102')).toBe('ALICE102')
    expect(extractReferralCodeFromUrl('/feed', '')).toBeNull()
    expect(extractReferralCodeFromUrl('/r/x', '')).toBeNull()
  })

  it('normalizes and validates referral codes cleanly', () => {
    expect(normalizeReferralCode('  sarah 100 ')).toBe('SARAH100')
    expect(isValidReferralCode('SARAH100')).toBe(true)
    expect(isValidReferralCode('bad_code!')).toBe(false)
  })
})
