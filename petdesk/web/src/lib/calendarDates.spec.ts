import { describe, expect, it } from 'vitest'
import {
  getMonthGridDays,
  getWeekDays,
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
})
