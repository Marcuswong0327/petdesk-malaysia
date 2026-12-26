import { useEffect, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import {
  Check,
  Copy,
  ExternalLink,
  Eye,
  FileText,
  Link2,
  Loader2,
  Lock,
  Share2,
  Sparkles,
  Stethoscope,
  Trash2,
  X,
} from 'lucide-react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, type PetItem, type VetSummaryRangeDays } from '../../lib/api'
import { useLanguage } from '../../contexts/LanguageContext'
import { useToast } from '../../contexts/ToastContext'
import { blurActiveFormControl, useBodyScrollLock } from '../../hooks/useBodyScrollLock'
import { useSheetSwipeToDismiss } from '../../hooks/useSheetSwipeToDismiss'
import { getLocalizedSpeciesLabel } from '../../i18n'
import { hasCustomPetAvatar } from '../../lib/mochiAvatar'
import { PetAvatar } from './PetAvatar'

export interface VetSummarySheetProps {
  open: boolean
  pet: PetItem | null
  onClose: () => void
}

const RANGE_OPTIONS: readonly VetSummaryRangeDays[] = [14, 30, 90, 365]

function buildPublicVetUrl(token: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  return `${origin}/vet-summary/${encodeURIComponent(token)}`
}

function formatExpiry(iso: string, language: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const locale = language === 'zh' ? 'zh-CN' : language === 'ms' ? 'ms-MY' : 'en-MY'
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(date)
}

interface InnerProps {
  pet: PetItem
  onClose: () => void
}

function VetSummarySheetInner({ pet, onClose }: InnerProps) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { language, t } = useLanguage()
  const { showToast } = useToast()

  const [closing, setClosing] = useState(false)
  const [rangeDays, setRangeDays] = useState<VetSummaryRangeDays>(14)
  const [includePhotos, setIncludePhotos] = useState(true)
  const [label, setLabel] = useState('')
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [plusRangeNote, setPlusRangeNote] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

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

  const summaryQuery = useQuery({
    queryKey: ['vet-summary-meta', pet.id],
    queryFn: () => api.getPetVetSummary(pet.id, { rangeDays: 14, includePhotos: false }),
    staleTime: 15_000,
  })

  const createLinkMutation = useMutation({
    mutationFn: () =>
      api.createVetShareLink(pet.id, {
        label: label.trim() || null,
        rangeDays,
        includePhotos,
      }),
    onSuccess: () => {
      setLabel('')
      setErrorMsg(null)
      void queryClient.invalidateQueries({ queryKey: ['vet-summary-meta', pet.id] })
      void queryClient.invalidateQueries({ queryKey: ['vet-summary', pet.id] })
      showToast({ message: t('vet.linkCreated'), tone: 'success' })
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : t('vet.linkCreateFailed'))
    },
  })

  const revokeLinkMutation = useMutation({
    mutationFn: (linkId: string) => api.revokeVetShareLink(pet.id, linkId),
    onSuccess: () => {
      setErrorMsg(null)
      void queryClient.invalidateQueries({ queryKey: ['vet-summary-meta', pet.id] })
      void queryClient.invalidateQueries({ queryKey: ['vet-summary', pet.id] })
      showToast({ message: t('vet.linkRevoked'), tone: 'success' })
    },
    onError: (err) => {
      showToast(err instanceof Error ? err.message : t('vet.linkRevokeFailed'))
    },
  })

  const handleCopy = async (linkId: string, token: string) => {
    const url = buildPublicVetUrl(token)
    try {
      await navigator.clipboard.writeText(url)
      setCopiedId(linkId)
      showToast({ message: t('vet.linkCopied'), tone: 'success' })
      window.setTimeout(() => {
        setCopiedId((curr) => (curr === linkId ? null : curr))
      }, 2000)
    } catch {
      showToast({ message: url, tone: 'info' })
    }
  }

  const handleShare = async (token: string) => {
    const url = buildPublicVetUrl(token)
    const text = t('vet.shareMessage', { name: pet.name, link: url })
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: t('vet.shareTitle', { name: pet.name }),
          text,
          url,
        })
        return
      } catch {
        // Fall through to WhatsApp
      }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer')
  }

  const handleCreateLink = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setErrorMsg(null)
    createLinkMutation.mutate()
  }

  const data = summaryQuery.data
  const quota = data?.quota
  const effectiveMaxDays = quota?.effectiveMaxRangeDays ?? 14
  const isFreeAtLinkLimit = Boolean(
    quota && !quota.canCreateMoreLinks && quota.plan.toUpperCase() !== 'PRO',
  )
  const hasCustom = hasCustomPetAvatar(pet.avatarUrl)

  const handleSelectRange = (days: VetSummaryRangeDays) => {
    if (days > effectiveMaxDays) {
      setPlusRangeNote(true)
      return
    }
    setPlusRangeNote(false)
    setRangeDays(days)
  }

  const handleOpenPrintableReport = () => {
    blurActiveFormControl()
    onClose()
    navigate(`/pets/${encodeURIComponent(pet.id)}/vet-summary?days=${rangeDays}`)
  }

  return createPortal(
    <div
      ref={backdropRef}
      role="dialog"
      aria-modal="true"
      aria-label={t('vet.sheetTitle', { name: pet.name })}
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
        {/* Drag handle + Header */}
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
                  {t('vet.sheetTitle', { name: pet.name })}
                </h2>
                <p className="text-xs text-[var(--color-text-muted)]">
                  {getLocalizedSpeciesLabel(language, pet.species)} · {t('vet.sheetSubtitle')}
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
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* Range Selection */}
          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-extrabold uppercase tracking-wide text-[var(--color-text-muted)]">
                {t('vet.timeRangeHeading')}
              </p>
              <span className="rounded-full bg-[var(--color-cream-soft)] px-2.5 py-0.5 text-[10px] font-bold text-[var(--color-text-soft)]">
                {t('vet.rangePlanBadge')}
              </span>
            </div>

            <div className="mt-2 flex flex-wrap gap-1.5">
              {RANGE_OPTIONS.map((days) => {
                const active = rangeDays === days
                const locked = days > effectiveMaxDays
                return (
                  <button
                    key={days}
                    type="button"
                    onClick={() => handleSelectRange(days)}
                    className={`motion-press petdesk-pill inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold cursor-pointer ${
                      active
                        ? 'bg-[var(--color-primary)] text-white shadow-2xs'
                        : locked
                          ? 'border border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-200'
                          : 'border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] hover:border-[var(--color-primary)]'
                    }`}
                  >
                    {locked && <Lock className="h-3 w-3" />}
                    <span>
                      {days === 365 ? t('vet.range1Year') : t('vet.rangeDays', { days })}
                    </span>
                  </button>
                )
              })}
            </div>

            {plusRangeNote && (
              <div className="mt-2.5 flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-3 dark:border-amber-500/30 dark:bg-amber-500/15">
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" />
                <div className="text-xs">
                  <p className="font-heading font-extrabold text-amber-900 dark:text-amber-200">
                    {t('vet.plusRangeTitle')}
                  </p>
                  <p className="mt-0.5 text-amber-800 dark:text-amber-200/90">
                    {t('vet.plusRangeBody', { days: quota?.freeMaxRangeDays ?? 14 })}
                  </p>
                </div>
              </div>
            )}

            <label className="mt-3 inline-flex items-center gap-2 text-xs font-semibold text-[var(--color-text-soft)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includePhotos}
                onChange={(e) => setIncludePhotos(e.target.checked)}
                className="h-4 w-4 rounded accent-[var(--color-primary)]"
              />
              {t('vet.includePhotos')}
            </label>
          </div>

          {/* Option 1: Instant PDF Export */}
          <div className="rounded-2xl border border-[var(--color-divider)] bg-[var(--color-cream-soft)] p-4">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--color-surface)] text-[var(--color-primary)] shadow-2xs">
                <FileText className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="font-heading text-sm font-extrabold text-[var(--color-text)]">
                  {t('vet.pdfCardTitle')}
                </h3>
                <p className="mt-0.5 text-xs leading-relaxed text-[var(--color-text-soft)]">
                  {t('vet.pdfCardBody')}
                </p>
                <button
                  type="button"
                  onClick={handleOpenPrintableReport}
                  className="motion-press petdesk-pill mt-3 inline-flex items-center gap-1.5 bg-[var(--color-primary)] px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-[var(--color-primary-hover)] cursor-pointer"
                >
                  <Stethoscope className="h-3.5 w-3.5" />
                  {t('vet.openAndExportPdf')}
                </button>
              </div>
            </div>
          </div>

          {/* Option 2: Shareable Public Link */}
          <div className="border-t border-[var(--color-divider)] pt-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wide text-[var(--color-text-muted)]">
                {t('vet.publicLinkHeading')}
              </h3>
              <span className="rounded-full bg-[var(--color-cream-soft)] px-2.5 py-0.5 text-[10px] font-bold text-[var(--color-text-soft)]">
                {t('vet.linkPlanBadge', {
                  free: quota?.freeActiveLinkLimit ?? 1,
                  plus: quota?.plusActiveLinkLimit ?? 5,
                })}
              </span>
            </div>
            <p className="mt-1 text-xs text-[var(--color-text-muted)]">
              {t('vet.publicLinkHelper')}
            </p>

            {summaryQuery.isLoading ? (
              <div className="flex justify-center py-6">
                <Loader2 className="h-5 w-5 animate-spin text-[var(--color-primary)]" />
              </div>
            ) : (
              <>
                {isFreeAtLinkLimit ? (
                  <div className="mt-3 flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 dark:border-amber-500/30 dark:bg-amber-500/15">
                    <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" />
                    <div className="text-xs">
                      <p className="font-heading font-extrabold text-amber-900 dark:text-amber-200">
                        {t('vet.plusLinksTitle')}
                      </p>
                      <p className="mt-0.5 leading-relaxed text-amber-800 dark:text-amber-200/90">
                        {t('vet.plusLinksBody', {
                          free: quota?.freeActiveLinkLimit ?? 1,
                          plus: quota?.plusActiveLinkLimit ?? 5,
                        })}
                      </p>
                    </div>
                  </div>
                ) : quota?.canCreateMoreLinks !== false ? (
                  <form onSubmit={handleCreateLink} className="mt-3 flex gap-2">
                    <input
                      type="text"
                      maxLength={60}
                      value={label}
                      onChange={(e) => setLabel(e.target.value)}
                      placeholder={t('vet.linkLabelPlaceholder')}
                      className="petdesk-pill min-w-0 flex-1 border border-[var(--color-border)] bg-[var(--color-bg)] px-3.5 py-2 text-xs text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-primary)] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={createLinkMutation.isPending}
                      className="motion-press petdesk-pill inline-flex shrink-0 items-center gap-1.5 bg-[var(--color-secondary)] px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-[var(--color-secondary-hover)] disabled:opacity-60 cursor-pointer"
                    >
                      {createLinkMutation.isPending ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Link2 className="h-3.5 w-3.5" />
                      )}
                      {t('vet.createPublicLink')}
                    </button>
                  </form>
                ) : null}

                {errorMsg && (
                  <p className="mt-2 text-xs font-semibold text-red-600 dark:text-red-300">
                    {errorMsg}
                  </p>
                )}

                {data && data.activeLinks.length > 0 && (
                  <div className="mt-3 space-y-2">
                    <p className="text-[11px] font-bold text-[var(--color-text-muted)]">
                      {t('vet.activeLinksHeading', { count: data.activeLinks.length })}
                    </p>
                    {data.activeLinks.map((link) => {
                      const isCopied = copiedId === link.id
                      return (
                        <div
                          key={link.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--color-divider)] bg-[var(--color-cream-soft)] px-3.5 py-2.5"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-extrabold text-[var(--color-text)]">
                              {link.label ||
                                (link.rangeDays === 365
                                  ? t('vet.range1Year')
                                  : t('vet.rangeDays', { days: link.rangeDays }))}
                            </p>
                            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[10px] text-[var(--color-text-muted)]">
                              <span>
                                {link.rangeDays === 365
                                  ? t('vet.range1Year')
                                  : t('vet.rangeDays', { days: link.rangeDays })}
                              </span>
                              <span>·</span>
                              <span>
                                {t('vet.linkExpiresOn', {
                                  date: formatExpiry(link.expiresAt, language),
                                })}
                              </span>
                              <span>·</span>
                              <span className="inline-flex items-center gap-0.5">
                                <Eye className="h-2.5 w-2.5" />
                                {t('vet.viewedCount', { count: link.viewCount })}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleCopy(link.id, link.token)}
                              className="motion-press petdesk-pill inline-flex items-center gap-1 border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1 text-[11px] font-bold text-[var(--color-text)] hover:border-[var(--color-primary)] cursor-pointer"
                            >
                              {isCopied ? (
                                <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                              {isCopied ? t('family.copied') : t('family.copyLink')}
                            </button>

                            <button
                              type="button"
                              onClick={() => void handleShare(link.token)}
                              className="motion-press petdesk-pill inline-flex items-center gap-1 bg-[var(--color-secondary)] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[var(--color-secondary-hover)] cursor-pointer"
                            >
                              <Share2 className="h-3 w-3" />
                              {t('family.share')}
                            </button>

                            <a
                              href={buildPublicVetUrl(link.token)}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={t('vet.openPublicLinkAria')}
                              className="motion-press flex h-7 w-7 items-center justify-center rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-soft)] hover:text-[var(--color-primary)]"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>

                            <button
                              type="button"
                              disabled={revokeLinkMutation.isPending}
                              onClick={() => revokeLinkMutation.mutate(link.id)}
                              aria-label={t('vet.revokeLinkAria')}
                              className="motion-press flex h-7 w-7 items-center justify-center rounded-full border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 disabled:opacity-50 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}

export function VetSummarySheet({ open, pet, onClose }: VetSummarySheetProps) {
  if (!open || !pet) return null
  return <VetSummarySheetInner key={pet.id} pet={pet} onClose={onClose} />
}
