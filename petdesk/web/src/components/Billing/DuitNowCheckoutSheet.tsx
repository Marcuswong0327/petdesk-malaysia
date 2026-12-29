import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { createPortal } from 'react-dom'
import {
  CheckCircle2,
  Download,
  ImagePlus,
  Loader2,
  Lock,
  MessageCircle,
  QrCode,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, uploadPhotoFile, type BillingInterval } from '../../lib/api'
import { useAuth } from '../../contexts/AuthContext'
import { useLanguage } from '../../contexts/LanguageContext'
import { useToast } from '../../contexts/ToastContext'
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock'
import { useSheetSwipeToDismiss } from '../../hooks/useSheetSwipeToDismiss'
import { buildPlusUpgradeWhatsAppUrl } from '../../lib/plusWhatsapp'
import { preloadQrImageBlob, saveQrImageToDevice } from '../../lib/saveQrImage'

interface DuitNowCheckoutSheetProps {
  open: boolean
  interval: BillingInterval
  isRenewal: boolean
  whatsappPhone?: string
  onClose: () => void
}

const ALLOWED_RECEIPT_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])
const MAX_RECEIPT_BYTES = 10 * 1024 * 1024

export function DuitNowCheckoutSheet(props: DuitNowCheckoutSheetProps) {
  if (!props.open) return null
  return <DuitNowCheckoutSheetInner {...props} />
}

