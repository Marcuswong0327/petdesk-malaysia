import crypto from 'node:crypto'
import { HttpError } from './errors.js'

export const FREE_PET_COPARENT_LIMIT = 1
export const PRO_PET_COPARENT_LIMIT = 5
export const MAX_ACTIVE_INVITES_PER_PET = 5
export const PET_INVITE_TTL_DAYS = 7

const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const INVITE_CODE_LENGTH = 8

export type PetAccessRole = 'OWNER' | 'CAREGIVER'
export type PetInviteStatus = 'ACTIVE' | 'ACCEPTED' | 'REVOKED' | 'EXPIRED'

export function isProPlan(plan: string | null | undefined): boolean {
  const normalized = (plan ?? 'FREE').trim().toUpperCase()
  return normalized === 'PRO' || normalized === 'PLUS'
}

export function getPetCoParentLimit(ownerPlan: string | null | undefined): number {
  return isProPlan(ownerPlan) ? PRO_PET_COPARENT_LIMIT : FREE_PET_COPARENT_LIMIT
}

export function assertPetCoParentCapacity(
  currentCoParentCount: number,
  ownerPlan: string | null | undefined,
): void {
  const limit = getPetCoParentLimit(ownerPlan)
  if (currentCoParentCount >= limit) {
    if (isProPlan(ownerPlan)) {
      throw new HttpError(
        400,
        `Each pet can have up to ${PRO_PET_COPARENT_LIMIT} co-parents.`,
        'COPARENT_LIMIT_REACHED',
      )
    }
    throw new HttpError(
      403,
      `Free plan includes ${FREE_PET_COPARENT_LIMIT} co-parent per pet. Upgrade to PetDesk Plus to invite up to ${PRO_PET_COPARENT_LIMIT} family members or pet sitters.`,
      'UPGRADE_REQUIRED',
    )
  }
}

export function normalizePetInviteCode(raw: string | null | undefined): string {
  if (!raw) return ''
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
}

export function isValidPetInviteCode(code: string): boolean {
  return /^[A-Z0-9]{6,12}$/.test(code)
}

export function formatPetInviteCode(code: string): string {
  const clean = normalizePetInviteCode(code)
  if (clean.length === 8) {
    return `${clean.slice(0, 4)}-${clean.slice(4)}`
  }
  return clean
}

export function generatePetInviteCode(): string {
  const bytes = crypto.randomBytes(INVITE_CODE_LENGTH)
  let out = ''
  for (let i = 0; i < INVITE_CODE_LENGTH; i++) {
    out += INVITE_ALPHABET[bytes[i]! % INVITE_ALPHABET.length]
  }
  return out
}

export function computePetInviteExpiresAt(now: Date = new Date()): Date {
  return new Date(now.getTime() + PET_INVITE_TTL_DAYS * 24 * 60 * 60 * 1000)
}

export function resolvePetInviteStatus(
  invite: {
    acceptedAt: Date | null
    revokedAt: Date | null
    expiresAt: Date
  },
  now: Date = new Date(),
): PetInviteStatus {
  if (invite.acceptedAt) return 'ACCEPTED'
  if (invite.revokedAt) return 'REVOKED'
  if (invite.expiresAt.getTime() <= now.getTime()) return 'EXPIRED'
  return 'ACTIVE'
}
