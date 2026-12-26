import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react'
import { createPortal } from 'react-dom'
import { useLocation } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Bug,
  ImagePlus,
  Lightbulb,
  Loader2,
  MessageCircle,
  MessageSquarePlus,
  Send,
  X,
} from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import { useFeedback } from '../../contexts/FeedbackContext'
import { useLanguage } from '../../contexts/LanguageContext'
import { useToast } from '../../contexts/ToastContext'
import {
  api,
  uploadPhotoFile,
  type FeedbackCategory,
} from '../../lib/api'
import { blurActiveFormControl, useBodyScrollLock } from '../../hooks/useBodyScrollLock'
import { useSheetSwipeToDismiss } from '../../hooks/useSheetSwipeToDismiss'
import { ADMIN_FEEDBACK_UNREAD_QUERY_KEY } from '../../hooks/useAdminFeedbackUnreadCount'

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])
const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024
const MAX_MESSAGE_LENGTH = 1000

interface PendingScreenshot {
  file: File
  previewUrl: string
}

function detectClientEnv(): string {
  if (typeof window === 'undefined') return 'web'
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  const isMobile = window.matchMedia?.('(max-width: 767px)').matches
  if (isMobile) return isStandalone ? 'mobile-pwa' : 'mobile-web'
  return isStandalone ? 'desktop-pwa' : 'desktop-web'
}

const CATEGORY_OPTIONS: ReadonlyArray<{
  value: FeedbackCategory
  labelKey: 'feedback.category.bug' | 'feedback.category.idea' | 'feedback.category.other'
  activeClass: string
  Icon: typeof Bug
}> = [
  {
    value: 'BUG',
    labelKey: 'feedback.category.bug',
    activeClass:
      'border-red-300 bg-red-50 text-red-700 dark:border-red-500/40 dark:bg-red-500/15 dark:text-red-300',
    Icon: Bug,
  },
  {
    value: 'IDEA',
    labelKey: 'feedback.category.idea',
    activeClass:
      'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300',
    Icon: Lightbulb,
  },
  {
    value: 'OTHER',
    labelKey: 'feedback.category.other',
    activeClass:
      'border-teal-300 bg-teal-50 text-teal-800 dark:border-teal-500/40 dark:bg-teal-500/15 dark:text-teal-300',
    Icon: MessageCircle,
  },
]

