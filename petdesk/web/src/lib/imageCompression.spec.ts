import { describe, expect, it } from 'vitest'
import {
  compressPhotoFile,
  computeScaledDimensions,
  DEFAULT_MAX_PHOTO_EDGE,
} from './imageCompression'

describe('imageCompression', () => {
  it('scales landscape images down proportionally to maxEdge', () => {
    expect(computeScaledDimensions(4000, 3000, 1600)).toEqual({
      width: 1600,
      height: 1200,
      resized: true,
    })
  })

  it('scales portrait images down proportionally to maxEdge', () => {
    expect(computeScaledDimensions(2400, 3200, 1600)).toEqual({
      width: 1200,
      height: 1600,
      resized: true,
    })
  })

  it('does not upscale images smaller than maxEdge', () => {
    expect(computeScaledDimensions(1080, 720, DEFAULT_MAX_PHOTO_EDGE)).toEqual({
      width: 1080,
      height: 720,
      resized: false,
    })
  })

  it('handles invalid dimensions safely', () => {
    expect(computeScaledDimensions(0, 100, 1600)).toEqual({
      width: 0,
      height: 0,
      resized: false,
    })
  })

  it('falls back to returning original file cleanly in non-DOM test environments', async () => {
    const file = new File([new Uint8Array([1, 2, 3])], 'cat.jpg', { type: 'image/jpeg' })
    const result = await compressPhotoFile(file)
    expect(result.file).toBe(file)
  })
})
