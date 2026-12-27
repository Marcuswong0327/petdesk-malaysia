import { useCallback, useEffect, useRef, useState, type FormEvent, type TouchEvent } from 'react'
import { createPortal } from 'react-dom'
import {
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Pencil,
  Trash2,
  X,
} from 'lucide-react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, type GalleryPhotoItem, type PublicGalleryPhotoItem } from '../../lib/api'
import { useLanguage } from '../../contexts/LanguageContext'
import { useToast } from '../../contexts/ToastContext'
import {
  patchGalleryCache,
  restoreQueryCaches,
  snapshotQueryCaches,
  sortGalleryPhotosDesc,
  type QuerySnapshot,
} from '../../lib/optimisticCache'
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock'
import {
  formatGalleryDate,
  formatPetAgeAtMonth,
  toLocalDateInputValue,
  toMonthKeyFromDateInput,
} from '../../lib/galleryUtils'

interface LightboxEditorProps {
  photo: GalleryPhotoItem
  petId: string
  onDone: () => void
}

function LightboxEditor({ photo, petId, onDone }: LightboxEditorProps) {
  const queryClient = useQueryClient()
  const { t } = useLanguage()
  const { showToast } = useToast()
  const [caption, setCaption] = useState(photo.caption ?? '')
  const [takenDate, setTakenDate] = useState(photo.takenAt.slice(0, 10))
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setErrorMsg(null)
    const cleanCaption = caption.trim() || null
    const nextMonthKey = toMonthKeyFromDateInput(takenDate)
    const prevMonthKey = photo.monthKey
    const snapshot = snapshotQueryCaches(queryClient, [['gallery', petId]])

    const optimisticPhoto: GalleryPhotoItem = {
      ...photo,
      caption: cleanCaption,
      takenAt: `${takenDate}T12:00:00.000Z`,
      monthKey: nextMonthKey,
    }

    patchGalleryCache(queryClient, petId, (old) => ({
      ...old,
      pages: old.pages.map((page, pageIdx) => {
        const nextPhotos = sortGalleryPhotosDesc(
          page.photos.map((p) => (p.id === photo.id ? optimisticPhoto : p)),
        )
        if (pageIdx !== 0 || nextMonthKey === prevMonthKey) {
          return { ...page, photos: nextPhotos }
        }
        const nextCounts = { ...page.countsByMonth }
        const dec = Math.max(0, (nextCounts[prevMonthKey] ?? 1) - 1)
        if (dec === 0) delete nextCounts[prevMonthKey]
        else nextCounts[prevMonthKey] = dec
        nextCounts[nextMonthKey] = (nextCounts[nextMonthKey] ?? 0) + 1
        return { ...page, photos: nextPhotos, countsByMonth: nextCounts }
      }),
    }))

    onDone()

    void api
      .updateGalleryPhoto(photo.id, { caption: cleanCaption, takenAt: takenDate })
      .then(({ photo: updated }) => {
        patchGalleryCache(queryClient, petId, (old) => ({
          ...old,
          pages: old.pages.map((page) => ({
            ...page,
            photos: sortGalleryPhotosDesc(
              page.photos.map((p) => (p.id === updated.id ? updated : p)),
            ),
          })),
        }))
      })
      .catch((err) => {
        restoreQueryCaches(queryClient, snapshot)
        showToast(err instanceof Error ? err.message : t('gallery.photoUpdateFailed'))
      })
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="motion-modal-enter mt-2 space-y-2.5 rounded-2xl bg-white/10 p-3 backdrop-blur-md"
    >
      {errorMsg && (
        <p className="rounded-lg bg-red-500/25 px-2.5 py-1.5 text-xs font-semibold text-red-100">
          {errorMsg}
        </p>
      )}
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          type="date"
          required
          max={toLocalDateInputValue(new Date())}
          value={takenDate}
          onChange={(e) => setTakenDate(e.target.value)}
          className="rounded-xl border border-white/20 bg-black/40 px-3 py-1.5 text-xs font-semibold text-white focus:border-[var(--color-accent)] focus:outline-none"
        />
        <input
          type="text"
          maxLength={300}
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          placeholder={t('gallery.milestonePlaceholder')}
          className="flex-1 rounded-xl border border-white/20 bg-black/40 px-3 py-1.5 text-xs text-white placeholder:text-white/50 focus:border-[var(--color-accent)] focus:outline-none"
        />
      </div>
      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onDone}
          className="motion-press petdesk-pill bg-white/15 px-3.5 py-1 text-xs font-semibold text-white hover:bg-white/25 cursor-pointer"
        >
          {t('common.cancel')}
        </button>
        <button
          type="submit"
          className="motion-press petdesk-pill inline-flex items-center gap-1 bg-[var(--color-primary)] px-3.5 py-1 text-xs font-bold text-white hover:bg-[var(--color-primary-hover)] disabled:opacity-60 cursor-pointer"
        >
          <Check className="h-3.5 w-3.5" />
          {t('common.save')}
        </button>
      </div>
    </form>
  )
}

