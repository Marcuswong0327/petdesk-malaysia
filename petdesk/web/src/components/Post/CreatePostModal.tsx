import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { useQuery } from '@tanstack/react-query'
import { Camera, Check, ImagePlus, PawPrint, Sparkles, X } from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import { useLanguage } from '../../contexts/LanguageContext'
import { useUploadQueue } from '../../contexts/UploadQueueContext'
import { blurActiveFormControl, useBodyScrollLock } from '../../hooks/useBodyScrollLock'
import { useSheetSwipeToDismiss } from '../../hooks/useSheetSwipeToDismiss'
import { api } from '../../lib/api'
import {
  assembleFirstPostCaption,
  buildPetIntroLine,
  countFilledFirstPostLines,
  getDefaultComposerMode,
  isEligibleForFirstPostGuide,
  type ComposerMode,
} from '../../lib/firstPostComposer'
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

const MOMENT_CHIP_KEYS: readonly TranslationKey[] = [
  'post.firstPostMomentChip1',
  'post.firstPostMomentChip2',
  'post.firstPostMomentChip3',
  'post.firstPostMomentChip4',
] as const

const QUESTION_CHIP_KEYS: readonly TranslationKey[] = [
  'post.firstPostQuestionChip1',
  'post.firstPostQuestionChip2',
  'post.firstPostQuestionChip3',
  'post.firstPostQuestionChip4',
] as const

