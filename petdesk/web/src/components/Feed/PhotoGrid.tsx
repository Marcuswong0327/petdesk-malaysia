import { useState } from 'react'
import { X } from 'lucide-react'
import type { PostImageItem } from '../../lib/api'

interface PhotoGridProps {
  images: PostImageItem[]
  allowLightbox?: boolean
}

export function PhotoGrid({ images, allowLightbox = false }: PhotoGridProps) {
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null)

  if (images.length === 0) return null

  const gridClass =
    images.length === 1
      ? 'grid-cols-1'
      : images.length === 2
        ? 'grid-cols-2'
        : 'grid-cols-3'

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>, url: string) => {
    if (!allowLightbox) return
    e.stopPropagation()
    setLightboxUrl(url)
  }

  return (
    <>
      <div className={`mt-3 grid gap-2 ${gridClass}`}>
        {images.slice(0, 6).map((img) => (
          <button
            key={img.id}
            type="button"
            onClick={(e) => handleClick(e, img.url)}
            className={`group relative overflow-hidden rounded-xl bg-[var(--color-bg)] ${
              images.length === 1 ? 'max-h-[420px]' : 'aspect-square'
            } ${allowLightbox ? 'cursor-zoom-in' : 'cursor-pointer'}`}
          >
            <img
              src={img.url}
              alt="Pet community photo"
              loading="lazy"
              className="h-full w-full object-cover transition duration-200 group-hover:scale-[1.02]"
            />
          </button>
        ))}
      </div>

      {lightboxUrl && (
        <div
          className="motion-backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            aria-label="Close photo preview"
            className="motion-press absolute right-4 top-4 rounded-full bg-white/15 p-2 text-white hover:bg-white/25 cursor-pointer"
          >
            <X className="h-6 w-6" />
          </button>
          <img
            src={lightboxUrl}
            alt="Full size preview"
            className="motion-modal-enter max-h-[90vh] max-w-[92vw] rounded-xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </>
  )
}
