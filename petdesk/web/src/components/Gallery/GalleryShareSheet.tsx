import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import {
  Check,
  Copy,
  ExternalLink,
  Globe,
  Lock,
  Share2,
  ShieldCheck,
  X,
} from 'lucide-react'
import { useQueryClient, type InfiniteData } from '@tanstack/react-query'
import { api, type GalleryResponse, type PetItem } from '../../lib/api'
import { useLanguage } from '../../contexts/LanguageContext'
import { useToast } from '../../contexts/ToastContext'
import { blurActiveFormControl, useBodyScrollLock } from '../../hooks/useBodyScrollLock'
import { useSheetSwipeToDismiss } from '../../hooks/useSheetSwipeToDismiss'
import {
  patchGalleryCache,
  restoreQueryCaches,
  snapshotQueryCaches,
} from '../../lib/optimisticCache'
import { hasCustomPetAvatar } from '../../lib/mochiAvatar'
import { PetAvatar } from '../Pets/PetAvatar'

export interface GalleryShareSheetProps {
  open: boolean
  pet: PetItem | null
  isPublic: boolean
  onClose: () => void
}

export function buildPublicGalleryUrl(petId: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  return `${origin}/gallery/public/${encodeURIComponent(petId)}`
}

interface InnerProps {
  pet: PetItem
  isPublic: boolean
  onClose: () => void
}

