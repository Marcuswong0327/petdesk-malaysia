import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { ImagePlus, Sparkles, X } from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import { useLanguage } from '../../contexts/LanguageContext'
import { useUploadQueue } from '../../contexts/UploadQueueContext'
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock'
import { useSheetSwipeToDismiss } from '../../hooks/useSheetSwipeToDismiss'
import type { TranslationKey } from '../../i18n'

interface CreatePostModalProps {
  open: boolean
  onClose: () => void
}

interface PendingPhoto {
  id: string
  file: File
  previewUrl: string
}

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])
const MAX_PHOTOS = 6

const CAPTION_PROMPT_KEYS: readonly TranslationKey[] = [
  'post.captionIdea1',
  'post.captionIdea2',
  'post.captionIdea3',
  'post.captionIdea4',
  'post.captionIdea5',
] as const

export function CreatePostModal({ open, onClose }: CreatePostModalProps) {
  const { user } = useAuth()
  const { t } = useLanguage()
  const { enqueuePostUpload } = useUploadQueue()
  const [content, setContent] = useState('')
  const [photos, setPhotos] = useState<PendingPhoto[]>([])
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [closing, setClosing] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const requestClose = useCallback(() => {
    setClosing(true)
  }, [])

  useBodyScrollLock(open)

  const { backdropRef, sheetRef } = useSheetSwipeToDismiss({
    open,
    onDismiss: () => {
      setClosing(false)
      onClose()
    },
    disabled: closing,
  })

  useEffect(() => {
    if (!open) return
    const frameId = window.requestAnimationFrame(() => {
      textareaRef.current?.focus()
    })
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') requestClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.cancelAnimationFrame(frameId)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open, requestClose])

  if (!open) return null

  const handleSelectFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    e.target.value = ''
    setErrorMsg(null)

    const next: PendingPhoto[] = []
    for (const file of files) {
      if (!ALLOWED_TYPES.has(file.type)) {
        setErrorMsg(t('post.photosOnlyError'))
        continue
      }
      if (file.size > 10 * 1024 * 1024) {
        setErrorMsg(t('post.photoTooLargeError'))
        continue
      }
      if (photos.length + next.length >= MAX_PHOTOS) {
        setErrorMsg(t('post.maxPhotosError', { max: MAX_PHOTOS }))
        break
      }
      next.push({
        id: `${file.name}-${Date.now()}-${Math.random()}`,
        file,
        previewUrl: URL.createObjectURL(file),
      })
    }
    if (next.length > 0) {
      setPhotos((prev) => [...prev, ...next])
    }
  }

  const removePhoto = (id: string) => {
    setPhotos((prev) => {
      const target = prev.find((p) => p.id === id)
      if (target) URL.revokeObjectURL(target.previewUrl)
      return prev.filter((p) => p.id !== id)
    })
  }

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!content.trim() && photos.length === 0) {
      setErrorMsg(t('post.emptyPostError'))
      return
    }
    if (!user) return

    enqueuePostUpload({
      content: content.trim(),
      files: photos.map((p) => p.file),
      previewUrls: photos.map((p) => p.previewUrl),
      author: {
        id: user.id,
        displayName: user.displayName,
        avatarUrl: user.avatarUrl,
      },
    })

    // Transfer previewUrl ownership to UploadQueueContext (do not revoke here)
    setContent('')
    setPhotos([])
    setErrorMsg(null)
    requestClose()
  }

  return createPortal(
    <div
      ref={backdropRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-post-modal-title"
      className={`fixed inset-0 z-50 flex items-center justify-center overscroll-contain bg-black/50 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur-[2px] ${
        closing ? 'motion-backdrop-exit' : 'motion-backdrop-enter'
      }`}
      onClick={requestClose}
    >
      <div
        ref={sheetRef}
        className={`max-h-full w-full max-w-lg overflow-y-auto overscroll-contain rounded-3xl bg-white p-5 shadow-2xl ${
          closing ? 'motion-modal-exit' : 'motion-modal-enter'
        }`}
        onAnimationEnd={(e) => {
          if (closing && e.target === e.currentTarget) {
            setClosing(false)
            onClose()
          }
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          data-sheet-drag-handle
          className="touch-none select-none border-b border-[var(--color-divider)] pb-3"
        >
          <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-[var(--color-border)] sm:hidden" />
          <div className="flex items-center justify-between">
            <h2
              id="create-post-modal-title"
              className="font-heading text-lg font-bold text-[var(--color-text)]"
            >
              {t('post.shareWithCommunity')}
            </h2>
            <button
              type="button"
              onClick={requestClose}
              aria-label={t('post.closeComposerAria')}
              className="motion-press rounded-full p-1.5 text-[var(--color-text-muted)] hover:bg-[var(--color-bg)] cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <textarea
            ref={textareaRef}
            autoFocus
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={4}
            maxLength={2000}
            placeholder={t('post.composerPlaceholder')}
            className="w-full resize-none rounded-xl border border-[var(--color-divider)] bg-[var(--color-bg)] p-3.5 text-sm text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-primary)] focus:bg-white focus:outline-none"
          />

          {/* Quick-tap caption ideas */}
          <div className="space-y-1.5">
            <p className="flex items-center gap-1 text-[11px] font-semibold text-[var(--color-text-muted)]">
              <Sparkles className="h-3 w-3 text-[var(--color-primary)]" />
              {t('post.captionIdeasPrompt')}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {CAPTION_PROMPT_KEYS.map((promptKey) => {
                const promptText = t(promptKey)
                return (
                  <button
                    key={promptKey}
                    type="button"
                    onClick={() => {
                      setContent((prev) =>
                        prev.trim() ? `${prev.trim()} ${promptText}` : promptText,
                      )
                      textareaRef.current?.focus()
                    }}
                    className="motion-press petdesk-pill border border-[var(--color-divider)] bg-[var(--color-cream-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--color-text-soft)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)] cursor-pointer"
                  >
                    {promptText}
                  </button>
                )
              })}
            </div>
          </div>

          {photos.length > 0 && (
            <div className="grid grid-cols-3 gap-2">
              {photos.map((p) => (
                <div key={p.id} className="relative aspect-square overflow-hidden rounded-xl">
                  <img src={p.previewUrl} alt="Upload preview" className="h-full w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => removePhoto(p.id)}
                    aria-label={t('post.removePhotoAria')}
                    className="absolute right-1.5 top-1.5 rounded-full bg-black/65 p-1 text-white hover:bg-black cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {errorMsg && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-600">
              {errorMsg}
            </p>
          )}

          <div className="flex items-center justify-between pt-1">
            <label className="motion-press petdesk-pill inline-flex items-center gap-2 border border-[var(--color-border)] bg-white px-3.5 py-2 text-xs font-semibold text-[var(--color-text)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)] cursor-pointer">
              <ImagePlus className="h-4 w-4 text-[var(--color-primary)]" />
              <span>{t('post.photosCount', { count: photos.length, max: MAX_PHOTOS })}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                className="hidden"
                onChange={handleSelectFiles}
                disabled={photos.length >= MAX_PHOTOS}
              />
            </label>

            <button
              type="submit"
              className="motion-press petdesk-pill inline-flex items-center gap-2 bg-[var(--color-primary)] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-primary-hover)] disabled:opacity-60 cursor-pointer"
            >
              {t('post.submitPost')}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  )
}