function DuitNowCheckoutSheetInner({
  interval,
  isRenewal,
  whatsappPhone,
  onClose,
}: Omit<DuitNowCheckoutSheetProps, 'open'>) {
  const { user } = useAuth()
  const { language, t } = useLanguage()
  const { showToast } = useToast()
  const queryClient = useQueryClient()

  const [closing, setClosing] = useState(false)
  const [savingQr, setSavingQr] = useState(false)
  const [savedQr, setSavedQr] = useState(false)
  const [showLongPressHint, setShowLongPressHint] = useState(false)
  const [receiptFile, setReceiptFile] = useState<File | null>(null)
  const [receiptPreview, setReceiptPreview] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [submitted, setSubmitted] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  useBodyScrollLock(true)

  const { backdropRef, sheetRef } = useSheetSwipeToDismiss({
    open: true,
    onDismiss: onClose,
    disabled: closing,
  })

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setClosing(true)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  useEffect(() => {
    return () => {
      if (receiptPreview) {
        URL.revokeObjectURL(receiptPreview)
      }
    }
  }, [receiptPreview])

  const requestClose = () => setClosing(true)

  const qrBlobQuery = useQuery({
    queryKey: ['duitnow-qr-blob'],
    queryFn: () => preloadQrImageBlob('/duitnow-plus-qr.png'),
    staleTime: Infinity,
  })

  const submitMutation = useMutation({
    mutationFn: async (file: File) => {
      const uploaded = await uploadPhotoFile(file, 'billing', { maxEdge: 1600, quality: 0.88 })
      return api.submitPlusPaymentRequest({
        interval,
        receipt: {
          objectKey: uploaded.objectKey,
          url: uploaded.url,
        },
      })
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['billing', 'me'] })
      void queryClient.invalidateQueries({ queryKey: ['admin', 'plus'] })
      setSubmitted(true)
      setErrorMsg(null)
      showToast({ message: t('plus.receiptSubmittedToast'), tone: 'success' })
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : t('plus.receiptSubmitFailed'))
    },
  })

  const handleSaveQr = async () => {
    if (savingQr) return
    setSavingQr(true)
    try {
      const result = await saveQrImageToDevice('/duitnow-plus-qr.png', 'petdesk-duitnow-qr.png', {
        preloadedBlob: qrBlobQuery.data ?? null,
      })
      if (result === 'downloaded' || result === 'shared') {
        setSavedQr(true)
        setShowLongPressHint(false)
        if (result === 'downloaded') {
          showToast({ message: t('plus.qrSavedToast'), tone: 'success' })
        }
      } else if (result === 'fallback-longpress') {
        setShowLongPressHint(true)
      }
    } catch {
      setShowLongPressHint(true)
    } finally {
      setSavingQr(false)
    }
  }

  const handleSelectReceipt = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    if (!ALLOWED_RECEIPT_TYPES.has(file.type)) {
      setErrorMsg(t('post.photosOnlyError'))
      return
    }
    if (file.size > MAX_RECEIPT_BYTES) {
      setErrorMsg(t('post.photoTooLargeError'))
      return
    }

    if (receiptPreview) {
      URL.revokeObjectURL(receiptPreview)
    }
    setReceiptFile(file)
    setReceiptPreview(URL.createObjectURL(file))
    setErrorMsg(null)
  }

  const handleClearReceipt = () => {
    if (receiptPreview) {
      URL.revokeObjectURL(receiptPreview)
    }
    setReceiptFile(null)
    setReceiptPreview(null)
    setErrorMsg(null)
  }

  const isYearly = interval === 'YEARLY'
  const amountLabel = isYearly ? 'RM 79.00' : 'RM 9.90'
  const planName = isYearly ? t('plus.yearlyName') : t('plus.monthlyName')
  const durationLabel = isYearly ? t('plus.yearlyPassNote') : t('plus.monthlyPassNote')
  const accountRef = user?.email || user?.displayName || ''

  const whatsappUrl = buildPlusUpgradeWhatsAppUrl({
    interval,
    isRenewal,
    language,
    displayName: user?.displayName,
    email: user?.email,
    userId: user?.id,
    referralCode: user?.referralCode,
    phone: whatsappPhone,
  })

  return createPortal(
    <div
      ref={backdropRef}
      role="dialog"
      aria-modal="true"
      aria-label={t('plus.qrSheetTitle')}
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitMutation.isPending) requestClose()
      }}
      className={`fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4 ${
        closing ? 'motion-backdrop-exit' : 'motion-backdrop-enter'
      }`}
    >
      <div
        ref={sheetRef}
        onAnimationEnd={(e) => {
          if (closing && e.target === e.currentTarget) onClose()
        }}
        onClick={(e) => e.stopPropagation()}
        className={`flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border border-[var(--color-divider)] bg-[var(--color-surface)] shadow-2xl sm:rounded-3xl ${
          closing ? 'motion-sheet-exit' : 'motion-sheet-enter'
        }`}
      >
        {/* Header */}
        <div
          data-sheet-drag-handle="true"
          className="shrink-0 touch-none select-none border-b border-[var(--color-divider)] px-5 pb-3.5 pt-2.5"
        >
          <div className="mx-auto mb-2.5 h-1.5 w-11 rounded-full bg-[var(--color-border)] sm:hidden" />
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[#ED2E67]/12 text-[#ED2E67] dark:bg-[#ED2E67]/20 dark:text-[#FF6B97]">
                <QrCode className="h-4.5 w-4.5" />
              </span>
              <h2 className="truncate font-heading text-base font-extrabold text-[var(--color-text)]">
                {submitted ? t('plus.receiptSubmittedTitle') : t('plus.qrSheetTitle')}
              </h2>
            </div>
            <button
              type="button"
              disabled={submitMutation.isPending}
              onClick={requestClose}
              aria-label={t('common.close')}
              className="motion-press flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--color-cream-soft)] text-[var(--color-text-soft)] hover:text-[var(--color-text)] disabled:opacity-50 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-5">
          {submitted ? (
            <div key="submitted" className="motion-step-forward space-y-4 py-2 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-300">
                <CheckCircle2 className="motion-pop h-8 w-8" />
              </div>

              <div>
                <h3 className="font-heading text-lg font-extrabold text-[var(--color-text)]">
                  {t('plus.receiptSubmittedTitle')}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[var(--color-text-soft)]">
                  {t('plus.receiptSubmittedBody')}
                </p>
              </div>

              <div className="rounded-2xl border border-[var(--color-divider)] bg-[var(--color-cream-soft)] px-4 py-3 text-left text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[var(--color-text)]">
                    PetDesk Plus ({planName})
                  </span>
                  <span className="font-heading font-extrabold text-[var(--color-text)]">
                    {amountLabel}
                  </span>
                </div>
                {accountRef && (
                  <p className="mt-1 truncate text-[11px] text-[var(--color-text-muted)]">
                    {accountRef}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={requestClose}
                className="petdesk-pill motion-press w-full bg-[var(--color-primary)] px-5 py-3 text-sm font-extrabold text-[#ffffff] shadow-xs hover:bg-[var(--color-primary-hover)] cursor-pointer"
              >
                {t('common.done')}
              </button>

              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
              >
                <MessageCircle className="h-3.5 w-3.5 text-[#25D366]" />
                {t('plus.needHelpWhatsapp')}
              </a>
            </div>
          ) : (
            <div key="pay" className="space-y-4">
              {/* Order Summary Bar */}
              <div className="rounded-2xl border border-[var(--color-divider)] bg-[var(--color-cream-soft)] px-4 py-3">
                <div className="flex items-baseline justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-heading text-sm font-extrabold text-[var(--color-text)]">
                      PetDesk Plus ({planName})
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
                      {durationLabel}
                    </p>
                  </div>
                  <p className="shrink-0 font-heading text-xl font-extrabold text-[var(--color-text)]">
                    {amountLabel}
                  </p>
                </div>
                {accountRef && (
                  <div className="mt-2 flex items-center justify-between gap-2 border-t border-[var(--color-divider)] pt-2 text-[11px]">
                    <span className="text-[var(--color-text-muted)]">
                      {t('plus.qrAccountLabel')}
                    </span>
                    <span className="truncate font-semibold text-[var(--color-text-soft)]">
                      {accountRef}
                    </span>
                  </div>
                )}
              </div>

              {/* Official DuitNow QR Card */}
              <div className="rounded-2xl border border-[var(--color-divider)] bg-[var(--color-surface)] p-4 text-center shadow-2xs">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-[#ED2E67]/10 px-3 py-1 text-[11px] font-extrabold text-[#D81B5A] dark:bg-[#ED2E67]/20 dark:text-[#FF7AA3]">
                  <QrCode className="h-3.5 w-3.5" />
                  <span>DuitNow QR</span>
                </div>

                {/* Pure white frame so bank apps scan reliably in Light and Dark mode */}
                <div className="mx-auto mt-3 w-48 max-w-full overflow-hidden rounded-2xl bg-[#ffffff] p-2 shadow-xs ring-1 ring-black/8">
                  <img
                    src="/duitnow-plus-qr.png"
                    alt="DuitNow QR"
                    className="h-auto w-full select-auto rounded-xl object-contain"
                    style={{ WebkitTouchCallout: 'default' }}
                  />
                </div>

                <div className="mt-3 flex justify-center">
                  <button
                    type="button"
                    disabled={savingQr}
                    onClick={() => void handleSaveQr()}
                    className="petdesk-pill motion-press inline-flex items-center gap-1.5 border border-[var(--color-border)] bg-[var(--color-cream-soft)] px-4 py-2 text-xs font-bold text-[var(--color-text)] hover:border-[var(--color-primary)] disabled:opacity-60 cursor-pointer"
                  >
                    {savingQr ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--color-primary)]" />
                    ) : savedQr ? (
                      <CheckCircle2 className="motion-pop h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Download className="h-3.5 w-3.5 text-[var(--color-primary)]" />
                    )}
                    {savedQr ? t('plus.qrSaved') : t('plus.qrSaveButton')}
                  </button>
                </div>

                {showLongPressHint && (
                  <p className="mt-2 text-xs font-semibold text-[var(--color-primary)]">
                    {t('plus.qrLongPressHint')}
                  </p>
                )}

                <p className="mt-2.5 text-[11px] text-[var(--color-text-muted)]">
                  {t('plus.qrSupportedBanks')}
                </p>
              </div>

              {/* Clean 3-step guide */}
              <ol className="space-y-1 rounded-2xl bg-[var(--color-cream-soft)] px-4 py-3 text-xs text-[var(--color-text-soft)]">
                <li className="flex gap-2">
                  <span className="font-extrabold text-[var(--color-text)]">1.</span>
                  <span>{t('plus.qrGuide1')}</span>
                </li>
                <li className="flex gap-2">
                  <span className="font-extrabold text-[var(--color-text)]">2.</span>
                  <span>{t('plus.qrGuide2', { amount: amountLabel })}</span>
                </li>
                <li className="flex gap-2">
                  <span className="font-extrabold text-[var(--color-text)]">3.</span>
                  <span>{t('plus.qrGuide3')}</span>
                </li>
              </ol>

              {/* In-App Receipt Upload */}
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleSelectReceipt}
                  className="hidden"
                />

                {receiptPreview ? (
                  <div className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-500/30 dark:bg-emerald-500/12">
                    <img
                      src={receiptPreview}
                      alt={t('plus.receiptAlt')}
                      className="h-14 w-14 shrink-0 rounded-xl border border-[var(--color-divider)] object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-[var(--color-text)]">
                        {receiptFile?.name || t('plus.receiptSelected')}
                      </p>
                      <button
                        type="button"
                        disabled={submitMutation.isPending}
                        onClick={() => fileInputRef.current?.click()}
                        className="mt-1 text-[11px] font-bold text-[var(--color-primary)] hover:underline cursor-pointer"
                      >
                        {t('plus.receiptChange')}
                      </button>
                    </div>
                    <button
                      type="button"
                      disabled={submitMutation.isPending}
                      onClick={handleClearReceipt}
                      aria-label={t('vault.removePhoto')}
                      className="motion-press flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--color-surface)] text-[var(--color-text-muted)] hover:text-red-500 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={submitMutation.isPending}
                    onClick={() => fileInputRef.current?.click()}
                    className="motion-press flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[var(--color-border)] bg-[var(--color-cream-soft)] px-4 py-3.5 text-xs font-bold text-[var(--color-text)] hover:border-[var(--color-primary)] cursor-pointer"
                  >
                    <ImagePlus className="h-4 w-4 text-[var(--color-primary)]" />
                    <span>{t('plus.uploadReceiptButton')}</span>
                  </button>
                )}

                {errorMsg && (
                  <p className="mt-2 text-xs font-semibold text-red-600 dark:text-red-300">
                    {errorMsg}
                  </p>
                )}
              </div>

              {/* Submit Payment Action */}
              <div className="space-y-2">
                <button
                  type="button"
                  disabled={!receiptFile || submitMutation.isPending}
                  onClick={() => {
                    if (receiptFile) submitMutation.mutate(receiptFile)
                  }}
                  className="petdesk-pill motion-press flex w-full items-center justify-center gap-2 bg-gradient-to-r from-[#F5842B] to-[#E56817] px-5 py-3.5 text-sm font-extrabold text-[#ffffff] shadow-sm transition hover:brightness-105 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {submitMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-4.5 w-4.5 shrink-0" />
                  )}
                  <span>
                    {submitMutation.isPending
                      ? t('plus.submittingReceipt')
                      : t('plus.submitPaymentCta')}
                  </span>
                </button>

                <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] text-[var(--color-text-muted)]">
                  <span className="inline-flex items-center gap-1">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    {t('plus.qrVerifyNote')}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Lock className="h-3 w-3 text-[var(--color-text-muted)]" />
                    MYR
                  </span>
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-[var(--color-text-soft)] hover:text-[var(--color-text)]"
                  >
                    <MessageCircle className="h-3 w-3 text-[#25D366]" />
                    WhatsApp
                  </a>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}
