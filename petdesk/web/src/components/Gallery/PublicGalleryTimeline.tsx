import { useState } from 'react'
import { AlertCircle, Loader2 } from 'lucide-react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { api } from '../../lib/api'
import { formatGalleryDate, groupGalleryPhotosByMonth } from '../../lib/galleryUtils'
import { useLanguage } from '../../contexts/LanguageContext'
import { PetEmptyStateEmoji } from '../Icons/PetEmoji'
import { GalleryLightbox } from './GalleryLightbox'

export interface PublicGalleryTimelineProps {
  petId: string
  fallbackPetName?: string
  fallbackBirthdate?: string | null
}

export function PublicGalleryTimeline({
  petId,
  fallbackPetName = '',
  fallbackBirthdate = null,
}: PublicGalleryTimelineProps) {
  const { language, t } = useLanguage()
  const [lightboxPhotoId, setLightboxPhotoId] = useState<string | null>(null)

  const galleryQuery = useInfiniteQuery({
    queryKey: ['public-gallery', petId],
    queryFn: ({ pageParam }) =>
      api.getPublicGallery({
        petId,
        cursor: pageParam ?? undefined,
        limit: 60,
      }),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    enabled: Boolean(petId),
    retry: false,
  })

  if (galleryQuery.isLoading) {
    return (
      <div className="flex justify-center py-14">
        <Loader2 className="h-6 w-6 animate-spin text-[var(--color-primary)]" />
      </div>
    )
  }

  if (galleryQuery.isError || !galleryQuery.data) {
    return (
      <div className="petdesk-card flex flex-col items-center px-6 py-10 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300">
          <AlertCircle className="h-6 w-6" />
        </div>
        <h3 className="mt-3 font-heading text-base font-extrabold text-[var(--color-text)]">
          {t('gallery.publicUnavailableTitle')}
        </h3>
        <p className="mt-1 max-w-sm text-xs leading-relaxed text-[var(--color-text-muted)]">
          {t('gallery.publicUnavailableBody')}
        </p>
      </div>
    )
  }

  const firstPage = galleryQuery.data.pages[0]
  const petName = firstPage?.pet.name ?? fallbackPetName
  const petBirthdate = firstPage?.pet.birthdate ?? fallbackBirthdate
  const allPhotos = galleryQuery.data.pages.flatMap((page) => page.photos)
  const monthGroups = groupGalleryPhotosByMonth(allPhotos, petBirthdate, language)

  if (monthGroups.length === 0) {
    return (
      <div className="petdesk-card flex flex-col items-center justify-center px-6 py-12 text-center">
        <PetEmptyStateEmoji kind="gallery" className="h-16 w-16" />
        <h3 className="mt-4 font-heading text-base font-bold text-[var(--color-text)]">
          {t('gallery.publicEmptyTitle', { name: petName })}
        </h3>
        <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-[var(--color-text-muted)]">
          {t('gallery.publicEmptyBody', { name: petName })}
        </p>
      </div>
    )
  }

  return (
    <div key={petId} className="motion-page-enter space-y-5">
      {monthGroups.map((group) => (
        <section key={group.monthKey} className="petdesk-card p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-[var(--color-primary)]" />
              <h3 className="font-heading text-base font-bold text-[var(--color-text)]">
                {group.heading}
              </h3>
              {group.ageBadge && (
                <span className="rounded-full bg-[var(--color-secondary-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--color-secondary-hover)]">
                  {group.ageBadge}
                </span>
              )}
            </div>

            <span className="rounded-full bg-[var(--color-cream-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--color-text-soft)]">
              {group.photos.length === 1
                ? t('gallery.publicPhotoCountSingle')
                : t('gallery.publicPhotoCount', { count: group.photos.length })}
            </span>
          </div>

          <div className="mt-3.5 grid grid-cols-3 gap-2.5">
            {group.photos.map((photo) => (
              <button
                key={photo.id}
                type="button"
                onClick={() => setLightboxPhotoId(photo.id)}
                className="motion-press group relative aspect-square overflow-hidden rounded-2xl border border-[var(--color-divider)] bg-[var(--color-cream-soft)] text-left cursor-pointer"
              >
                <img
                  src={photo.url}
                  alt={photo.caption || `${petName} in ${group.heading}`}
                  loading="lazy"
                  className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/65 via-black/20 to-transparent px-2 pb-1.5 pt-5">
                  <p className="truncate text-[10px] font-semibold text-white/95">
                    {photo.caption || formatGalleryDate(photo.takenAt, language)}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>
      ))}

      {galleryQuery.hasNextPage && (
        <div className="pt-2 text-center">
          <button
            type="button"
            disabled={galleryQuery.isFetchingNextPage}
            onClick={() => void galleryQuery.fetchNextPage()}
            className="motion-press petdesk-pill border border-[var(--color-border)] bg-[var(--color-surface)] px-6 py-2 text-xs font-bold text-[var(--color-text)] hover:border-[var(--color-primary)] disabled:opacity-60 cursor-pointer"
          >
            {galleryQuery.isFetchingNextPage
              ? t('common.loading')
              : t('gallery.loadOlderMonths')}
          </button>
        </div>
      )}

      <GalleryLightbox
        photos={allPhotos}
        activePhotoId={lightboxPhotoId}
        petId={petId}
        petName={petName}
        petBirthdate={petBirthdate}
        readOnly
        onSelectPhotoId={(id) => setLightboxPhotoId(id)}
        onClose={() => setLightboxPhotoId(null)}
      />
    </div>
  )
}
