import { HttpError } from './errors.js'

export interface CursorPayload {
  createdAt: string
  id: string
}

export function encodeCursor(createdAt: Date | string, id: string): string {
  const iso = typeof createdAt === 'string' ? createdAt : createdAt.toISOString()
  return Buffer.from(JSON.stringify({ createdAt: iso, id }), 'utf8').toString('base64url')
}

export function decodeCursor(raw: string | undefined): CursorPayload | null {
  if (!raw) return null
  try {
    const decoded = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')) as Partial<CursorPayload>
    if (
      typeof decoded.createdAt !== 'string' ||
      typeof decoded.id !== 'string' ||
      Number.isNaN(Date.parse(decoded.createdAt)) ||
      decoded.id.length === 0
    ) {
      throw new Error('Malformed cursor')
    }
    return { createdAt: decoded.createdAt, id: decoded.id }
  } catch {
    throw new HttpError(400, 'Invalid pagination cursor', 'INVALID_CURSOR')
  }
}
