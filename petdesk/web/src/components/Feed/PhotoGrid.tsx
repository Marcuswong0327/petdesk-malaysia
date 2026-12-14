import { useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import type { PostImageItem } from '../../lib/api'
import { useLanguage } from '../../contexts/LanguageContext'
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock'

interface PhotoGridProps {
  images: PostImageItem[]
  allowLightbox?: boolean
}

export function PhotoGrid({ images, allowLightbox = false }: PhotoGridProps) {
  const { t } = useLanguage()
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null)
  useBodyScrollLock(Boolean(lightboxUrl))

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
              alt={t('post.photoAlt')}
              loading="lazy"
              className="h-full w-full object-cover transition duration-200 group-hover:scale-[1.02]"
            />
          </button>
        ))}
      </div>

      {lightboxUrl &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t('post.photoPreviewAria')}
            className="motion-backdrop-enter fixed inset-0 z-50 flex items-center justify-center overscroll-contain bg-black/85 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]"
            onClick={() => setLightboxUrl(null)}
          >
            <button
              type="button"
              onClick={() => setLightboxUrl(null)}
              aria-label={t('post.closePhotoPreviewAria')}
              className="motion-press absolute right-4 top-[max(1rem,env(safe-area-inset-top))] rounded-full bg-white/15 p-2 text-white hover:bg-white/25 cursor-pointer"
            >
              <X className="h-6 w-6" />
            </button>
            <img
              src={lightboxUrl}
              alt={t('post.fullSizePreviewAlt')}
              className="motion-modal-enter max-h-[85dvh] max-w-[92vw] rounded-xl object-contain"
              onClick={(e) => e.stopPropagation()}
            />
          </div>,
          document.body
        )}
    </>
  )
}
