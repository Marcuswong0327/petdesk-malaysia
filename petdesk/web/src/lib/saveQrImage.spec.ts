import { describe, expect, it, vi } from 'vitest'
import { isIosLikeDevice, saveQrImageToDevice } from './saveQrImage'

function createMockFetch() {
  return vi.fn().mockResolvedValue({
    ok: true,
    blob: async () => new Blob(['fake-png'], { type: 'image/png' }),
  }) as unknown as typeof fetch
}

describe('saveQrImage', () => {
  it('detects iPhone, iPad, and iPadOS desktop-UA devices', () => {
    expect(isIosLikeDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)', 5)).toBe(true)
    expect(isIosLikeDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe(true)
    expect(isIosLikeDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0)).toBe(false)
    expect(isIosLikeDevice('Mozilla/5.0 (Linux; Android 14; Pixel 8)', 5)).toBe(false)
  })

  it('uses pure file-only Web Share on iOS synchronously when preloadedBlob is provided', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    const canShare = vi.fn().mockReturnValue(true)
    const triggerDownload = vi.fn()
    const mockFetch = createMockFetch()
    const preloadedBlob = new Blob(['fake-png'], { type: 'image/png' })

    const promise = saveQrImageToDevice('/duitnow-plus-qr.png', 'petdesk-duitnow-qr.png', {
      fetchImpl: mockFetch,
      preloadedBlob,
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X)',
      maxTouchPoints: 5,
      navigatorObj: { share, canShare },
      triggerDownload,
    })

    // Must call navigator.share synchronously before any microtask/fetch to preserve iOS gesture
    expect(share).toHaveBeenCalledTimes(1)
    expect(mockFetch).not.toHaveBeenCalled()
    const shareArg = share.mock.calls[0]?.[0] as ShareData
    expect(Object.keys(shareArg)).toEqual(['files'])
    expect(shareArg.files?.[0]?.type).toBe('image/png')

    const result = await promise
    expect(result).toBe('shared')
    expect(triggerDownload).not.toHaveBeenCalled()
  })

  it('returns cancelled when the user dismisses the iOS share sheet', async () => {
    const abortErr = new Error('User cancelled')
    abortErr.name = 'AbortError'
    const share = vi.fn().mockRejectedValue(abortErr)

    const result = await saveQrImageToDevice('/duitnow-plus-qr.png', 'petdesk-duitnow-qr.png', {
      preloadedBlob: new Blob(['fake-png'], { type: 'image/png' }),
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X)',
      maxTouchPoints: 5,
      navigatorObj: { share, canShare: () => true },
      triggerDownload: vi.fn(),
    })

    expect(result).toBe('cancelled')
  })

  it('falls back to long-press hint on older iOS browsers without file share', async () => {
    const result = await saveQrImageToDevice('/duitnow-plus-qr.png', 'petdesk-duitnow-qr.png', {
      preloadedBlob: new Blob(['fake-png'], { type: 'image/png' }),
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 14_0 like Mac OS X)',
      maxTouchPoints: 5,
      navigatorObj: { share: undefined as unknown as Navigator['share'], canShare: () => false },
      triggerDownload: vi.fn(),
    })

    expect(result).toBe('fallback-longpress')
  })

  it('triggers a direct Blob download on Android and desktop', async () => {
    const triggerDownload = vi.fn()

    const result = await saveQrImageToDevice('/duitnow-plus-qr.png', 'petdesk-duitnow-qr.png', {
      preloadedBlob: new Blob(['fake-png'], { type: 'image/png' }),
      userAgent: 'Mozilla/5.0 (Linux; Android 14; Samsung SM-S918B)',
      maxTouchPoints: 5,
      navigatorObj: { share: vi.fn(), canShare: () => true },
      triggerDownload,
    })

    expect(result).toBe('downloaded')
    expect(triggerDownload).toHaveBeenCalledTimes(1)
    expect(triggerDownload.mock.calls[0]?.[1]).toBe('petdesk-duitnow-qr.png')
  })
})
