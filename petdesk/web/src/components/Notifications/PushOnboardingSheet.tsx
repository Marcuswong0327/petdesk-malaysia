import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  BellRing,
  CheckCircle2,
  Download,
  EllipsisVertical,
  Gift,
  Heart,
  Loader2,
  PlusSquare,
  Share,
  Smartphone,
  X,
} from 'lucide-react'
import { useNotifications } from '../../contexts/NotificationContext'
import { useLanguage } from '../../contexts/LanguageContext'
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock'
import { useSheetSwipeToDismiss } from '../../hooks/useSheetSwipeToDismiss'
import { readStoredPushToken } from '../../lib/pushNotifications'

type GuideTab = 'iphone' | 'android'

export function PushOnboardingSheet() {
  const { t } = useLanguage()
  const {
    setupSheetOpen,
    closeSetupSheet,
    pushEnvironment,
    permissionState,
    canTriggerAndroidInstall,
    isInstalledPwa,
    isEnablingPush,
    lastPushFeedback,
    triggerAndroidInstall,
    enablePhoneAlerts,
  } = useNotifications()

  const [closing, setClosing] = useState(false)
  const [installMessage, setInstallMessage] = useState<string | null>(null)
  const [selectedGuide, setSelectedGuide] = useState<GuideTab>(() =>
    pushEnvironment === 'ios-safari-browser' || pushEnvironment === 'ios-pwa'
      ? 'iphone'
      : 'android',
  )

  const requestClose = useCallback(() => {
    setClosing(true)
  }, [])

  // External Escape key listener (AGENTS.md Section 4.6)
  useBodyScrollLock(setupSheetOpen)

  const { backdropRef, sheetRef } = useSheetSwipeToDismiss({
    open: setupSheetOpen,
    onDismiss: () => {
      setClosing(false)
      closeSetupSheet()
    },
    disabled: closing,
  })

  useEffect(() => {
    if (!setupSheetOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') requestClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [setupSheetOpen, requestClose])

  if (!setupSheetOpen) return null

  const isIosBrowser = pushEnvironment === 'ios-safari-browser'
  const isPushAlreadyGranted = permissionState === 'granted'
  const isNotificationsEnabled =
    lastPushFeedback?.ok === true ||
    (lastPushFeedback === null && isPushAlreadyGranted && Boolean(readStoredPushToken()))

  const handleAndroidInstall = async () => {
    setInstallMessage(null)
    const outcome = await triggerAndroidInstall()
    if (outcome === 'accepted') {
      setInstallMessage(t('pushSetup.androidInstallAccepted'))
    } else if (outcome === 'dismissed') {
      setInstallMessage(t('pushSetup.androidInstallDismissed'))
    }
  }

  return createPortal(
    <div
      ref={backdropRef}
      role="dialog"
      aria-modal="true"
      aria-label={t('pushSetup.dialogAria')}
      className={`fixed inset-0 z-50 flex items-end justify-center overscroll-contain bg-black/50 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur-[2px] sm:items-center sm:p-4 ${
        closing ? 'motion-backdrop-exit' : 'motion-backdrop-enter'
      }`}
      onClick={(e) => {
        if (e.target === e.currentTarget) requestClose()
      }}
    >
      <div
        ref={sheetRef}
        onAnimationEnd={(e) => {
          if (closing && e.target === e.currentTarget) {
            setClosing(false)
            closeSetupSheet()
          }
        }}
        className={`flex max-h-full w-full max-w-md flex-col overflow-hidden rounded-t-[28px] bg-white shadow-2xl sm:max-h-[90dvh] sm:rounded-[28px] ${
          closing ? 'motion-sheet-exit' : 'motion-sheet-enter'
        }`}
      >
        {/* Mobile grabber (drag down to dismiss) */}
        <div
          data-sheet-drag-handle
          className="flex shrink-0 touch-none select-none justify-center pb-1 pt-2.5 sm:hidden"
        >
          <span className="h-1 w-10 rounded-full bg-[var(--color-border)]" />
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-3 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:pt-4 sm:pb-6">
          {/* Header */}
          <div data-sheet-drag-handle className="flex select-none items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <img
                src="/icons/icon-192.png"
                alt="PetDesk icon"
                className="h-12 w-12 rounded-2xl shadow-sm ring-2 ring-[var(--color-cream)]"
              />
              <div>
                <h2 className="font-heading text-lg font-extrabold leading-tight text-[var(--color-text)]">
                  {t('pushSetup.title')}
                </h2>
                <p className="text-xs font-medium text-[var(--color-text-muted)]">
                  {t('pushSetup.subtitle')}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={requestClose}
              aria-label={t('common.close')}
              className="motion-press flex h-8 w-8 items-center justify-center rounded-full bg-[var(--color-bg)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Value propositions */}
          <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-[var(--color-cream-soft)] p-3 text-center">
            <div>
              <Heart className="mx-auto h-4 w-4 text-[var(--color-like)]" />
              <p className="mt-1 text-[11px] font-bold text-[var(--color-text)]">
                {t('pushSetup.valueRepliesLikes')}
              </p>
            </div>
            <div>
              <BellRing className="mx-auto h-4 w-4 text-[var(--color-primary)]" />
              <p className="mt-1 text-[11px] font-bold text-[var(--color-text)]">
                {t('pushSetup.valueCareReminders')}
              </p>
            </div>
            <div>
              <Gift className="mx-auto h-4 w-4 text-[var(--color-secondary-hover)]" />
              <p className="mt-1 text-[11px] font-bold text-[var(--color-text)]">
                {t('pushSetup.valueDealsGifts')}
              </p>
            </div>
          </div>

          {/* Step 1: Home Screen Install (hidden once running from Home Screen) */}
          {!isInstalledPwa && (
            <div className="mt-4 rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg)] p-4">
              <div className="flex items-center gap-2">
                <Smartphone className="h-4 w-4 text-[var(--color-primary)]" />
                <p className="text-xs font-extrabold uppercase tracking-wide text-[var(--color-text)]">
                  {t('pushSetup.step1Title')}
                </p>
              </div>

              {canTriggerAndroidInstall && (
                <button
                  type="button"
                  onClick={() => void handleAndroidInstall()}
                  className="petdesk-pill motion-press mt-3 flex w-full items-center justify-center gap-2 bg-[var(--color-secondary)] px-4 py-2.5 text-sm font-bold text-white shadow-xs hover:bg-[var(--color-secondary-hover)] cursor-pointer"
                >
                  <Download className="h-4 w-4" />
                  {t('pushSetup.androidInstallButton')}
                </button>
              )}

              {installMessage && (
                <p className="mt-2 text-xs font-semibold text-[var(--color-secondary-hover)]">
                  {installMessage}
                </p>
              )}

              {/* iPhone vs Android visual instructions */}
              <div className="mt-3 flex gap-1.5 rounded-full bg-white p-1 border border-[var(--color-divider)]">
                <button
                  type="button"
                  onClick={() => setSelectedGuide('iphone')}
                  className={`motion-press flex-1 rounded-full py-1.5 text-xs font-bold transition cursor-pointer ${
                    selectedGuide === 'iphone'
                      ? 'bg-[var(--color-primary)] text-white shadow-xs'
                      : 'text-[var(--color-text-soft)] hover:text-[var(--color-text)]'
                  }`}
                >
                  {t('pushSetup.tabIphone')}
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedGuide('android')}
                  className={`motion-press flex-1 rounded-full py-1.5 text-xs font-bold transition cursor-pointer ${
                    selectedGuide === 'android'
                      ? 'bg-[var(--color-primary)] text-white shadow-xs'
                      : 'text-[var(--color-text-soft)] hover:text-[var(--color-text)]'
                  }`}
                >
                  {t('pushSetup.tabAndroid')}
                </button>
              </div>

              {selectedGuide === 'iphone' ? (
                <ol className="mt-3 space-y-2 text-xs text-[var(--color-text-soft)]">
                  <li className="flex items-start gap-2.5">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white text-[11px] font-extrabold text-[var(--color-primary)] shadow-xs">
                      1
                    </span>
                    <span className="inline-flex flex-wrap items-center gap-1">
                      <Share className="inline h-3.5 w-3.5 text-[var(--color-primary)]" />
                      {t('pushSetup.iosStep1')}
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white text-[11px] font-extrabold text-[var(--color-primary)] shadow-xs">
                      2
                    </span>
                    <span className="inline-flex flex-wrap items-center gap-1">
                      <PlusSquare className="inline h-3.5 w-3.5 text-[var(--color-primary)]" />
                      {t('pushSetup.iosStep2')}
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white text-[11px] font-extrabold text-[var(--color-primary)] shadow-xs">
                      3
                    </span>
                    <span>{t('pushSetup.iosStep3')}</span>
                  </li>
                </ol>
              ) : (
                <ol className="mt-3 space-y-2 text-xs text-[var(--color-text-soft)]">
                  <li className="flex items-start gap-2.5">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white text-[11px] font-extrabold text-[var(--color-primary)] shadow-xs">
                      1
                    </span>
                    <span className="inline-flex flex-wrap items-center gap-1">
                      <EllipsisVertical className="inline h-3.5 w-3.5 text-[var(--color-primary)]" />
                      {canTriggerAndroidInstall
                        ? t('pushSetup.androidStep1WithBtn')
                        : t('pushSetup.androidStep1Chrome')}
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white text-[11px] font-extrabold text-[var(--color-primary)] shadow-xs">
                      2
                    </span>
                    <span>{t('pushSetup.androidStep2')}</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white text-[11px] font-extrabold text-[var(--color-primary)] shadow-xs">
                      3
                    </span>
                    <span>{t('pushSetup.androidStep3')}</span>
                  </li>
                </ol>
              )}
            </div>
          )}

          {/* Step 2: Enable Push Notifications */}
          <div
            className={`${
              isInstalledPwa ? 'mt-4' : 'mt-3'
            } rounded-2xl border border-[var(--color-border)] bg-white p-4`}
          >
            {isIosBrowser ? (
              <>
                <p className="text-xs font-extrabold uppercase tracking-wide text-[var(--color-text)]">
                  {t('pushSetup.step2Title')}
                </p>
                <p className="mt-2 text-xs leading-relaxed text-[var(--color-text-soft)]">
                  {t('pushSetup.iosBrowserNote')}
                </p>
              </>
            ) : isNotificationsEnabled ? (
              <div className="motion-page-enter flex items-center justify-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-700">
                <CheckCircle2 className="motion-pop h-4 w-4 shrink-0" />
                <span>{t('pushSetup.enabledBadge')}</span>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  disabled={isEnablingPush}
                  onClick={() => void enablePhoneAlerts()}
                  className="petdesk-pill motion-press flex w-full items-center justify-center gap-2 bg-[var(--color-primary)] px-4 py-3 text-sm font-bold text-white shadow-sm hover:bg-[var(--color-primary-hover)] disabled:opacity-60 cursor-pointer"
                >
                  {isEnablingPush ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <BellRing className="h-4 w-4" />
                  )}
                  {t('pushSetup.turnOnButton')}
                </button>
                <p className="mt-2.5 text-center text-xs text-[var(--color-text-soft)]">
                  {t('pushSetup.turnOnHint')}
                </p>
              </>
            )}

            {lastPushFeedback && !lastPushFeedback.ok && (
              <p className="mt-2.5 rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
                {lastPushFeedback.message}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={requestClose}
            className="petdesk-pill motion-press mt-4 w-full py-2.5 text-xs font-bold text-[var(--color-text-muted)] hover:bg-[var(--color-bg)] hover:text-[var(--color-text)] cursor-pointer"
          >
            {isNotificationsEnabled ? t('common.done') : t('pushSetup.maybeLater')}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}
