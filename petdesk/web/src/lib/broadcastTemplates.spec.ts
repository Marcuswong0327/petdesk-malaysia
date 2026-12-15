import { describe, expect, it } from 'vitest'
import { parseBroadcastEmailInput } from './broadcastTemplates'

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
