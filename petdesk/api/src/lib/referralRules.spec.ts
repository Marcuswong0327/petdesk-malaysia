import { describe, expect, it } from 'vitest'
import {
  buildCsvDocument,
  deriveReferralPrefix,
  escapeCsvCell,
  formatReferralCode,
  isReferredUserQualified,
  isValidReferralCodeFormat,
  isWithinReferralApplyWindow,
  normalizeReferralCode,
} from './referralRules.js'

describe('referralRules', () => {
  it('derives uppercase prefixes from display name or falls back to email or PET', () => {
    expect(deriveReferralPrefix('Sarah Tan', 'sarah@example.com')).toBe('SARAH')
    expect(deriveReferralPrefix('Christopher Lee', 'chris@example.com')).toBe('CHRIS')
    expect(deriveReferralPrefix('🐶 123', 'marcus.wong@example.com')).toBe('MARCU')
    expect(deriveReferralPrefix('', 'al@example.com')).toBe('AL')
    expect(deriveReferralPrefix('123', '456@example.com')).toBe('PET')
  })

  it('formats and normalizes referral codes with sequence starting at 100', () => {
    expect(formatReferralCode('SARAH', 100)).toBe('SARAH100')
    expect(formatReferralCode('marcus', 101)).toBe('MARCUS101')
    expect(formatReferralCode('ALICE', 42)).toBe('ALICE100')
    expect(normalizeReferralCode('  sarah 100 ')).toBe('SARAH100')
    expect(isValidReferralCodeFormat('sarah100')).toBe(true)
    expect(isValidReferralCodeFormat('ab')).toBe(false)
    expect(isValidReferralCodeFormat('BAD!CODE')).toBe(false)
  })

  it('requires all 5 actions for referral qualification (including push notifications and post like)', () => {
    expect(
      isReferredUserQualified({
        addedToHomeScreen: true,
        notificationsOn: true,
        createdPet: true,
        postedPhotoWithCaption: true,
        likedPost: true,
      }),
    ).toBe(true)

    expect(
      isReferredUserQualified({
        addedToHomeScreen: false,
        notificationsOn: true,
        createdPet: true,
        postedPhotoWithCaption: true,
        likedPost: true,
      }),
    ).toBe(false)

    expect(
      isReferredUserQualified({
        addedToHomeScreen: true,
        notificationsOn: false,
        createdPet: true,
        postedPhotoWithCaption: true,
        likedPost: true,
      }),
    ).toBe(false)

    expect(
      isReferredUserQualified({
        addedToHomeScreen: true,
        notificationsOn: true,
        createdPet: false,
        postedPhotoWithCaption: true,
        likedPost: true,
      }),
    ).toBe(false)

    expect(
      isReferredUserQualified({
        addedToHomeScreen: true,
        notificationsOn: true,
        createdPet: true,
        postedPhotoWithCaption: false,
        likedPost: true,
      }),
    ).toBe(false)

    expect(
      isReferredUserQualified({
        addedToHomeScreen: true,
        notificationsOn: true,
        createdPet: true,
        postedPhotoWithCaption: true,
        likedPost: false,
      }),
    ).toBe(false)
  })

  it('escapes CSV values safely including quotes, commas, and spreadsheet formulas', () => {
    expect(escapeCsvCell('Sarah, Tan')).toBe('"Sarah, Tan"')
    expect(escapeCsvCell('He said "hi"')).toBe('"He said ""hi"""')
    expect(escapeCsvCell('=CMD()')).toBe("'=CMD()")
    expect(escapeCsvCell('+1234')).toBe("'+1234")
    expect(escapeCsvCell(null)).toBe('')

    const csv = buildCsvDocument(['Name', 'Qualified'], [['Sarah', 3]])
    expect(csv).toBe('Name,Qualified\r\nSarah,3\r\n')
  })

  it('enforces the 24-hour new-account window boundary for manual referral entry', () => {
    const now = new Date('2026-12-12T12:00:00.000Z')
    expect(isWithinReferralApplyWindow(new Date('2026-12-12T12:00:00.000Z'), now)).toBe(true)
    expect(isWithinReferralApplyWindow(new Date('2026-12-12T12:00:05.000Z'), now)).toBe(true)
    expect(isWithinReferralApplyWindow(new Date('2026-12-11T12:00:01.000Z'), now)).toBe(true)
    expect(isWithinReferralApplyWindow(new Date('2026-12-11T12:00:00.000Z'), now)).toBe(true)
    expect(isWithinReferralApplyWindow(new Date('2026-12-11T11:59:59.999Z'), now)).toBe(false)
  })
})
