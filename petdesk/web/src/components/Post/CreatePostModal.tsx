import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { ImagePlus, Loader2, X } from 'lucide-react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, uploadPhotoFile } from '../../lib/api'
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock'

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

export function CreatePostModal({ open, onClose }: CreatePostModalProps) {
  const queryClient = useQueryClient()
  const [content, setContent] = useState('')
  const [photos, setPhotos] = useState<PendingPhoto[]>([])
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [closing, setClosing] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const requestClose = useCallback(() => {
    setClosing(true)
  }, [])

  useBodyScrollLock(open)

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

  const createMutation = useMutation({
    mutationFn: async () => {
      const uploadedImages: Array<{ objectKey: string; url: string }> = []
      for (const item of photos) {
        const uploaded = await uploadPhotoFile(item.file)
        uploadedImages.push(uploaded)
      }
      return api.createPost({ content: content.trim(), images: uploadedImages })
    },
    onSuccess: async () => {
      for (const p of photos) URL.revokeObjectURL(p.previewUrl)
      setContent('')
      setPhotos([])
      setErrorMsg(null)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['feed'] }),
        queryClient.invalidateQueries({ queryKey: ['auth', 'me'] }),
        queryClient.invalidateQueries({ queryKey: ['my-posts'] }),
      ])
      requestClose()
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : 'Could not publish post')
    },
  })

  if (!open) return null

  const handleSelectFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    e.target.value = ''
    setErrorMsg(null)

    const next: PendingPhoto[] = []
    for (const file of files) {
      if (!ALLOWED_TYPES.has(file.type)) {
        setErrorMsg('Photos only: please choose JPEG, PNG, or WebP images.')
        continue
      }
      if (file.size > 10 * 1024 * 1024) {
        setErrorMsg('Each photo must be 10 MB or smaller.')
        continue
      }
      if (photos.length + next.length >= MAX_PHOTOS) {
        setErrorMsg(`You can attach up to ${MAX_PHOTOS} photos per post.`)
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
      setErrorMsg('Write something or attach at least one pet photo.')
      return
    }
    setErrorMsg(null)
    createMutation.mutate()
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-post-modal-title"
      className={`fixed inset-0 z-50 flex items-center justify-center overscroll-contain bg-black/50 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur-[2px] ${
        closing ? 'motion-backdrop-exit' : 'motion-backdrop-enter'
      }`}
      onClick={requestClose}
    >
      <div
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
        <div className="flex items-center justify-between border-b border-[var(--color-divider)] pb-3">
          <h2
            id="create-post-modal-title"
            className="font-heading text-lg font-bold text-[var(--color-text)]"
          >
            Share with Community
          </h2>
          <button
            type="button"
            onClick={requestClose}
            aria-label="Close composer"
            className="motion-press rounded-full p-1.5 text-[var(--color-text-muted)] hover:bg-[var(--color-bg)] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <textarea
            ref={textareaRef}
            autoFocus
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={4}
            maxLength={2000}
            placeholder="Ask a pet-care question, share a milestone, or post a cute update..."
            className="w-full resize-none rounded-xl border border-[var(--color-divider)] bg-[var(--color-bg)] p-3.5 text-sm text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-primary)] focus:bg-white focus:outline-none"
          />

          {photos.length > 0 && (
            <div className="grid grid-cols-3 gap-2">
              {photos.map((p) => (
                <div key={p.id} className="relative aspect-square overflow-hidden rounded-xl">
                  <img src={p.previewUrl} alt="Upload preview" className="h-full w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => removePhoto(p.id)}
                    aria-label="Remove photo"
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
              <span>Photos ({photos.length}/{MAX_PHOTOS})</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                className="hidden"
                onChange={handleSelectFiles}
                disabled={createMutation.isPending || photos.length >= MAX_PHOTOS}
              />
            </label>

            <button
              type="submit"
              disabled={createMutation.isPending}
              className="motion-press petdesk-pill inline-flex items-center gap-2 bg-[var(--color-primary)] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-primary-hover)] disabled:opacity-60 cursor-pointer"
            >
              {createMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Post
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  )
}