function FeedbackSheetContent({ onClose }: { onClose: () => void }) {
  const { user } = useAuth()
  const { language, t } = useLanguage()
  const { showToast } = useToast()
  const location = useLocation()
  const queryClient = useQueryClient()

  const [category, setCategory] = useState<FeedbackCategory>('IDEA')
  const [message, setMessage] = useState('')
  const [screenshot, setScreenshot] = useState<PendingScreenshot | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [closing, setClosing] = useState(false)

  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const previewUrlRef = useRef<string | null>(null)

  const requestClose = useCallback(() => {
    blurActiveFormControl()
    setClosing(true)
  }, [])

  useBodyScrollLock(true)

  const { backdropRef, sheetRef } = useSheetSwipeToDismiss({
    open: true,
    onDismiss: () => {
      setClosing(false)
      onClose()
    },
    disabled: closing,
  })

  // External DOM sync: autofocus textarea & Escape key listener (AGENTS.md Section 4.6)
  useEffect(() => {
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
  }, [requestClose])

  // External browser resource cleanup: revoke blob preview URL on unmount
  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current)
        previewUrlRef.current = null
      }
    }
  }, [])

  const submitMutation = useMutation({
    mutationFn: async (input: {
      category: FeedbackCategory
      message: string
      file: File | null
    }) => {
      let uploaded: { objectKey: string; url: string } | null = null
      if (input.file) {
        const result = await uploadPhotoFile(input.file, 'feedback')
        uploaded = { objectKey: result.objectKey, url: result.url }
      }
      return api.submitFeedback({
        category: input.category,
        message: input.message,
        screenshot: uploaded,
        pagePath: location.pathname,
        locale: language,
        clientEnv: detectClientEnv(),
      })
    },
    onSuccess: () => {
      showToast(t('feedback.sentToast'))
      if (user?.isAdmin) {
        void queryClient.invalidateQueries({ queryKey: ADMIN_FEEDBACK_UNREAD_QUERY_KEY })
        void queryClient.invalidateQueries({ queryKey: ['admin', 'feedback'] })
      }
      requestClose()
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : t('feedback.sendFailed'))
    },
  })

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    setErrorMsg(null)
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      setErrorMsg(t('feedback.photoTypeError'))
      return
    }
    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      setErrorMsg(t('feedback.photoSizeError'))
      return
    }

    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current)
    }
    const nextUrl = URL.createObjectURL(file)
    previewUrlRef.current = nextUrl
    setScreenshot({ file, previewUrl: nextUrl })
  }

  const handleRemoveScreenshot = () => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current)
      previewUrlRef.current = null
    }
    setScreenshot(null)
  }

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (submitMutation.isPending) return
    const trimmed = message.trim()
    if (!trimmed) {
      setErrorMsg(t('feedback.emptyError'))
      textareaRef.current?.focus()
      return
    }
    setErrorMsg(null)
    submitMutation.mutate({
      category,
      message: trimmed,
      file: screenshot?.file ?? null,
    })
  }

  return createPortal(
    <div
      ref={backdropRef}
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitMutation.isPending) {
          requestClose()
        }
      }}
      className={`fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4 ${
        closing ? 'motion-backdrop-exit' : 'motion-backdrop-enter'
      }`}
    >
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="feedback-sheet-title"
        onAnimationEnd={(e) => {
          if (closing && e.target === e.currentTarget) {
            setClosing(false)
            onClose()
          }
        }}
        className={`w-full max-w-md rounded-t-3xl border border-[var(--color-divider)] bg-[var(--color-surface)] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl sm:pb-5 ${
          closing ? 'motion-sheet-exit' : 'motion-sheet-enter'
        }`}
      >
        {/* Mobile grab handle */}
        <div
          data-sheet-drag-handle
          className="-mt-1 mb-3 flex cursor-grab justify-center py-1 sm:hidden"
        >
          <span className="h-1.5 w-11 rounded-full bg-[var(--color-border)]" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
              <MessageSquarePlus className="h-4.5 w-4.5" />
            </span>
            <div>
              <h2
                id="feedback-sheet-title"
                className="font-heading text-base font-extrabold leading-tight text-[var(--color-text)]"
              >
                {t('feedback.title')}
              </h2>
              <p className="text-xs text-[var(--color-text-muted)]">{t('feedback.subtitle')}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={requestClose}
            disabled={submitMutation.isPending}
            aria-label={t('feedback.closeAria')}
            className="motion-press flex h-8 w-8 items-center justify-center rounded-full bg-[var(--color-bg)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] disabled:opacity-50 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          {/* 3 Quick Category Chips */}
          <div className="grid grid-cols-3 gap-2">
            {CATEGORY_OPTIONS.map(({ value, labelKey, activeClass, Icon }) => {
              const selected = category === value
              return (
                <button
                  key={value}
                  type="button"
                  onClick={() => setCategory(value)}
                  aria-pressed={selected}
                  className={`motion-press flex items-center justify-center gap-1.5 rounded-2xl border px-3 py-2 text-xs font-bold cursor-pointer ${
                    selected
                      ? activeClass
                      : 'border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text-soft)] hover:text-[var(--color-text)]'
                  }`}
                >
                  <Icon
                    key={selected ? `${value}-on` : `${value}-off`}
                    className={`h-3.5 w-3.5 shrink-0 ${selected ? 'motion-pop' : ''}`}
                  />
                  {t(labelKey)}
                </button>
              )
            })}
          </div>

          {/* Concise Textarea */}
          <div>
            <textarea
              ref={textareaRef}
              rows={4}
              maxLength={MAX_MESSAGE_LENGTH}
              value={message}
              onChange={(e) => {
                setMessage(e.target.value)
                if (errorMsg) setErrorMsg(null)
              }}
              placeholder={t('feedback.placeholder')}
              className="w-full resize-none rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg)] p-3.5 text-sm text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-primary)] focus:outline-none"
            />
            {message.length >= 800 && (
              <p className="mt-1 text-right text-[11px] font-semibold text-[var(--color-text-muted)]">
                {message.length}/{MAX_MESSAGE_LENGTH}
              </p>
            )}
          </div>

          {/* Optional Screenshot Preview */}
          {screenshot && (
            <div className="relative inline-block">
              <img
                src={screenshot.previewUrl}
                alt=""
                className="h-20 w-20 rounded-2xl border border-[var(--color-border)] object-cover"
              />
              <button
                type="button"
                onClick={handleRemoveScreenshot}
                disabled={submitMutation.isPending}
                aria-label={t('feedback.removePhotoAria')}
                className="motion-press absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-black/75 text-white shadow-sm hover:bg-black cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {errorMsg && (
            <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300">
              {errorMsg}
            </p>
          )}

          {/* Action Bar: Optional Photo + Send */}
          <div className="flex items-center justify-between gap-3 pt-1">
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={submitMutation.isPending}
                className="petdesk-pill motion-press inline-flex items-center gap-1.5 border border-[var(--color-border)] bg-[var(--color-bg)] px-3.5 py-2 text-xs font-bold text-[var(--color-text-soft)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)] disabled:opacity-50 cursor-pointer"
              >
                <ImagePlus className="h-4 w-4" />
                {t('feedback.addPhoto')}
              </button>
            </div>

            <button
              type="submit"
              disabled={submitMutation.isPending || !message.trim()}
              className="petdesk-pill motion-press inline-flex items-center gap-1.5 bg-[var(--color-primary)] px-5 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-[var(--color-primary-hover)] disabled:opacity-50 cursor-pointer"
            >
              {submitMutation.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {t('feedback.sending')}
                </>
              ) : (
                <>
                  <Send className="h-3.5 w-3.5" />
                  {t('feedback.send')}
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  )
}

export function FeedbackSheet() {
  const { isOpen, sessionKey, closeFeedback } = useFeedback()
  if (!isOpen) return null
  return <FeedbackSheetContent key={sessionKey} onClose={closeFeedback} />
}
