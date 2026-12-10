import { describe, expect, it } from 'vitest'
import {
  assertCareLogImageLimit,
  computeNextReminderDueAt,
  formatReminderNotificationBody,
  formatReminderNotificationLabel,
} from './careRules.js'
import { HttpError } from './errors.js'

describe('Phase 2 care log & reminder rules', () => {
  it('allows 1 photo on FREE plan and rejects 2+ photos with UPGRADE_REQUIRED', () => {
    expect(() => assertCareLogImageLimit(0, 'FREE')).not.toThrow()
    expect(() => assertCareLogImageLimit(1, 'FREE')).not.toThrow()
    expect(() => assertCareLogImageLimit(2, 'FREE')).toThrow(HttpError)
  })

  it('allows up to 4 photos on PRO plan and rejects 5', () => {
    expect(() => assertCareLogImageLimit(4, 'PRO')).not.toThrow()
    expect(() => assertCareLogImageLimit(5, 'PRO')).toThrow(HttpError)
  })

  it('computes next due dates accurately for repeating reminders', () => {
    const base = new Date('2026-12-09T07:00:00.000Z')
    expect(computeNextReminderDueAt(base, 'DAILY').toISOString()).toBe('2026-12-10T07:00:00.000Z')
    expect(computeNextReminderDueAt(base, 'WEEKLY').toISOString()).toBe('2026-12-16T07:00:00.000Z')
    expect(computeNextReminderDueAt(base, 'BIWEEKLY').toISOString()).toBe('2026-12-23T07:00:00.000Z')
    expect(computeNextReminderDueAt(base, 'MONTHLY').toISOString()).toBe('2027-01-09T07:00:00.000Z')
    expect(computeNextReminderDueAt(base, 'YEARLY').toISOString()).toBe('2027-12-09T07:00:00.000Z')
  })

  it('formats reminder notification label with action followed by pet name', () => {
    expect(formatReminderNotificationLabel('Vaccine: Annual DHPPi', 'Mochi')).toBe(
      'Vaccine: Annual DHPPi - Mochi',
    )
    expect(formatReminderNotificationLabel('Weigh-in', null)).toBe('Weigh-in')
  })

  it('formats reminder notification body using notes with fallback to title', () => {
    expect(formatReminderNotificationBody('Vet Appointment', 'Teddy', 'Bring vaccine card')).toBe(
      'Bring vaccine card - Teddy',
    )
    expect(formatReminderNotificationBody('Vet Appointment', 'Teddy', '   ')).toBe(
      'Vet Appointment - Teddy',
    )
    expect(formatReminderNotificationBody('Weigh-in', null, 'Before breakfast')).toBe(
      'Before breakfast',
    )
    expect(formatReminderNotificationBody('Weigh-in', null, null)).toBe('Weigh-in')
  })
})
