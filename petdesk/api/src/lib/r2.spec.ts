import { describe, expect, it } from 'vitest'
import {
  buildPhotoObjectKey,
  MAX_IMAGE_SIZE_BYTES,
  validatePhotoUpload,
} from './r2.js'
import { HttpError } from './errors.js'

describe('Cloudflare R2 photo upload validation', () => {
  it('accepts JPEG, PNG, and WebP within 10MB', () => {
    expect(() => validatePhotoUpload('image/jpeg', 1024)).not.toThrow()
    expect(() => validatePhotoUpload('image/png', 512_000)).not.toThrow()
    expect(() => validatePhotoUpload('image/webp', MAX_IMAGE_SIZE_BYTES)).not.toThrow()
  })

  it('rejects non-image MIME types (photos only in Phase 1)', () => {
    expect(() => validatePhotoUpload('video/mp4', 1024)).toThrow(HttpError)
    expect(() => validatePhotoUpload('application/pdf', 1024)).toThrow(HttpError)
  })

  it('rejects empty or oversized files', () => {
    expect(() => validatePhotoUpload('image/jpeg', 0)).toThrow(HttpError)
    expect(() => validatePhotoUpload('image/jpeg', MAX_IMAGE_SIZE_BYTES + 1)).toThrow(HttpError)
  })

  it('generates scoped object keys with expected extension', () => {
    const key = buildPhotoObjectKey('user_1', 'image/webp')
    expect(key).toMatch(/^posts\/user_1\/\d{4}-\d{2}-\d{2}\/[0-9a-f-]+\.webp$/)

    const galleryKey = buildPhotoObjectKey('user_1', 'image/jpeg', 'gallery')
    expect(galleryKey).toMatch(/^gallery\/user_1\/\d{4}-\d{2}-\d{2}\/[0-9a-f-]+\.jpg$/)
  })
})
