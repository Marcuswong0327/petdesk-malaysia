import { useCallback, useEffect, useRef, useState, type FormEvent, type TouchEvent } from 'react'
import { createPortal } from 'react-dom'
import { Calendar, ImagePlus, Loader2, Lock, Sparkles, X } from 'lucide-react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, uploadPhotoFile, type GalleryQuota } from '../../lib/api'
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock'
import {
  formatMonthHeading,
  toLocalDateInputValue,
  toMonthKeyFromDateInput,
} from '../../lib/galleryUtils'

interface PendingGalleryPhoto {
  id: string
  file: File
  previewUrl: string
}

interface GalleryUploadSheetInnerProps {
  petId: string
  petName: string
  initialDate: string
  countsByMonth: Record<string, number>
  quota: GalleryQuota
  onClose: () => void
}

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

function GalleryUploadSheetInner({
  petId,
  petName,
  initialDate,
  countsByMonth,
  quota,
  onClose,
}: GalleryUploadSheetInnerProps) {
  const queryClient = useQueryClient()
  const [takenDate, setTakenDate] = useState(initialDate)
  const [caption, setCaption] = useState('')
  const [pendingPhotos, setPendingPhotos] = useState<PendingGalleryPhoto[]>([])
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [upgradePromptOpen, setUpgradePromptOpen] = useState(false)
  const [closing, setClosing] = useState(false)
  const [dragOffsetY, setDragOffsetY] = useState(0)
  const dragStartYRef = useRef<number | null>(null)

  const requestClose = useCallback(() => {
    setClosing(true)
  }, [])

  useBodyScrollLock(true)

  // Escape key listener (external DOM sync — AGENTS.md Section 4.6)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') requestClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [requestClose])

  const selectedMonthKey = toMonthKeyFromDateInput(takenDate)
  const usedInMonth = countsByMonth[selectedMonthKey] ?? 0
  const remainingSlots = Math.max(0, quota.effectiveLimit - usedInMonth)
  const remainingAfterPending = Math.max(0, remainingSlots - pendingPhotos.length)
  const isFreePlan = quota.effectiveLimit <= quota.freeLimit

  const uploadMutation = useMutation({
    mutationFn: async () => {
      if (pendingPhotos.length === 0) {
        throw new Error('Select at least one photo to upload.')
      }
      if (pendingPhotos.length > remainingSlots) {
        throw new Error(
          remainingSlots === 0
            ? `${formatMonthHeading(selectedMonthKey)} already has ${quota.effectiveLimit}/${quota.effectiveLimit} photos.`
            : `Only ${remainingSlots} photo ${remainingSlots === 1 ? 'slot' : 'slots'} left for ${formatMonthHeading(selectedMonthKey)}.`,
        )
      }

      const uploaded: Array<{ objectKey: string; url: string }> = []
      for (const item of pendingPhotos) {
        const res = await uploadPhotoFile(item.file, 'gallery')
        uploaded.push(res)
      }

      return api.createGalleryPhotos({
        petId,
        takenAt: takenDate,
        caption: caption.trim() || null,
        photos: uploaded,
      })
    },
    onSuccess: async () => {
      for (const p of pendingPhotos) URL.revokeObjectURL(p.previewUrl)
      await queryClient.invalidateQueries({ queryKey: ['gallery', petId] })
      requestClose()
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : 'Could not upload growth photos')
    },
  })

  const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    dragStartYRef.current = e.touches[0]?.clientY ?? null
  }

  const handleTouchMove = (e: TouchEvent<HTMLDivElement>) => {
    if (dragStartYRef.current === null) return
    const delta = (e.touches[0]?.clientY ?? 0) - dragStartYRef.current
    if (delta > 0) setDragOffsetY(delta)
  }

  const handleTouchEnd = () => {
    if (dragStartYRef.current === null) return
    dragStartYRef.current = null
    if (dragOffsetY > 110) {
      setDragOffsetY(0)
      requestClose()
    } else {
      setDragOffsetY(0)
    }
  }

  const handleSelectFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    e.target.value = ''
    if (files.length === 0) return
    setErrorMsg(null)

    const next: PendingGalleryPhoto[] = []
    for (const file of files) {
      if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
        setErrorMsg('Photos only: JPEG, PNG, or WebP supported.')
        continue
      }
      if (file.size > 10 * 1024 * 1024) {
        setErrorMsg('Each photo must be 10 MB or smaller.')
        continue
      }
      if (pendingPhotos.length + next.length >= remainingSlots) {
        setUpgradePromptOpen(true)
        break
      }
      next.push({
        id: `${file.name}-${Date.now()}-${Math.random()}`,
        file,
        previewUrl: URL.createObjectURL(file),
      })
    }

    if (next.length > 0) {
      setPendingPhotos((prev) => [...prev, ...next])
    }
  }

  const removePending = (id: string) => {
    setPendingPhotos((prev) => {
      const target = prev.find((p) => p.id === id)
      if (target) URL.revokeObjectURL(target.previewUrl)
      return prev.filter((p) => p.id !== id)
    })
  }

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setErrorMsg(null)
    uploadMutation.mutate()
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Add Growth Photos"
      className={`fixed inset-0 z-50 flex items-end justify-center overscroll-contain bg-black/50 pt-[max(0.75rem,env(safe-area-inset-top))] sm:items-center sm:p-4 ${
        closing ? 'motion-backdrop-exit' : 'motion-backdrop-enter'
      }`}
      onClick={requestClose}
    >
      <div
        className={`flex max-h-full w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-[var(--color-bg)] shadow-2xl sm:max-h-[90dvh] sm:rounded-3xl ${
          closing ? 'motion-sheet-exit' : 'motion-sheet-enter'
        }`}
        style={
          dragOffsetY > 0
            ? { transform: `translate3d(0, ${dragOffsetY}px, 0)`, transition: 'none' }
            : undefined
        }
        onAnimationEnd={(e) => {
          if (closing && e.target === e.currentTarget) onClose()
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Brand Strip (drag down to dismiss) */}
        <div
          className="shrink-0 touch-none bg-[var(--color-accent)] px-4 pb-3 pt-2.5"
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        >
          <div className="mx-auto mb-2.5 h-1.5 w-11 rounded-full bg-[var(--color-text)]/25" />
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="truncate font-heading text-base font-bold text-[var(--color-text)]">
                Add Growth Photos
              </h2>
              <p className="text-xs font-semibold text-[var(--color-text-soft)]">
                For {petName} · {formatMonthHeading(selectedMonthKey)}
              </p>
            </div>
            <button
              type="button"
              onClick={requestClose}
              aria-label="Close upload sheet"
              className="motion-press flex h-8 w-8 items-center justify-center rounded-full bg-white/75 text-[var(--color-text)] hover:bg-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Form Body */}
        <form
          id="gallery-upload-form"
          onSubmit={handleSubmit}
          className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-5"
        >
          {errorMsg && (
            <div className="motion-modal-enter rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-600">
              {errorMsg}
            </div>
          )}

          {/* Taken Date (supports backfilling any earlier month) */}
          <div className="petdesk-card p-4">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="gallery-taken-date"
                className="flex items-center gap-1.5 font-heading text-xs font-bold uppercase tracking-wide text-[var(--color-text-muted)]"
              >
                <Calendar className="h-3.5 w-3.5 text-[var(--color-primary)]" />
                Photo Date
              </label>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                  remainingSlots > 0
                    ? 'bg-[var(--color-secondary-soft)] text-[var(--color-secondary-hover)]'
                    : 'bg-[var(--color-accent-soft)] text-[var(--color-accent-dark)]'
                }`}
              >
                {usedInMonth}/{quota.effectiveLimit} used in {formatMonthHeading(selectedMonthKey)}
              </span>
            </div>
            <input
              id="gallery-taken-date"
              type="date"
              required
              max={toLocalDateInputValue(new Date())}
              value={takenDate}
              onChange={(e) => {
                setTakenDate(e.target.value)
                setErrorMsg(null)
              }}
              className="mt-2 block w-full min-w-0 max-w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-3.5 py-2.5 text-sm font-semibold text-[var(--color-text)] focus:border-[var(--color-primary)] focus:bg-white focus:outline-none"
            />
            <p className="mt-1.5 text-[11px] text-[var(--color-text-muted)]">
              Pick any past date to backfill earlier months in {petName}&apos;s timeline.
            </p>
          </div>

          {/* Photos Picker (3 Free Slots + Locked PetDesk Plus Slot) */}
          <div className="petdesk-card p-4">
            <div className="flex items-center justify-between">
              <p className="font-heading text-xs font-bold uppercase tracking-wide text-[var(--color-text-muted)]">
                Photos ({pendingPhotos.length} selected)
              </p>
              <span className="rounded-full bg-[var(--color-cream-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--color-text-soft)]">
                {quota.freeLimit} Free/mo · +{quota.plusLimit - quota.freeLimit} Plus
              </span>
            </div>

            <div className="mt-3 grid grid-cols-4 gap-2.5">
              {pendingPhotos.map((item) => (
                <div
                  key={item.id}
                  className="motion-modal-enter relative aspect-square overflow-hidden rounded-2xl border border-[var(--color-divider)]"
                >
                  <img
                    src={item.previewUrl}
                    alt="Selected growth preview"
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => removePending(item.id)}
                    aria-label="Remove photo"
                    className="motion-press absolute right-1 top-1 rounded-full bg-black/65 p-1 text-white hover:bg-black cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}

              {remainingAfterPending > 0 && (
                <label className="motion-press flex aspect-square flex-col items-center justify-center rounded-2xl bg-[var(--color-accent)] text-[var(--color-text)] shadow-xs hover:brightness-95 cursor-pointer">
                  <ImagePlus className="h-6 w-6" />
                  <span className="mt-1 text-[10px] font-bold">Add</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    className="hidden"
                    onChange={handleSelectFiles}
                    disabled={uploadMutation.isPending}
                  />
                </label>
              )}

              {isFreePlan && (
                <button
                  type="button"
                  onClick={() => setUpgradePromptOpen(true)}
                  aria-label="PetDesk Plus extra monthly slots"
                  className="motion-press flex aspect-square flex-col items-center justify-center rounded-2xl border border-[var(--color-divider)] bg-[var(--color-cream-soft)] text-[var(--color-accent-dark)] hover:border-[var(--color-accent-dark)] cursor-pointer"
                >
                  <Lock className="h-5 w-5" />
                  <span className="mt-1 text-[10px] font-bold">Plus</span>
                </button>
              )}
            </div>

            {(upgradePromptOpen || remainingSlots === 0) && isFreePlan && (
              <div className="motion-modal-enter mt-3 flex items-start justify-between gap-2 rounded-xl bg-[var(--color-accent-soft)] p-3 text-xs text-[var(--color-text)]">
                <div className="flex items-start gap-2">
                  <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-accent-dark)]" />
                  <div>
                    <p className="font-heading font-bold">PetDesk Plus — Monthly Albums</p>
                    <p className="mt-0.5 text-[11px] text-[var(--color-text-soft)]">
                      Free accounts include {quota.freeLimit} photos per pet each month. Upgrade to
                      PetDesk Plus to save up to {quota.plusLimit} photos per month!
                    </p>
                  </div>
                </div>
                {remainingSlots > 0 && (
                  <button
                    type="button"
                    onClick={() => setUpgradePromptOpen(false)}
                    aria-label="Dismiss upgrade message"
                    className="text-[var(--color-text-muted)] cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Optional Caption */}
          <div className="petdesk-card p-4">
            <label
              htmlFor="gallery-caption"
              className="block font-heading text-xs font-bold uppercase tracking-wide text-[var(--color-text-muted)]"
            >
              Caption (optional)
            </label>
            <textarea
              id="gallery-caption"
              rows={2}
              maxLength={300}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="e.g., First beach walk, grew so fluffy this month!"
              className="mt-2 w-full resize-none rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-3 text-sm text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-primary)] focus:bg-white focus:outline-none"
            />
          </div>
        </form>

        {/* Sticky Footer */}
        <div className="shrink-0 border-t border-[var(--color-divider)] bg-white px-4 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:p-4">
          <button
            type="submit"
            form="gallery-upload-form"
            disabled={
              uploadMutation.isPending ||
              pendingPhotos.length === 0 ||
              pendingPhotos.length > remainingSlots
            }
            className="motion-press petdesk-pill flex w-full items-center justify-center gap-2 bg-[var(--color-primary)] py-3 text-sm font-bold text-white shadow-sm hover:bg-[var(--color-primary-hover)] disabled:opacity-50 cursor-pointer"
          >
            {uploadMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            {uploadMutation.isPending
              ? 'Uploading...'
              : `Save ${pendingPhotos.length || ''} ${pendingPhotos.length === 1 ? 'Photo' : 'Photos'}`}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}

export interface GalleryUploadSheetProps {
  open: boolean
  sessionKey: number
  petId: string
  petName: string
  initialDate: string
  countsByMonth: Record<string, number>
  quota: GalleryQuota
  onClose: () => void
}

export function GalleryUploadSheet({
  open,
  sessionKey,
  petId,
  petName,
  initialDate,
  countsByMonth,
  quota,
  onClose,
}: GalleryUploadSheetProps) {
  if (!open) return null
  return (
    <GalleryUploadSheetInner
      key={sessionKey}
      petId={petId}
      petName={petName}
      initialDate={initialDate}
      countsByMonth={countsByMonth}
      quota={quota}
      onClose={onClose}
    />
  )
}
