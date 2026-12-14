import { describe, expect, it } from 'vitest'
import {
  getMonthGridDays,
  getWeekDays,
  getWeekdayShortLabels,
  startOfWeekMonday,
  toLocalDateKey,
} from './calendarDates'

describe('calendarDates helpers', () => {
  it('computes Monday-start 7-day week accurately', () => {
    // 2026-12-09 is a Wednesday
    const wed = new Date(2026, 11, 9)
    const mon = startOfWeekMonday(wed)
    expect(toLocalDateKey(mon)).toBe('2026-12-07')

    const week = getWeekDays(wed)
    expect(week).toHaveLength(7)
    expect(toLocalDateKey(week[0])).toBe('2026-12-07')
    expect(toLocalDateKey(week[6])).toBe('2026-12-13')
  })

  it('builds a 42-cell month grid starting on Monday', () => {
    const grid = getMonthGridDays(new Date(2026, 11, 9))
    expect(grid).toHaveLength(42)
    expect(grid[0].getDay()).toBe(1) // Monday
  })

  it('returns 7 localized Monday-start weekday labels for en, zh, and ms', () => {
    expect(getWeekdayShortLabels('en')).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'])
    expect(getWeekdayShortLabels('zh')).toEqual(['周一', '周二', '周三', '周四', '周五', '周六', '周日'])
    expect(getWeekdayShortLabels('ms')).toEqual(['Isn', 'Sel', 'Rab', 'Kha', 'Jum', 'Sab', 'Ahd'])
  })
})