function GalleryShareSheetInner({ pet, isPublic, onClose }: InnerProps) {
  const queryClient = useQueryClient()
  const { t } = useLanguage()
  const { showToast } = useToast()

  const [closing, setClosing] = useState(false)
  const [copied, setCopied] = useState(false)
  const [saving, setSaving] = useState(false)

  useBodyScrollLock(true)

  const { backdropRef, sheetRef } = useSheetSwipeToDismiss({
    open: true,
    onDismiss: onClose,
    disabled: closing,
  })

  // External keyboard sync: close on Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setClosing(true)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const requestClose = () => {
    blurActiveFormControl()
    setClosing(true)
  }

  const isOwner = (pet.accessRole ?? 'OWNER') === 'OWNER'
  const publicUrl = buildPublicGalleryUrl(pet.id)
  const hasCustom = hasCustomPetAvatar(pet.avatarUrl)

  const handleSelectVisibility = (nextPublic: boolean) => {
    if (!isOwner || saving || nextPublic === isPublic) return

    const snapshot = snapshotQueryCaches(queryClient, [['pets'], ['gallery', pet.id]])
    setSaving(true)

    queryClient.setQueryData<{ items: PetItem[] }>(['pets'], (old) =>
      old
        ? {
            ...old,
            items: old.items.map((p) =>
              p.id === pet.id ? { ...p, isGalleryPublic: nextPublic } : p,
            ),
          }
        : old,
    )
    patchGalleryCache(queryClient, pet.id, (old: InfiniteData<GalleryResponse>) => ({
      ...old,
      pages: old.pages.map((page) => ({
        ...page,
        pet: { ...page.pet, isGalleryPublic: nextPublic },
      })),
    }))

    void api
      .updatePet(pet.id, { isGalleryPublic: nextPublic })
      .then(({ pet: updated }) => {
        queryClient.setQueryData<{ items: PetItem[] }>(['pets'], (old) =>
          old
            ? {
                ...old,
                items: old.items.map((p) => (p.id === updated.id ? updated : p)),
              }
            : old,
        )
        patchGalleryCache(queryClient, pet.id, (old: InfiniteData<GalleryResponse>) => ({
          ...old,
          pages: old.pages.map((page) => ({
            ...page,
            pet: { ...page.pet, isGalleryPublic: updated.isGalleryPublic },
          })),
        }))
        void queryClient.invalidateQueries({ queryKey: ['public-gallery', pet.id] })
        showToast({
          message: nextPublic
            ? t('gallery.visibilityUpdatedPublic', { name: pet.name })
            : t('gallery.visibilityUpdatedPrivate', { name: pet.name }),
          tone: 'success',
        })
      })
      .catch((err) => {
        restoreQueryCaches(queryClient, snapshot)
        showToast(err instanceof Error ? err.message : t('gallery.visibilityUpdateFailed'))
      })
      .finally(() => {
        setSaving(false)
      })
  }

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl)
      setCopied(true)
      showToast({ message: t('gallery.publicLinkCopied'), tone: 'success' })
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      showToast({ message: publicUrl, tone: 'info' })
    }
  }

  const handleShareLink = async () => {
    const text = t('gallery.sharePublicMessage', { name: pet.name, link: publicUrl })
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: t('gallery.sharePublicTitle', { name: pet.name }),
          text,
          url: publicUrl,
        })
        return
      } catch {
        // Fall through to WhatsApp if cancelled/unavailable
      }
    }
    const waUrl = `https://wa.me/?text=${encodeURIComponent(text)}`
    window.open(waUrl, '_blank', 'noopener,noreferrer')
  }

  return createPortal(
    <div
      ref={backdropRef}
      role="dialog"
      aria-modal="true"
      aria-label={t('gallery.shareSheetTitle', { name: pet.name })}
      onClick={(e) => {
        if (e.target === e.currentTarget) requestClose()
      }}
      className={`fixed inset-0 z-50 flex items-end justify-center bg-black/45 sm:items-center sm:p-4 ${
        closing ? 'motion-backdrop-exit' : 'motion-backdrop-enter'
      }`}
    >
      <div
        ref={sheetRef}
        onAnimationEnd={(e) => {
          if (closing && e.target === e.currentTarget) {
            onClose()
          }
        }}
        className={`flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-[var(--color-divider)] bg-[var(--color-surface)] shadow-2xl sm:rounded-3xl ${
          closing ? 'motion-sheet-exit' : 'motion-sheet-enter'
        }`}
      >
        {/* Drag grabber + header */}
        <div
          data-sheet-drag-handle="true"
          className="shrink-0 border-b border-[var(--color-divider)] px-5 pb-3.5 pt-2.5"
        >
          <div className="mx-auto mb-2.5 h-1.5 w-11 rounded-full bg-[var(--color-border)] sm:hidden" />
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <PetAvatar pet={pet} size="md" shape="squircle" fallback="emoji" ring={hasCustom} />
              <div className="min-w-0">
                <h2 className="truncate font-heading text-base font-extrabold text-[var(--color-text)]">
                  {t('gallery.shareSheetTitle', { name: pet.name })}
                </h2>
                <p className="text-xs text-[var(--color-text-muted)]">
                  {t('gallery.shareSheetSubtitle', { name: pet.name })}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={requestClose}
              aria-label={t('common.close')}
              className="motion-press flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--color-cream-soft)] text-[var(--color-text-soft)] hover:text-[var(--color-text)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-3.5 overflow-y-auto px-5 py-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-5">
          {!isOwner && (
            <div className="flex items-start gap-2 rounded-2xl border border-[var(--color-divider)] bg-[var(--color-cream-soft)] px-3.5 py-2.5 text-xs text-[var(--color-text-soft)]">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-secondary-hover)]" />
              <p>{t('gallery.visibilityOwnerOnlyNote')}</p>
            </div>
          )}

          {/* Visibility Options */}
          <div className="space-y-2.5" role="radiogroup" aria-label={t('gallery.shareSheetTitle', { name: pet.name })}>
            <button
              type="button"
              role="radio"
              aria-checked={!isPublic}
              disabled={!isOwner || saving}
              onClick={() => handleSelectVisibility(false)}
              className={`motion-press flex w-full items-start gap-3 rounded-2xl border-2 p-3.5 text-left transition ${
                !isPublic
                  ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)]'
                  : 'border-[var(--color-divider)] bg-[var(--color-cream-soft)] hover:border-[var(--color-border)]'
              } ${isOwner ? 'cursor-pointer' : 'cursor-default opacity-90'}`}
            >
              <span
                className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                  !isPublic
                    ? 'bg-[var(--color-primary)] text-white'
                    : 'bg-[var(--color-surface)] text-[var(--color-text-soft)]'
                }`}
              >
                <Lock className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-heading text-sm font-extrabold text-[var(--color-text)]">
                    {t('gallery.visibilityPrivateTitle')}
                  </p>
                  {!isPublic && (
                    <span className="motion-pop flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--color-primary)] text-white">
                      <Check className="h-3 w-3" />
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs leading-relaxed text-[var(--color-text-soft)]">
                  {t('gallery.visibilityPrivateBody')}
                </p>
              </div>
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={isPublic}
              disabled={!isOwner || saving}
              onClick={() => handleSelectVisibility(true)}
              className={`motion-press flex w-full items-start gap-3 rounded-2xl border-2 p-3.5 text-left transition ${
                isPublic
                  ? 'border-emerald-500 bg-emerald-50/70 dark:border-emerald-400/60 dark:bg-emerald-500/15'
                  : 'border-[var(--color-divider)] bg-[var(--color-cream-soft)] hover:border-[var(--color-border)]'
              } ${isOwner ? 'cursor-pointer' : 'cursor-default opacity-90'}`}
            >
              <span
                className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                  isPublic
                    ? 'bg-emerald-600 text-white dark:bg-emerald-500'
                    : 'bg-[var(--color-surface)] text-[var(--color-text-soft)]'
                }`}
              >
                <Globe className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-heading text-sm font-extrabold text-[var(--color-text)]">
                    {t('gallery.visibilityPublicTitle')}
                  </p>
                  {isPublic && (
                    <span className="motion-pop flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white dark:bg-emerald-500">
                      <Check className="h-3 w-3" />
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs leading-relaxed text-[var(--color-text-soft)]">
                  {t('gallery.visibilityPublicBody')}
                </p>
              </div>
            </button>
          </div>

          {/* Shareable Public Link Panel when Public */}
          {isPublic && (
            <div className="motion-modal-enter rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3.5 dark:border-emerald-500/30 dark:bg-emerald-500/10">
              <p className="text-xs font-extrabold text-emerald-900 dark:text-emerald-200">
                {t('gallery.publicLinkHeading')}
              </p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-emerald-800/90 dark:text-emerald-200/80">
                {t('gallery.publicLinkHint', { name: pet.name })}
              </p>

              <div className="mt-2.5 flex items-center gap-2 rounded-xl border border-emerald-200/80 bg-[var(--color-surface)] px-3 py-2 dark:border-emerald-500/25">
                <code className="min-w-0 flex-1 truncate font-mono text-[11px] text-[var(--color-text-soft)]">
                  {publicUrl}
                </code>
              </div>

              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyLink()}
                  className="motion-press petdesk-pill inline-flex items-center gap-1.5 border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-1.5 text-xs font-bold text-[var(--color-text)] hover:border-[var(--color-primary)] cursor-pointer"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copied ? t('family.copied') : t('gallery.copyPublicLink')}
                </button>

                <button
                  type="button"
                  onClick={() => void handleShareLink()}
                  className="motion-press petdesk-pill inline-flex items-center gap-1.5 bg-[var(--color-secondary)] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[var(--color-secondary-hover)] cursor-pointer"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  {t('gallery.sharePublicLink')}
                </button>

                <Link
                  to={`/gallery/public/${encodeURIComponent(pet.id)}`}
                  onClick={requestClose}
                  className="motion-press petdesk-pill inline-flex items-center gap-1.5 border border-emerald-300 bg-[var(--color-surface)] px-3.5 py-1.5 text-xs font-bold text-emerald-700 hover:border-emerald-500 dark:border-emerald-500/40 dark:text-emerald-300"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  {t('gallery.previewPublicLink')}
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}

export function GalleryShareSheet({ open, pet, isPublic, onClose }: GalleryShareSheetProps) {
  if (!open || !pet) return null
  return <GalleryShareSheetInner key={pet.id} pet={pet} isPublic={isPublic} onClose={onClose} />
}
