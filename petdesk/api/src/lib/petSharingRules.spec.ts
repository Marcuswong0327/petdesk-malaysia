import { describe, expect, it } from 'vitest'
import { HttpError } from './errors.js'
import {
  assertPetCoParentCapacity,
  computePetInviteExpiresAt,
  formatPetInviteCode,
  FREE_PET_COPARENT_LIMIT,
  generatePetInviteCode,
  getPetCoParentLimit,
  isValidPetInviteCode,
  normalizePetInviteCode,
  PET_INVITE_TTL_DAYS,
  PRO_PET_COPARENT_LIMIT,
  resolvePetInviteStatus,
} from './petSharingRules.js'

describe('petSharingRules', () => {
  it('computes FREE and PRO co-parent limits', () => {
    expect(getPetCoParentLimit('FREE')).toBe(FREE_PET_COPARENT_LIMIT)
    expect(getPetCoParentLimit(undefined)).toBe(FREE_PET_COPARENT_LIMIT)
    expect(getPetCoParentLimit('PRO')).toBe(PRO_PET_COPARENT_LIMIT)
    expect(getPetCoParentLimit('plus')).toBe(PRO_PET_COPARENT_LIMIT)
  })

  it('allows 1st co-parent on FREE plan and rejects 2nd with 403 UPGRADE_REQUIRED', () => {
    expect(() => assertPetCoParentCapacity(0, 'FREE')).not.toThrow()
    try {
      assertPetCoParentCapacity(1, 'FREE')
      expect.unreachable('should throw UPGRADE_REQUIRED')
    } catch (err) {
      expect(err).toBeInstanceOf(HttpError)
      expect((err as HttpError).status).toBe(403)
      expect((err as HttpError).code).toBe('UPGRADE_REQUIRED')
    }
  })

  it('allows up to 5 co-parents on PRO plan and rejects 6th with 400 COPARENT_LIMIT_REACHED', () => {
    expect(() => assertPetCoParentCapacity(4, 'PRO')).not.toThrow()
    try {
      assertPetCoParentCapacity(5, 'PRO')
      expect.unreachable('should throw COPARENT_LIMIT_REACHED')
    } catch (err) {
      expect(err).toBeInstanceOf(HttpError)
      expect((err as HttpError).status).toBe(400)
      expect((err as HttpError).code).toBe('COPARENT_LIMIT_REACHED')
    }
  })

  it('normalizes, validates, formats, and generates invite codes cleanly', () => {
    expect(normalizePetInviteCode('  pd4k-7m9q  ')).toBe('PD4K7M9Q')
    expect(formatPetInviteCode('pd4k7m9q')).toBe('PD4K-7M9Q')
    expect(isValidPetInviteCode('PD4K7M9Q')).toBe(true)
    expect(isValidPetInviteCode('AB')).toBe(false)

    const generated = generatePetInviteCode()
    expect(generated).toHaveLength(8)
    expect(isValidPetInviteCode(generated)).toBe(true)
  })

  it('resolves invite status accurately across accepted, revoked, expired, and active states', () => {
    const now = new Date('2026-12-26T10:00:00.000Z')
    const future = computePetInviteExpiresAt(now)
    expect(future.getTime() - now.getTime()).toBe(PET_INVITE_TTL_DAYS * 24 * 60 * 60 * 1000)

    expect(
      resolvePetInviteStatus({ acceptedAt: null, revokedAt: null, expiresAt: future }, now),
    ).toBe('ACTIVE')
    expect(
      resolvePetInviteStatus({ acceptedAt: now, revokedAt: null, expiresAt: future }, now),
    ).toBe('ACCEPTED')
    expect(
      resolvePetInviteStatus({ acceptedAt: null, revokedAt: now, expiresAt: future }, now),
    ).toBe('REVOKED')
    expect(
      resolvePetInviteStatus(
        { acceptedAt: null, revokedAt: null, expiresAt: new Date(now.getTime() - 1000) },
        now,
      ),
    ).toBe('EXPIRED')
  })
})
