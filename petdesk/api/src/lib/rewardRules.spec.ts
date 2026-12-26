import { describe, expect, it } from 'vitest'
import {
  buildRedemptionWhatsAppMessage,
  buildRedemptionWhatsAppUrl,
  computeNextStreakState,
  DAILY_HABITS,
  DAILY_HABITS_MAX_POINTS,
  formatPointsRm,
  generateRedemptionCode,
  getEffectiveCurrentStreak,
  getMalaysiaDateKey,
  getPreviousDateKey,
  pointsToRm,
  STARTER_COMPLETE_BONUS_POINTS,
  STARTER_TASKS,
  STARTER_TOTAL_POINTS,
  STREAK_CYCLE_POINTS,
  WHATSAPP_ADMIN_PHONE,
} from './rewardRules.js'

describe('rewardRules', () => {
  it('converts points accurately at 100 pts = RM 1.50', () => {
    expect(pointsToRm(100)).toBe(1.5)
    expect(pointsToRm(1000)).toBe(15)
    expect(pointsToRm(1450)).toBe(21.75)
    expect(formatPointsRm(700)).toBe('RM 10.50')
    expect(STARTER_TASKS.map((t) => [t.key, t.points])).toEqual([
      ['ADD_HOMESCREEN', 10],
      ['ENABLE_NOTIFICATIONS', 10],
      ['CREATE_PET', 10],
      ['FIRST_PHOTO_POST', 20],
      ['FIRST_LIKE', 20],
    ])
    expect(STARTER_COMPLETE_BONUS_POINTS).toBe(0)
    expect(STARTER_TOTAL_POINTS).toBe(70)
    expect(DAILY_HABITS.map((h) => h.key)).toEqual(['CARE_LOG', 'REMINDER'])
    expect(DAILY_HABITS_MAX_POINTS).toBe(10)
  })

  it('computes Malaysia (UTC+8) calendar date boundaries accurately', () => {
    // 2026-12-12 15:59 UTC == 2026-12-12 23:59 MYT
    expect(getMalaysiaDateKey(new Date('2026-12-12T15:59:59.000Z'))).toBe('2026-12-12')
    // 2026-12-12 16:00 UTC == 2026-12-13 00:00 MYT (Malaysian midnight rollover)
    expect(getMalaysiaDateKey(new Date('2026-12-12T16:00:00.000Z'))).toBe('2026-12-13')
    expect(getPreviousDateKey('2026-03-01')).toBe('2026-02-28')
    expect(getPreviousDateKey('2026-01-01')).toBe('2025-12-31')
  })

  it('advances, wraps at day 7 -> day 1, and resets missed streaks correctly', () => {
    // First-ever streak day
    const day1 = computeNextStreakState({
      lastStreakDate: null,
      currentStreak: 0,
      longestStreak: 0,
      todayDateKey: '2026-12-12',
    })
    expect(day1).toEqual({
      alreadyCountedToday: false,
      nextCurrentStreak: 1,
      nextLongestStreak: 1,
      cycleDay: 1,
      streakPoints: STREAK_CYCLE_POINTS[0],
    })

    // Same day repeat is a no-op
    const sameDay = computeNextStreakState({
      lastStreakDate: '2026-12-12',
      currentStreak: 1,
      longestStreak: 1,
      todayDateKey: '2026-12-12',
    })
    expect(sameDay.alreadyCountedToday).toBe(true)
    expect(sameDay.streakPoints).toBe(0)

    // Every day in the 7-day cycle awards a consistent +2 pts (no accumulation)
    expect(STREAK_CYCLE_POINTS).toEqual([2, 2, 2, 2, 2, 2, 2])

    // Day 7 still awards consistent +2 pts
    const day7 = computeNextStreakState({
      lastStreakDate: '2026-12-11',
      currentStreak: 6,
      longestStreak: 6,
      todayDateKey: '2026-12-12',
    })
    expect(day7.nextCurrentStreak).toBe(7)
    expect(day7.cycleDay).toBe(7)
    expect(day7.streakPoints).toBe(2)

    // Day 8 wraps cycle reward back to Day 1 (+2 pts) while streak count keeps climbing
    const day8 = computeNextStreakState({
      lastStreakDate: '2026-12-12',
      currentStreak: 7,
      longestStreak: 7,
      todayDateKey: '2026-12-13',
    })
    expect(day8.nextCurrentStreak).toBe(8)
    expect(day8.cycleDay).toBe(1)
    expect(day8.streakPoints).toBe(2)

    // Missed a day resets streak back to 1 but keeps longestStreak
    const missed = computeNextStreakState({
      lastStreakDate: '2026-12-10',
      currentStreak: 5,
      longestStreak: 12,
      todayDateKey: '2026-12-12',
    })
    expect(missed.nextCurrentStreak).toBe(1)
    expect(missed.nextLongestStreak).toBe(12)
    expect(missed.streakPoints).toBe(2)
  })

  it('computes effective displayed streak accurately', () => {
    expect(
      getEffectiveCurrentStreak({
        lastStreakDate: '2026-12-12',
        currentStreak: 4,
        todayDateKey: '2026-12-12',
      }),
    ).toBe(4)
    expect(
      getEffectiveCurrentStreak({
        lastStreakDate: '2026-12-11',
        currentStreak: 4,
        todayDateKey: '2026-12-12',
      }),
    ).toBe(4)
    expect(
      getEffectiveCurrentStreak({
        lastStreakDate: '2026-12-10',
        currentStreak: 4,
        todayDateKey: '2026-12-12',
      }),
    ).toBe(0)
  })

  it('builds valid PD-XXXXX redemption codes and WhatsApp URL with PetDesk message template', () => {
    const code = generateRedemptionCode()
    expect(code).toMatch(/^PD-[A-Z2-9]{5}$/)

    const msg = buildRedemptionWhatsAppMessage({
      redemptionCode: 'PD-4K9A2',
      itemTitle: 'Ciao Churu Cat Treats (4-Pack)',
      pointsSpent: 700,
      displayName: 'Sarah Tan',
      referralCode: 'SARAH100',
    })
    expect(msg).toContain('PetDesk')
    expect(msg).toContain('PD-4K9A2')
    expect(msg).toContain('Ciao Churu Cat Treats (4-Pack)')
    expect(msg).toContain('700 pts (RM 10.50)')
    expect(msg).toContain('Sarah Tan (Code: SARAH100)')

    const url = buildRedemptionWhatsAppUrl({
      redemptionCode: 'PD-4K9A2',
      itemTitle: 'RM 15 Touch \'n Go e-Voucher',
      pointsSpent: 1000,
      displayName: 'Marcus',
      email: 'marcus@example.com',
    })
    expect(url.startsWith(`https://wa.me/${WHATSAPP_ADMIN_PHONE}?text=`)).toBe(true)
    expect(decodeURIComponent(url)).toContain("RM 15 Touch 'n Go e-Voucher")
  })
})
