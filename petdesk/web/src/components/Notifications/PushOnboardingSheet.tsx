import { useCallback, useEffect, useState } from 'react'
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

type GuideTab = 'iphone' | 'android'

export function PushOnboardingSheet() {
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

  const handleAndroidInstall = async () => {
    setInstallMessage(null)
    const outcome = await triggerAndroidInstall()
    if (outcome === 'accepted') {
      setInstallMessage('PetDesk is being added to your Home Screen!')
    } else if (outcome === 'dismissed') {
      setInstallMessage('You can add PetDesk to your Home Screen anytime from the steps below.')
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Add PetDesk to Home Screen and Enable Phone Alerts"
      className={`fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-[2px] sm:items-center sm:p-4 ${
        closing ? 'motion-backdrop-exit' : 'motion-backdrop-enter'
      }`}
      onClick={(e) => {
        if (e.target === e.currentTarget) requestClose()
      }}
    >
      <div
        onAnimationEnd={() => {
          if (closing) {
            setClosing(false)
            closeSetupSheet()
          }
        }}
        className={`flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-t-[28px] bg-white shadow-2xl sm:rounded-[28px] ${
          closing ? 'motion-sheet-exit' : 'motion-sheet-enter'
        }`}
      >
        {/* Mobile grabber */}
        <div className="flex justify-center pt-2.5 sm:hidden">
          <span className="h-1 w-10 rounded-full bg-[var(--color-border)]" />
        </div>

        <div className="overflow-y-auto px-5 pb-6 pt-4">
          {/* Header */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <img
                src="/icons/icon-192.png"
                alt="PetDesk icon"
                className="h-12 w-12 rounded-2xl shadow-sm ring-2 ring-[var(--color-cream)]"
              />
              <div>
                <h2 className="font-heading text-lg font-extrabold leading-tight text-[var(--color-text)]">
                  Get PetDesk on Your Phone
                </h2>
                <p className="text-xs font-medium text-[var(--color-text-muted)]">
                  Home Screen icon + lock-screen alerts
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={requestClose}
              aria-label="Dismiss"
              className="motion-press flex h-8 w-8 items-center justify-center rounded-full bg-[var(--color-bg)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Value propositions */}
          <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-[var(--color-cream-soft)] p-3 text-center">
            <div>
              <Heart className="mx-auto h-4 w-4 text-[var(--color-like)]" />
              <p className="mt-1 text-[11px] font-bold text-[var(--color-text)]">Replies &amp; Likes</p>
            </div>
            <div>
              <BellRing className="mx-auto h-4 w-4 text-[var(--color-primary)]" />
              <p className="mt-1 text-[11px] font-bold text-[var(--color-text)]">Care Reminders</p>
            </div>
            <div>
              <Gift className="mx-auto h-4 w-4 text-[var(--color-secondary-hover)]" />
              <p className="mt-1 text-[11px] font-bold text-[var(--color-text)]">Deals &amp; Gifts</p>
            </div>
          </div>

          {/* Step 1: Home Screen Install (Android 1-Tap OR Step-by-Step Guide) */}
          <div className="mt-4 rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg)] p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Smartphone className="h-4 w-4 text-[var(--color-primary)]" />
                <p className="text-xs font-extrabold uppercase tracking-wide text-[var(--color-text)]">
                  Step 1 · Add App Icon to Home Screen
                </p>
              </div>
              {isInstalledPwa && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                  <CheckCircle2 className="h-3 w-3" />
                  Installed
                </span>
              )}
            </div>

            {isInstalledPwa ? (
              <p className="mt-2 text-xs text-[var(--color-text-soft)]">
                Awesome — PetDesk is running from your Home Screen!
              </p>
            ) : (
              <>
                {canTriggerAndroidInstall && (
                  <button
                    type="button"
                    onClick={() => void handleAndroidInstall()}
                    className="petdesk-pill motion-press mt-3 flex w-full items-center justify-center gap-2 bg-[var(--color-secondary)] px-4 py-2.5 text-sm font-bold text-white shadow-xs hover:bg-[var(--color-secondary-hover)] cursor-pointer"
                  >
                    <Download className="h-4 w-4" />
                    Add PetDesk to Home Screen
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
                    iPhone (Safari)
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
                    Android (Chrome)
                  </button>
                </div>

                {selectedGuide === 'iphone' ? (
                  <ol className="mt-3 space-y-2 text-xs text-[var(--color-text-soft)]">
                    <li className="flex items-start gap-2.5">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white text-[11px] font-extrabold text-[var(--color-primary)] shadow-xs">
                        1
                      </span>
                      <span>
                        In <strong>Safari</strong>, tap the{' '}
                        <Share className="mx-0.5 inline h-3.5 w-3.5 text-[var(--color-primary)]" />{' '}
                        <strong>Share</strong> button at the bottom of your screen.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white text-[11px] font-extrabold text-[var(--color-primary)] shadow-xs">
                        2
                      </span>
                      <span>
                        Scroll down and tap{' '}
                        <PlusSquare className="mx-0.5 inline h-3.5 w-3.5 text-[var(--color-primary)]" />{' '}
                        <strong>&ldquo;Add to Home Screen&rdquo;</strong>, then tap <strong>Add</strong>.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white text-[11px] font-extrabold text-[var(--color-primary)] shadow-xs">
                        3
                      </span>
                      <span>
                        Open <strong>PetDesk</strong> from your Home Screen icon to unlock iPhone lock-screen alerts.
                      </span>
                    </li>
                  </ol>
                ) : (
                  <ol className="mt-3 space-y-2 text-xs text-[var(--color-text-soft)]">
                    <li className="flex items-start gap-2.5">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white text-[11px] font-extrabold text-[var(--color-primary)] shadow-xs">
                        1
                      </span>
                      <span>
                        {canTriggerAndroidInstall
                          ? 'Tap the teal “Add PetDesk to Home Screen” button above, or open the '
                          : 'In Chrome, tap the '}
                        <EllipsisVertical className="mx-0.5 inline h-3.5 w-3.5 text-[var(--color-primary)]" />{' '}
                        <strong>menu</strong> at the top-right corner.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white text-[11px] font-extrabold text-[var(--color-primary)] shadow-xs">
                        2
                      </span>
                      <span>
                        Tap <strong>&ldquo;Install app&rdquo;</strong> or{' '}
                        <strong>&ldquo;Add to Home screen&rdquo;</strong>, then confirm <strong>Install</strong>.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white text-[11px] font-extrabold text-[var(--color-primary)] shadow-xs">
                        3
                      </span>
                      <span>
                        PetDesk will appear right on your phone home screen like a native app!
                      </span>
                    </li>
                  </ol>
                )}
              </>
            )}
          </div>

          {/* Step 2: Enable Push Notifications */}
          <div className="mt-3 rounded-2xl border border-[var(--color-border)] bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-extrabold uppercase tracking-wide text-[var(--color-text)]">
                Step 2 · Turn On Phone Alerts
              </p>
              {isPushAlreadyGranted && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                  <CheckCircle2 className="h-3 w-3" />
                  Enabled
                </span>
              )}
            </div>

            {isIosBrowser ? (
              <p className="mt-2 text-xs leading-relaxed text-[var(--color-text-soft)]">
                Apple enables lock-screen push notifications once you open PetDesk from your{' '}
                <strong>Home Screen icon</strong> (Step 1 above).
              </p>
            ) : (
              <>
                <p className="mt-1.5 text-xs text-[var(--color-text-soft)]">
                  Receive instant lock-screen alerts when someone replies to your post, likes your
                  pet photo, or when we drop exclusive pet gifts &amp; deals.
                </p>
                <button
                  type="button"
                  disabled={isEnablingPush}
                  onClick={() => void enablePhoneAlerts()}
                  className="petdesk-pill motion-press mt-3 flex w-full items-center justify-center gap-2 bg-[var(--color-primary)] px-4 py-3 text-sm font-bold text-white shadow-sm hover:bg-[var(--color-primary-hover)] disabled:opacity-60 cursor-pointer"
                >
                  {isEnablingPush ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <BellRing className="h-4 w-4" />
                  )}
                  {isPushAlreadyGranted ? 'Sync This Device for Alerts' : 'Turn On Phone Alerts'}
                </button>
              </>
            )}

            {lastPushFeedback && (
              <p
                className={`mt-2.5 rounded-xl px-3 py-2 text-xs font-semibold ${
                  lastPushFeedback.ok
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-amber-50 text-amber-800'
                }`}
              >
                {lastPushFeedback.message}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={requestClose}
            className="petdesk-pill motion-press mt-4 w-full py-2.5 text-xs font-bold text-[var(--color-text-muted)] hover:bg-[var(--color-bg)] hover:text-[var(--color-text)] cursor-pointer"
          >
            {isPushAlreadyGranted ? 'Done' : 'Maybe later (I can enable anytime in Profile)'}
          </button>
        </div>
      </div>
    </div>
  )
}
