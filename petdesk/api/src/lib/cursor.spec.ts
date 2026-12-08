import { describe, expect, it } from 'vitest'
import { decodeCursor, encodeCursor } from './cursor.js'
import { HttpError } from './errors.js'

describe('cursor pagination codec', () => {
  it('encodes and decodes a valid (createdAt, id) cursor', () => {
    const now = new Date('2026-12-08T10:30:00.000Z')
    const encoded = encodeCursor(now, 'post_abc123')
    const decoded = decodeCursor(encoded)

    expect(decoded).toEqual({
      createdAt: '2026-12-08T10:30:00.000Z',
      id: 'post_abc123',
    })
  })

  it('returns null when cursor is omitted', () => {
    expect(decodeCursor(undefined)).toBeNull()
  })

  it('throws 400 HttpError for malformed cursor strings', () => {
    expect(() => decodeCursor('not-valid-base64-json!!!')).toThrow(HttpError)
  })
})
