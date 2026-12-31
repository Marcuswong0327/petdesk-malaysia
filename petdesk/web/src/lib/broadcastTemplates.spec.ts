import { describe, expect, it } from 'vitest'
import {
  BROADCAST_DESTINATIONS,
  BROADCAST_TEMPLATES,
  getDestinationBadgeForUrl,
  parseBroadcastEmailInput,
} from './broadcastTemplates'

describe('parseBroadcastEmailInput', () => {
  it('parses comma, space, semicolon, and newline separated emails and separates invalid tokens', () => {
    const res = parseBroadcastEmailInput(
      ' Alice@Gmail.com, bob@petdesk.my\nnot-an-email; alice@gmail.com   charlie@example.org ',
      ['existing@petdesk.my'],
    )
    expect(res.validEmails).toEqual([
      'existing@petdesk.my',
      'alice@gmail.com',
      'bob@petdesk.my',
      'charlie@example.org',
    ])
    expect(res.invalidTokens).toEqual(['not-an-email'])
  })

  it('caps combined valid emails at maxCount', () => {
    const raw = Array.from({ length: 10 }, (_, i) => `u${i}@example.com`).join(', ')
    const res = parseBroadcastEmailInput(raw, [], 5)
    expect(res.validEmails).toHaveLength(5)
    expect(res.truncatedCount).toBe(5)
  })
})

describe('BROADCAST_TEMPLATES & BROADCAST_DESTINATIONS', () => {
  it('includes the NYE 2026 fireworks safety & celebration template with EN, ZH, and MS copy within API limits', () => {
    const nye = BROADCAST_TEMPLATES.find((tpl) => tpl.id === 'nye-2026-fireworks-celebrate')
    expect(nye).toBeDefined()
    expect(nye?.targetUrl).toBe('/feed?compose=1')
    expect(getDestinationBadgeForUrl('/feed?compose=1')).toBe('New Post')

    for (const tpl of BROADCAST_TEMPLATES) {
      expect(tpl.targetUrl.startsWith('/')).toBe(true)
      for (const locale of ['en', 'zh', 'ms'] as const) {
        const copy = tpl.copy[locale]
        expect(copy.title.trim().length, `${tpl.id} ${locale} title min`).toBeGreaterThanOrEqual(2)
        expect(copy.title.trim().length, `${tpl.id} ${locale} title max`).toBeLessThanOrEqual(80)
        expect(copy.body.trim().length, `${tpl.id} ${locale} body min`).toBeGreaterThanOrEqual(2)
        expect(copy.body.trim().length, `${tpl.id} ${locale} body max`).toBeLessThanOrEqual(240)
      }
    }

    expect(BROADCAST_DESTINATIONS.some((d) => d.url === '/feed?compose=1')).toBe(true)
  })
})
