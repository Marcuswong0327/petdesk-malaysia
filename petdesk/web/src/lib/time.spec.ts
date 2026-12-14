import { describe, expect, it } from 'vitest'
import { formatRelativeTime } from './time'

describe('formatRelativeTime', () => {
  it('formats recent timestamps clearly', () => {
    const now = new Date().toISOString()
    expect(formatRelativeTime(now)).toBe('Just now')

    const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString()
    expect(formatRelativeTime(fiveMinAgo)).toBe('5m ago')

    const twoHrsAgo = new Date(Date.now() - 2 * 3600 * 1000).toISOString()
    expect(formatRelativeTime(twoHrsAgo)).toBe('2h ago')

    expect(formatRelativeTime(now, 'zh')).toBe('刚刚')
    expect(formatRelativeTime(fiveMinAgo, 'zh')).toBe('5分钟前')
    expect(formatRelativeTime(now, 'ms')).toBe('Baru sahaja')
    expect(formatRelativeTime(twoHrsAgo, 'ms')).toBe('2j lalu')
  })
})
