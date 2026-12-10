export interface CompressedPhoto {
  file: File
  width: number
  height: number
}

export interface CompressionOptions {
  maxEdge?: number
  quality?: number
}

export const DEFAULT_MAX_PHOTO_EDGE = 1600
export const DEFAULT_PHOTO_QUALITY = 0.8

export function computeScaledDimensions(
  width: number,
  height: number,
  maxEdge: number = DEFAULT_MAX_PHOTO_EDGE,
): { width: number; height: number; resized: boolean } {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return { width: 0, height: 0, resized: false }
  }
  const longest = Math.max(width, height)
  if (longest <= maxEdge) {
    return { width: Math.round(width), height: Math.round(height), resized: false }
  }
  const scale = maxEdge / longest
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
    resized: true,
  }
}

function replaceFileExtension(fileName: string, mimeType: string): string {
  const ext = mimeType === 'image/webp' ? 'webp' : mimeType === 'image/png' ? 'png' : 'jpg'
  const base = fileName.replace(/\.[^.]+$/, '') || 'photo'
  return `${base}.${ext}`
}

async function decodeImageSource(
  file: File,
): Promise<{ source: CanvasImageSource; width: number; height: number; cleanup: () => void }> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file)
    return {
      source: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      cleanup: () => bitmap.close(),
    }
  }

  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      resolve({
        source: img,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        cleanup: () => URL.revokeObjectURL(url),
      })
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Could not decode image'))
    }
    img.src = url
  })
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), type, quality)
  })
}

/**
 * Uniformly resizes and compresses an uploaded photo to max 1600px @ 80% quality
 * (WebP with automatic JPEG fallback when browser canvas WebP encoding is unavailable).
 * Preserves the original file if canvas compression is unavailable or yields a larger
 * file without shrinking dimensions.
 */
export async function compressPhotoFile(
  file: File,
  options?: CompressionOptions,
): Promise<CompressedPhoto> {
  if (typeof document === 'undefined') {
    return { file, width: 0, height: 0 }
  }

  const maxEdge = options?.maxEdge ?? DEFAULT_MAX_PHOTO_EDGE
  const quality = options?.quality ?? DEFAULT_PHOTO_QUALITY

  let decoded: { source: CanvasImageSource; width: number; height: number; cleanup: () => void }
  try {
    decoded = await decodeImageSource(file)
  } catch {
    return { file, width: 0, height: 0 }
  }

  try {
    const scaled = computeScaledDimensions(decoded.width, decoded.height, maxEdge)
    if (scaled.width <= 0 || scaled.height <= 0) {
      return { file, width: 0, height: 0 }
    }

    const canvas = document.createElement('canvas')
    canvas.width = scaled.width
    canvas.height = scaled.height
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      return { file, width: decoded.width, height: decoded.height }
    }

    ctx.drawImage(decoded.source, 0, 0, scaled.width, scaled.height)

    let blob = await canvasToBlob(canvas, 'image/webp', quality)
    // Safari / older browsers fall back to image/png when image/webp is unsupported
    if (!blob || blob.type !== 'image/webp') {
      blob = await canvasToBlob(canvas, 'image/jpeg', quality)
    }

    if (!blob || (!scaled.resized && blob.size >= file.size)) {
      return { file, width: decoded.width, height: decoded.height }
    }

    const outputMime =
      blob.type === 'image/webp' || blob.type === 'image/jpeg' || blob.type === 'image/png'
        ? blob.type
        : 'image/jpeg'

    const compressedFile = new File([blob], replaceFileExtension(file.name, outputMime), {
      type: outputMime,
      lastModified: file.lastModified,
    })

    return {
      file: compressedFile,
      width: scaled.width,
      height: scaled.height,
    }
  } finally {
    decoded.cleanup()
  }
}

/**
 * Warms the browser image cache for a newly uploaded R2 URL before swapping out a
 * local blob: preview URL, preventing a white flash on screen.
 */
export function preloadImageUrl(url: string, timeoutMs = 4000): Promise<void> {
  if (typeof Image === 'undefined' || !url) return Promise.resolve()
  return new Promise((resolve) => {
    let settled = false
    const finish = () => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve()
    }
    const timer = setTimeout(finish, timeoutMs)
    const img = new Image()
    img.onload = finish
    img.onerror = finish
    img.src = url
  })
}