export function CreatePostModal({ open, onClose }: CreatePostModalProps) {
  const { user } = useAuth()
  const { t } = useLanguage()
  const { enqueuePostUpload } = useUploadQueue()

  const isFirstPost = isEligibleForFirstPostGuide(user?.postsCount)

  const [composerMode, setComposerMode] = useState<ComposerMode>(() => getDefaultComposerMode())
  const [content, setContent] = useState('')
  const [selectedPetId, setSelectedPetId] = useState<string | null>(null)
  const [introDraft, setIntroDraft] = useState<string | null>(null)
  const [moment, setMoment] = useState('')
  const [question, setQuestion] = useState('')
  const [photos, setPhotos] = useState<PendingPhoto[]>([])
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [closing, setClosing] = useState(false)

  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const introRef = useRef<HTMLTextAreaElement>(null)
  const momentRef = useRef<HTMLTextAreaElement>(null)

  const petsQuery = useQuery({
    queryKey: ['pets'],
    queryFn: () => api.getPets(),
    enabled: open && isFirstPost,
    staleTime: 60_000,
  })

  const pets = petsQuery.data?.items ?? []
  const activePet = pets.find((pet) => pet.id === selectedPetId) ?? pets[0] ?? null

  const defaultPetIntro = buildPetIntroLine(activePet, {
    withBreed: (name, breed) => t('post.firstPostIntroWithBreed', { name, breed }),
    nameOnly: (name) => t('post.firstPostIntroNameOnly', { name }),
  })

  // Derive Line 1 during render without useEffect state mirroring (AGENTS.md Section 4)
  const introValue = introDraft ?? defaultPetIntro
  const effectiveMode: ComposerMode = isFirstPost ? composerMode : 'free'

  const assembledCaption = assembleFirstPostCaption({
    intro: introValue,
    moment,
    question,
  })
  const filledLinesCount = countFilledFirstPostLines({
    intro: introValue,
    moment,
    question,
  })

  const requestClose = useCallback(() => {
    blurActiveFormControl()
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

  const hasAutoFilledIntro = Boolean(defaultPetIntro)

  useEffect(() => {
    if (!open) return
    const frameId = window.requestAnimationFrame(() => {
      if (effectiveMode === 'guided') {
        if (hasAutoFilledIntro) {
          momentRef.current?.focus()
        } else {
          introRef.current?.focus()
        }
      } else {
        textareaRef.current?.focus()
      }
    })
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') requestClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.cancelAnimationFrame(frameId)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open, effectiveMode, hasAutoFilledIntro, requestClose])

  if (!open) return null

  const handleSwitchMode = (nextMode: ComposerMode) => {
    if (nextMode === composerMode) return
    setErrorMsg(null)
    if (nextMode === 'free' && assembledCaption) {
      setContent(assembledCaption)
    }
    setComposerMode(nextMode)
  }

  const handleSelectPet = (petId: string) => {
    setSelectedPetId(petId)
    setIntroDraft(null)
    setErrorMsg(null)
  }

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
    const finalContent = effectiveMode === 'guided' ? assembledCaption : content.trim()
    if (!finalContent && photos.length === 0) {
      setErrorMsg(t('post.emptyPostError'))
      return
    }
    if (!user) return

    enqueuePostUpload({
      content: finalContent,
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
    setSelectedPetId(null)
    setIntroDraft(null)
    setMoment('')
    setQuestion('')
    setComposerMode(getDefaultComposerMode())
    setPhotos([])
    setErrorMsg(null)
    requestClose()
  }

  const line1Filled = Boolean(introValue.trim())
  const line2Filled = Boolean(moment.trim())
  const line3Filled = Boolean(question.trim())

  return createPortal(
    <div
      ref={backdropRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-post-modal-title"
      className={`fixed inset-0 z-50 flex items-end justify-center overscroll-contain bg-black/50 px-0 pt-[max(1rem,env(safe-area-inset-top))] pb-0 backdrop-blur-[2px] sm:items-center sm:px-4 sm:pb-[max(1rem,env(safe-area-inset-bottom))] ${
        closing ? 'motion-backdrop-exit' : 'motion-backdrop-enter'
      }`}
      onClick={requestClose}
    >
      <div
        ref={sheetRef}
        className={`flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden overscroll-contain rounded-t-3xl border border-[var(--color-divider)] bg-[var(--color-surface)] shadow-2xl sm:max-h-[90dvh] sm:rounded-3xl ${
          closing ? 'motion-sheet-exit' : 'motion-sheet-enter'
        }`}
        onAnimationEnd={(e) => {
          if (closing && e.target === e.currentTarget) {
            setClosing(false)
            onClose()
          }
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sticky Drag Handle + Modal Header */}
        <div
          data-sheet-drag-handle
          className="relative shrink-0 touch-none select-none overflow-hidden border-b border-[var(--color-divider)] bg-gradient-to-r from-[#FFF9EE] via-[var(--color-surface)] to-[#FFF4E8] px-5 pt-3.5 pb-3 dark:from-[#292017] dark:via-[var(--color-surface)] dark:to-[#241B19]"
        >
          <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-[var(--color-border)] sm:hidden" />
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="mb-1 flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/80 bg-amber-100/80 px-2 py-0.5 text-[11px] font-extrabold text-amber-900 dark:border-amber-500/35 dark:bg-amber-500/20 dark:text-amber-300">
                  <Sparkles className="h-2.5 w-2.5" />
                  {t('newYear2027.title')}
                </span>
                {isFirstPost && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-orange-200 bg-orange-50 px-2 py-0.5 text-[11px] font-bold text-orange-700 dark:border-orange-500/30 dark:bg-orange-500/15 dark:text-orange-300">
                    {t('post.firstPostBadge')}
                  </span>
                )}
              </div>
              <h2
                id="create-post-modal-title"
                className="font-heading text-lg font-bold text-[var(--color-text)]"
              >
                {isFirstPost && effectiveMode === 'guided'
                  ? t('post.firstPostTitle')
                  : t('post.shareWithCommunity')}
              </h2>
            </div>
            <button
              type="button"
              onClick={requestClose}
              aria-label={t('post.closeComposerAria')}
              className="motion-press rounded-full p-1.5 text-[var(--color-text-muted)] hover:bg-[var(--color-bg)] hover:text-[var(--color-text)] cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {isFirstPost && (
            <div
              role="tablist"
              aria-label={t('post.firstPostBadge')}
              className="mt-3 grid grid-cols-2 gap-1 rounded-2xl border border-[var(--color-divider)] bg-[var(--color-cream-soft)] p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={effectiveMode === 'free'}
                onClick={() => handleSwitchMode('free')}
                className={`motion-press rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer ${
                  effectiveMode === 'free'
                    ? 'bg-[var(--color-primary)] text-[#ffffff] shadow-xs'
                    : 'text-[var(--color-text-soft)] hover:text-[var(--color-text)]'
                }`}
              >
                {t('post.firstPostModeFree')}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={effectiveMode === 'guided'}
                onClick={() => handleSwitchMode('guided')}
                className={`motion-press rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer ${
                  effectiveMode === 'guided'
                    ? 'bg-[var(--color-primary)] text-[#ffffff] shadow-xs'
                    : 'text-[var(--color-text-soft)] hover:text-[var(--color-text)]'
                }`}
              >
                {t('post.firstPostModeGuided')}
              </button>
            </div>
          )}
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          {/* Scrollable Composer Body */}
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
            <div
              key={effectiveMode}
              className={
                isFirstPost
                  ? effectiveMode === 'free'
                    ? 'motion-step-back space-y-4'
                    : 'motion-step-forward space-y-3.5'
                  : 'space-y-4'
              }
            >
              {effectiveMode === 'guided' ? (
                <>
                  {/* Friendly 3-line subtitle + progress header */}
                  <div className="rounded-2xl border border-orange-200/80 bg-gradient-to-br from-[#FFF9F2] via-[#FFFFFF] to-[#F2FBF9] px-3.5 py-2.5 dark:border-[var(--color-border)] dark:from-[#261E19] dark:via-[#201B18] dark:to-[#1A2524]">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs leading-relaxed text-[var(--color-text-soft)]">
                        {t('post.firstPostSubtitle')}
                      </p>
                      <span
                        key={filledLinesCount === 3 ? 'ready' : `progress-${filledLinesCount}`}
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                          filledLinesCount === 3
                            ? 'motion-pop bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                            : 'bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-300'
                        }`}
                      >
                        {filledLinesCount === 3
                          ? t('post.firstPostReadyBadge')
                          : t('post.firstPostProgress', { done: filledLinesCount })}
                      </span>
                    </div>
                  </div>

                  {/* Line 1: Meet your pet */}
                  <div
                    className={`rounded-2xl border p-3 transition-colors ${
                      line1Filled
                        ? 'border-emerald-300/80 bg-[var(--color-surface-elevated)] dark:border-emerald-500/35'
                        : 'border-[var(--color-divider)] bg-[var(--color-surface-elevated)]'
                    }`}
                  >
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <label
                        htmlFor="first-post-intro"
                        className="flex items-center gap-2 text-xs font-extrabold text-[var(--color-text)]"
                      >
                        <span
                          key={line1Filled ? 'l1-done' : 'l1-todo'}
                          className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-extrabold ${
                            line1Filled
                              ? 'motion-pop bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                              : 'bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-300'
                          }`}
                        >
                          {line1Filled ? <Check className="h-3 w-3 stroke-[3]" /> : '👋'}
                        </span>
                        {t('post.firstPostLine1Label')}
                      </label>
                    </div>

                    {pets.length > 0 && (
                      <div className="mb-2 flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-semibold text-[var(--color-text-muted)]">
                          {t('post.firstPostPetPickerLabel')}
                        </span>
                        {pets.map((pet) => {
                          const isSelected = activePet?.id === pet.id
                          return (
                            <button
                              key={pet.id}
                              type="button"
                              onClick={() => handleSelectPet(pet.id)}
                              className={`motion-press petdesk-pill inline-flex items-center gap-1 border px-2.5 py-0.5 text-[11px] font-bold cursor-pointer ${
                                isSelected
                                  ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)] text-[var(--color-primary)]'
                                  : 'border-[var(--color-divider)] bg-[var(--color-surface)] text-[var(--color-text-soft)] hover:border-[var(--color-primary)]'
                              }`}
                            >
                              <PawPrint className="h-3 w-3" />
                              {pet.name}
                            </button>
                          )
                        })}
                      </div>
                    )}

                    <textarea
                      ref={introRef}
                      id="first-post-intro"
                      value={introValue}
                      onChange={(e) => setIntroDraft(e.target.value)}
                      rows={2}
                      maxLength={300}
                      placeholder={t('post.firstPostLine1Placeholder')}
                      className="w-full resize-none rounded-xl border border-[var(--color-divider)] bg-[var(--color-bg)] px-3 py-2 text-sm text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-primary)] focus:bg-[var(--color-surface)] focus:outline-none"
                    />
                  </div>

                  {/* Line 2: Funny or naughty moment */}
                  <div
                    className={`rounded-2xl border p-3 transition-colors ${
                      line2Filled
                        ? 'border-emerald-300/80 bg-[var(--color-surface-elevated)] dark:border-emerald-500/35'
                        : 'border-[var(--color-divider)] bg-[var(--color-surface-elevated)]'
                    }`}
                  >
                    <label
                      htmlFor="first-post-moment"
                      className="mb-2 flex items-center gap-2 text-xs font-extrabold text-[var(--color-text)]"
                    >
                      <span
                        key={line2Filled ? 'l2-done' : 'l2-todo'}
                        className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-extrabold ${
                          line2Filled
                            ? 'motion-pop bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                            : 'bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-300'
                        }`}
                      >
                        {line2Filled ? <Check className="h-3 w-3 stroke-[3]" /> : '😈'}
                      </span>
                      {t('post.firstPostLine2Label')}
                    </label>

                    <textarea
                      ref={momentRef}
                      id="first-post-moment"
                      value={moment}
                      onChange={(e) => setMoment(e.target.value)}
                      rows={2}
                      maxLength={500}
                      placeholder={t('post.firstPostLine2Placeholder')}
                      className="w-full resize-none rounded-xl border border-[var(--color-divider)] bg-[var(--color-bg)] px-3 py-2 text-sm text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-primary)] focus:bg-[var(--color-surface)] focus:outline-none"
                    />

                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {MOMENT_CHIP_KEYS.map((chipKey) => {
                        const chipText = t(chipKey)
                        const selected = moment.trim() === chipText
                        return (
                          <button
                            key={chipKey}
                            type="button"
                            onClick={() => {
                              setMoment(chipText)
                              setErrorMsg(null)
                            }}
                            className={`motion-press petdesk-pill border px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                              selected
                                ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)] text-[var(--color-primary)]'
                                : 'border-[var(--color-divider)] bg-[var(--color-surface)] text-[var(--color-text-soft)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]'
                            }`}
                          >
                            {chipText}
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  {/* Line 3: Ask the community */}
                  <div
                    className={`rounded-2xl border p-3 transition-colors ${
                      line3Filled
                        ? 'border-emerald-300/80 bg-[var(--color-surface-elevated)] dark:border-emerald-500/35'
                        : 'border-[var(--color-divider)] bg-[var(--color-surface-elevated)]'
                    }`}
                  >
                    <label
                      htmlFor="first-post-question"
                      className="mb-2 flex items-center gap-2 text-xs font-extrabold text-[var(--color-text)]"
                    >
                      <span
                        key={line3Filled ? 'l3-done' : 'l3-todo'}
                        className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-extrabold ${
                          line3Filled
                            ? 'motion-pop bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                            : 'bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-300'
                        }`}
                      >
                        {line3Filled ? <Check className="h-3 w-3 stroke-[3]" /> : '💬'}
                      </span>
                      {t('post.firstPostLine3Label')}
                    </label>

                    <textarea
                      id="first-post-question"
                      value={question}
                      onChange={(e) => setQuestion(e.target.value)}
                      rows={2}
                      maxLength={500}
                      placeholder={t('post.firstPostLine3Placeholder')}
                      className="w-full resize-none rounded-xl border border-[var(--color-divider)] bg-[var(--color-bg)] px-3 py-2 text-sm text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-primary)] focus:bg-[var(--color-surface)] focus:outline-none"
                    />

                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {QUESTION_CHIP_KEYS.map((chipKey) => {
                        const chipText = t(chipKey)
                        const selected = question.trim() === chipText
                        return (
                          <button
                            key={chipKey}
                            type="button"
                            onClick={() => {
                              setQuestion(chipText)
                              setErrorMsg(null)
                            }}
                            className={`motion-press petdesk-pill border px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                              selected
                                ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)] text-[var(--color-primary)]'
                                : 'border-[var(--color-divider)] bg-[var(--color-surface)] text-[var(--color-text-soft)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]'
                            }`}
                          >
                            {chipText}
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  {/* Live Assembled Caption Preview */}
                  {assembledCaption && (
                    <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-cream-soft)] p-3">
                      <p className="mb-1 text-[11px] font-bold text-[var(--color-text-muted)]">
                        {t('post.firstPostPreviewLabel')}
                      </p>
                      <p className="whitespace-pre-line text-xs leading-relaxed text-[var(--color-text)]">
                        {assembledCaption}
                      </p>
                    </div>
                  )}

                  {/* Gentle reminder to attach a photo for the starter quest */}
                  {photos.length === 0 && (
                    <div className="flex items-center gap-2 rounded-xl border border-amber-200/80 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-200">
                      <Camera className="h-3.5 w-3.5 shrink-0 text-[var(--color-primary)]" />
                      <span>{t('post.firstPostPhotoTip')}</span>
                    </div>
                  )}
                </>
              ) : (
                <>
                  <textarea
                    ref={textareaRef}
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    rows={4}
                    maxLength={2000}
                    placeholder={t('post.composerPlaceholder')}
                    className="w-full resize-none rounded-xl border border-[var(--color-divider)] bg-[var(--color-bg)] p-3.5 text-sm text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-primary)] focus:bg-[var(--color-surface)] focus:outline-none"
                  />

                  {/* Quick-tap caption ideas */}
                  <div className="space-y-2 rounded-2xl border border-amber-200/80 bg-gradient-to-br from-[#FFF9EE] to-[#FFFDF8] p-3 dark:border-amber-500/25 dark:from-[#282017] dark:to-[#221C18]">
                    <p className="flex items-center gap-1.5 text-[11px] font-bold text-amber-900 dark:text-amber-300">
                      <Sparkles className="h-3.5 w-3.5 text-[var(--color-primary)]" />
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
                            className="motion-press petdesk-pill border border-amber-300/70 bg-[var(--color-surface)] px-3 py-1 text-[11px] font-semibold text-[var(--color-text-soft)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)] dark:border-amber-500/30 dark:bg-[#2F2620] dark:text-[var(--color-text)] cursor-pointer"
                          >
                            {promptText}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                </>
              )}

              {photos.length > 0 && (
                <div className="grid grid-cols-3 gap-2">
                  {photos.map((p) => (
                    <div key={p.id} className="relative aspect-square overflow-hidden rounded-xl">
                      <img
                        src={p.previewUrl}
                        alt="Upload preview"
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => removePhoto(p.id)}
                        aria-label={t('post.removePhotoAria')}
                        className="motion-press absolute right-1.5 top-1.5 rounded-full bg-black/65 p-1 text-white hover:bg-black cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {errorMsg && (
                <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-600 dark:bg-red-500/15 dark:text-red-300">
                  {errorMsg}
                </p>
              )}
            </div>
          </div>

          {/* Sticky Bottom Action Bar */}
          <div className="shrink-0 border-t border-[var(--color-divider)] bg-[var(--color-surface)] px-5 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
            <div className="flex items-center justify-between gap-2">
              <label className="motion-press petdesk-pill inline-flex items-center gap-2 border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--color-text)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)] cursor-pointer">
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
                className="motion-press petdesk-pill inline-flex items-center gap-2 bg-[var(--color-primary)] px-6 py-2.5 text-sm font-semibold text-[#ffffff] hover:bg-[var(--color-primary-hover)] disabled:opacity-60 cursor-pointer"
              >
                {t('post.submitPost')}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  )
}
