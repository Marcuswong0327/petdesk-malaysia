import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  CheckCircle2,
  Download,
  Loader2,
  Lock,
  MessageCircle,
  QrCode,
  ShieldCheck,
  X,
} from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import type { BillingInterval } from '../../lib/api'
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
  const [closing, setClosing] = useState(false)
  const [savingQr, setSavingQr] = useState(false)
  const [savedQr, setSavedQr] = useState(false)
  const [showLongPressHint, setShowLongPressHint] = useState(false)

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

  const requestClose = () => setClosing(true)

  const qrBlobQuery = useQuery({
    queryKey: ['duitnow-qr-blob'],
    queryFn: () => preloadQrImageBlob('/duitnow-plus-qr.png'),
    staleTime: Infinity,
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
        if (e.target === e.currentTarget) requestClose()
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
                {t('plus.qrSheetTitle')}
              </h2>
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
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-5">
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
                <span className="text-[var(--color-text-muted)]">{t('plus.qrAccountLabel')}</span>
                <span className="truncate font-semibold text-[var(--color-text-soft)]">
                  {accountRef}
                </span>
              </div>
            )}
          </div>

          {/* Official DuitNow QR Payment Card */}
          <div className="rounded-2xl border border-[var(--color-divider)] bg-[var(--color-surface)] p-4 text-center shadow-2xs">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#ED2E67]/10 px-3 py-1 text-[11px] font-extrabold text-[#D81B5A] dark:bg-[#ED2E67]/20 dark:text-[#FF7AA3]">
              <QrCode className="h-3.5 w-3.5" />
              <span>DuitNow QR</span>
            </div>

            {/* Pure white studio frame for reliable bank-app scanning in Light and Dark mode */}
            <div className="mx-auto mt-3 w-52 max-w-full overflow-hidden rounded-2xl bg-[#ffffff] p-2 shadow-xs ring-1 ring-black/8">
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

          {/* Clean 3-step instructions (Shopee DuitNow QR style) */}
          <ol className="space-y-1.5 rounded-2xl bg-[var(--color-cream-soft)] px-4 py-3 text-xs text-[var(--color-text-soft)]">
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

          {/* Primary Confirm & Send Receipt Action */}
          <div className="space-y-2">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="petdesk-pill motion-press flex w-full items-center justify-center gap-2 bg-gradient-to-r from-[#F5842B] to-[#E56817] px-5 py-3.5 text-sm font-extrabold text-[#ffffff] shadow-sm transition hover:brightness-105"
            >
              <MessageCircle className="h-4.5 w-4.5 shrink-0" />
              <span>{t('plus.qrSendReceiptCta')}</span>
            </a>

            <div className="flex items-center justify-center gap-3 text-[11px] text-[var(--color-text-muted)]">
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                {t('plus.qrVerifyNote')}
              </span>
              <span className="inline-flex items-center gap-1">
                <Lock className="h-3 w-3 text-[var(--color-text-muted)]" />
                MYR
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}