export type LightboxPhotoItem = GalleryPhotoItem | PublicGalleryPhotoItem

function isEditableGalleryPhoto(photo: LightboxPhotoItem): photo is GalleryPhotoItem {
  return 'objectKey' in photo && typeof photo.objectKey === 'string'
}

export interface GalleryLightboxProps {
  photos: LightboxPhotoItem[]
  activePhotoId: string | null
  petId: string
  petName: string
  petBirthdate: string | null
  readOnly?: boolean
  onSelectPhotoId: (photoId: string) => void
  onClose: () => void
}

export function GalleryLightbox({
  photos,
  activePhotoId,
  petId,
  petName,
  petBirthdate,
  readOnly = false,
  onSelectPhotoId,
  onClose,
}: GalleryLightboxProps) {
  const queryClient = useQueryClient()
  const { language, t } = useLanguage()
  const { showToast } = useToast()
  const [editing, setEditing] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [slideDir, setSlideDir] = useState<'forward' | 'back'>('forward')
  const touchStartXRef = useRef<number | null>(null)

  const currentIndex = activePhotoId ? photos.findIndex((p) => p.id === activePhotoId) : -1
  const currentPhoto = currentIndex >= 0 ? photos[currentIndex] : null

  const goPrev = useCallback(() => {
    if (currentIndex <= 0) return
    setEditing(false)
    setConfirmDelete(false)
    setSlideDir('back')
    onSelectPhotoId(photos[currentIndex - 1].id)
  }, [currentIndex, onSelectPhotoId, photos])

  const goNext = useCallback(() => {
    if (currentIndex < 0 || currentIndex >= photos.length - 1) return
    setEditing(false)
    setConfirmDelete(false)
    setSlideDir('forward')
    onSelectPhotoId(photos[currentIndex + 1].id)
  }, [currentIndex, onSelectPhotoId, photos])

  // Keyboard navigation (external DOM sync — AGENTS.md Section 4.6)
  useEffect(() => {
    if (!currentPhoto) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (editing) {
        if (e.key === 'Escape') setEditing(false)
        return
      }
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowLeft') goPrev()
      if (e.key === 'ArrowRight') goNext()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [currentPhoto, editing, goNext, goPrev, onClose])

  const deleteMutation = useMutation<
    { ok: boolean },
    Error,
    LightboxPhotoItem,
    { snapshot: QuerySnapshot }
  >({
    mutationFn: (photo: LightboxPhotoItem) => api.deleteGalleryPhoto(photo.id),
    onMutate: async (photo) => {
      const snapshot = snapshotQueryCaches(queryClient, [['gallery', petId]])
      setConfirmDelete(false)

      const remaining = photos.filter((p) => p.id !== photo.id)
      if (remaining.length === 0) {
        onClose()
      } else {
        const nextIdx = Math.min(currentIndex, remaining.length - 1)
        onSelectPhotoId(remaining[nextIdx].id)
      }

      patchGalleryCache(queryClient, petId, (old) => ({
        ...old,
        pages: old.pages.map((page, pageIdx) => {
          const nextPhotos = page.photos.filter((p) => p.id !== photo.id)
          if (pageIdx !== 0) return { ...page, photos: nextPhotos }
          const nextCounts = { ...page.countsByMonth }
          const dec = Math.max(0, (nextCounts[photo.monthKey] ?? 1) - 1)
          if (dec === 0) delete nextCounts[photo.monthKey]
          else nextCounts[photo.monthKey] = dec
          return { ...page, photos: nextPhotos, countsByMonth: nextCounts }
        }),
      }))

      return { snapshot }
    },
    onError: (_err, _photo, ctx) => {
      if (ctx?.snapshot) restoreQueryCaches(queryClient, ctx.snapshot)
      showToast(t('gallery.photoDeleteFailed'))
    },
  })

  useBodyScrollLock(Boolean(currentPhoto))

  if (!currentPhoto) return null

  const ageBadge = formatPetAgeAtMonth(petBirthdate, currentPhoto.monthKey, language)
  const hasPrev = currentIndex > 0
  const hasNext = currentIndex < photos.length - 1

  const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    if (editing) return
    touchStartXRef.current = e.touches[0]?.clientX ?? null
  }

  const handleTouchEnd = (e: TouchEvent<HTMLDivElement>) => {
    if (editing || touchStartXRef.current === null) return
    const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current
    const delta = endX - touchStartXRef.current
    touchStartXRef.current = null
    if (delta > 50 && hasPrev) goPrev()
    else if (delta < -50 && hasNext) goNext()
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('gallery.viewerAria')}
      className="motion-backdrop-enter fixed inset-0 z-50 flex flex-col overscroll-contain bg-black/92 pt-[env(safe-area-inset-top)] text-white"
      onClick={onClose}
    >
      {/* Top Bar */}
      <div
        className="flex shrink-0 items-center justify-between px-4 py-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-bold">
            {currentIndex + 1} / {photos.length}
          </span>
          <span className="text-xs font-semibold text-white/80">{petName}</span>
        </div>

        <div className="flex items-center gap-2">
          {!readOnly && (
            <>
              <button
                type="button"
                onClick={() => {
                  setEditing((prev) => !prev)
                  setConfirmDelete(false)
                }}
                aria-label={t('gallery.editCaptionDateAria')}
                className={`motion-press flex h-9 w-9 items-center justify-center rounded-full cursor-pointer ${
                  editing ? 'bg-[var(--color-primary)] text-white' : 'bg-white/15 hover:bg-white/25'
                }`}
              >
                <Pencil className="h-4 w-4" />
              </button>

              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => {
                    setConfirmDelete(true)
                    setEditing(false)
                  }}
                  aria-label={t('gallery.deletePhotoAria')}
                  className="motion-press flex h-9 w-9 items-center justify-center rounded-full bg-white/15 hover:bg-red-500/80 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={deleteMutation.isPending}
                  onClick={() => deleteMutation.mutate(currentPhoto)}
                  className="motion-press petdesk-pill inline-flex items-center gap-1.5 bg-red-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-600 disabled:opacity-60 cursor-pointer"
                >
                  {deleteMutation.isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="h-3.5 w-3.5" />
                  )}
                  {t('gallery.confirmDelete')}
                </button>
              )}
            </>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label={t('gallery.closeLightboxAria')}
            className="motion-press flex h-9 w-9 items-center justify-center rounded-full bg-white/15 hover:bg-white/25 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Main Photo Stage with Swipe + Arrows */}
      <div
        className="relative flex flex-1 items-center justify-center overflow-hidden px-4 py-2"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        onClick={(e) => e.stopPropagation()}
      >
        {hasPrev && (
          <button
            type="button"
            onClick={goPrev}
            aria-label={t('gallery.prevPhotoAria')}
            className="motion-press absolute left-3 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-xs hover:bg-white/30 cursor-pointer"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}

        <img
          key={currentPhoto.id}
          src={currentPhoto.url}
          alt={currentPhoto.caption || `${petName} growth photo`}
          className={`max-h-[68dvh] max-w-full rounded-2xl object-contain shadow-2xl ${
            slideDir === 'forward' ? 'motion-step-forward' : 'motion-step-back'
          }`}
        />

        {hasNext && (
          <button
            type="button"
            onClick={goNext}
            aria-label={t('gallery.nextPhotoAria')}
            className="motion-press absolute right-3 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-xs hover:bg-white/30 cursor-pointer"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Bottom Metadata & Inline Editor */}
      <div
        className="mx-auto w-full max-w-2xl shrink-0 px-4 pt-2 pb-[calc(1.5rem+env(safe-area-inset-bottom))]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center gap-2 text-xs text-white/80">
          <span className="inline-flex items-center gap-1 font-semibold">
            <Calendar className="h-3.5 w-3.5 text-[#F6CE5B]" />
            {formatGalleryDate(currentPhoto.takenAt, language)}
          </span>
          {ageBadge && (
            <span className="rounded-full bg-[var(--color-secondary)]/25 px-2.5 py-0.5 text-[11px] font-bold text-[#9BE8E1]">
              {ageBadge}
            </span>
          )}
        </div>

        {!readOnly && editing && isEditableGalleryPhoto(currentPhoto) ? (
          <LightboxEditor
            key={currentPhoto.id}
            photo={currentPhoto}
            petId={petId}
            onDone={() => setEditing(false)}
          />
        ) : currentPhoto.caption ? (
          <p className="mt-1.5 text-sm leading-relaxed text-white/95">
            {currentPhoto.caption}
          </p>
        ) : !readOnly ? (
          <p className="mt-1.5 text-sm leading-relaxed text-white/95">
            <span className="text-white/45 italic">{t('gallery.noCaptionHint')}</span>
          </p>
        ) : null}
      </div>
    </div>,
    document.body
  )
}
