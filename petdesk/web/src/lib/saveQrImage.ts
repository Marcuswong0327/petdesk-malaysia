export type SaveQrResult = 'shared' | 'downloaded' | 'cancelled' | 'fallback-longpress'

export interface SaveQrDeps {
  fetchImpl?: typeof fetch
  userAgent?: string
  maxTouchPoints?: number
  navigatorObj?: Pick<Navigator, 'share' | 'canShare'> | null
  triggerDownload?: (blob: Blob, filename: string) => void
  preloadedBlob?: Blob | null
}

const blobCache = new Map<string, Promise<Blob>>()

export function isIosLikeDevice(
  userAgent: string = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '',
  maxTouchPoints: number = typeof navigator !== 'undefined' ? navigator.maxTouchPoints ?? 0 : 0,
): boolean {
  const ua = userAgent || ''
  if (/iPhone|iPad|iPod/i.test(ua)) return true
  // iPadOS 13+ reports Macintosh UA with touch points
  if (/Macintosh/i.test(ua) && maxTouchPoints > 1) return true
  return false
}

export function preloadQrImageBlob(
  imageUrl: string,
  fetchImpl: typeof fetch = (...args) => fetch(...args),
): Promise<Blob> {
  const existing = blobCache.get(imageUrl)
  if (existing) return existing
  const promise = fetchImpl(imageUrl)
    .then((res) => {
      if (!res.ok) throw new Error('Could not load QR image.')
      return res.blob()
    })
    .catch((err) => {
      blobCache.delete(imageUrl)
      throw err
    })
  blobCache.set(imageUrl, promise)
  return promise
}

function defaultTriggerBlobDownload(blob: Blob, filename: string): void {
  const blobUrl = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = blobUrl
  link.download = filename
  link.rel = 'noopener'
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 5_000)
}

/**
 * Saves a static QR image to the user's device using the best native path per OS:
 * - iOS (Safari & Standalone PWA): Calls `navigator.share({ files: [file] })` with ONLY
 *   the PNG file (no title/text) so iOS shows the native "Save Image" action straight to
 *   Apple Photos instead of the black QuickLook "Open in..." screen caused by `<a download>`.
 *   Pass `preloadedBlob` so `navigator.share` is invoked synchronously inside the tap gesture.
 * - Android (Chrome & PWA) & Desktop: Direct Blob download into Downloads / Gallery.
 */
export async function saveQrImageToDevice(
  imageUrl: string,
  filename: string = 'petdesk-duitnow-qr.png',
  deps: SaveQrDeps = {},
): Promise<SaveQrResult> {
  const fetchImpl = deps.fetchImpl ?? ((...args: Parameters<typeof fetch>) => fetch(...args))
  const ios = isIosLikeDevice(deps.userAgent, deps.maxTouchPoints)
  const nav =
    deps.navigatorObj !== undefined
      ? deps.navigatorObj
      : typeof navigator !== 'undefined'
        ? navigator
        : null
  const triggerDownload = deps.triggerDownload ?? defaultTriggerBlobDownload

  const shareOnIos = async (blob: Blob): Promise<SaveQrResult> => {
    if (nav && typeof nav.share === 'function' && typeof File !== 'undefined') {
      const file = new File([blob], filename, { type: 'image/png' })
      // Pass ONLY `{ files: [file] }` so iOS treats it as a pure image and surfaces "Save Image"
      const shareData: ShareData = { files: [file] }
      const canShareFiles =
        typeof nav.canShare !== 'function' || nav.canShare(shareData)

      if (canShareFiles) {
        try {
          await nav.share(shareData)
          return 'shared'
        } catch (err) {
          if (err instanceof Error && err.name === 'AbortError') {
            return 'cancelled'
          }
        }
      }
    }
    return 'fallback-longpress'
  }

  // On iOS, if the blob is already preloaded in memory, invoke `navigator.share` BEFORE any await
  // so iOS Safari's strict transient user-gesture check never expires.
  if (ios && deps.preloadedBlob) {
    return shareOnIos(deps.preloadedBlob)
  }

  const blob = deps.preloadedBlob ?? (await preloadQrImageBlob(imageUrl, fetchImpl))

  if (ios) {
    return shareOnIos(blob)
  }

  triggerDownload(blob, filename)
  return 'downloaded'
}
