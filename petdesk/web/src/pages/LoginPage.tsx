import { useEffect, useState } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { ExternalLink, Gift, Loader2, PawPrint, Sparkles } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { useAuth } from '../contexts/AuthContext'
import { api } from '../lib/api'
import { isEmbeddedInAppBrowser } from '../lib/authFlow'
import {
  capturePendingReferralCode,
  extractReferralCodeFromUrl,
  readPendingReferralCode,
  syncDynamicReferralManifest,
} from '../lib/referral'

export function LoginPage() {
  const { isAuthenticated, isLoading, authMode, authError, signInWithGoogle, signInDemo } = useAuth()
  const location = useLocation()
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const displayedError = errorMsg ?? authError

  const urlCode = extractReferralCodeFromUrl(location.pathname, location.search)
  const activeReferralCode = urlCode ?? readPendingReferralCode()
  const isInAppWebView =
    typeof navigator !== 'undefined' && isEmbeddedInAppBrowser(navigator.userAgent || '')

  // External sync: persist URL referral code & update manifest href for iOS Flow B
  useEffect(() => {
    if (urlCode) {
      capturePendingReferralCode(urlCode)
    } else if (activeReferralCode) {
      syncDynamicReferralManifest(activeReferralCode)
    }
  }, [urlCode, activeReferralCode])

  const referralLookupQuery = useQuery({
    queryKey: ['referral', 'lookup', activeReferralCode],
    queryFn: () => api.lookupReferralCode(activeReferralCode!),
    enabled: Boolean(activeReferralCode) && !isAuthenticated,
    retry: false,
    staleTime: 5 * 60_000,
  })

  if (!isLoading && isAuthenticated) {
    return <Navigate to="/feed" replace />
  }

  const handleGoogleClick = async () => {
    setErrorMsg(null)
    setSubmitting(true)
    try {
      await signInWithGoogle()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Google Sign-In failed. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDemoClick = async () => {
    setErrorMsg(null)
    setSubmitting(true)
    try {
      await signInDemo()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not connect to API.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--color-bg)] p-4">
      <div className="w-full max-w-md rounded-3xl border border-[var(--color-divider)] bg-white p-8 shadow-sm">
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--color-primary)] text-[var(--color-cream)] shadow-sm">
            <PawPrint className="h-6 w-6" />
          </span>
          <div>
            <p className="font-heading text-2xl font-extrabold text-[var(--color-text)]">
              Pet<span className="text-[var(--color-primary)]">Desk</span>
            </p>
            <p className="text-xs font-semibold text-[var(--color-text-muted)]">
              Pet Parents Community &amp; Care Hub
            </p>
          </div>
        </div>

        <h1 className="mt-8 font-heading text-3xl font-bold leading-tight text-[var(--color-text)]">
          Welcome, Pet Parent
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[var(--color-text-muted)]">
          Ready to join? Share photos, ask Q&amp;A with fellow pet owners, and save helpful care
          tips in one click.
        </p>

        {activeReferralCode && (
          <div className="motion-page-enter mt-5 flex items-center gap-3 rounded-2xl border border-[var(--color-primary)]/25 bg-[var(--color-primary-soft)] px-4 py-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--color-primary)] text-white shadow-xs">
              <Gift className="h-4.5 w-4.5" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-[var(--color-text)]">
                {referralLookupQuery.data
                  ? `Invited by ${referralLookupQuery.data.referrerName}`
                  : 'Referral invite detected'}
              </p>
              <p className="text-[11px] font-semibold text-[var(--color-text-soft)]">
                Code <span className="font-extrabold text-[var(--color-primary)]">{activeReferralCode}</span> will
                apply automatically when you sign in.
              </p>
            </div>
          </div>
        )}

        {isInAppWebView && (
          <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-200">
            <ExternalLink className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" />
            <p className="leading-relaxed">
              Google Sign-In can be blocked inside in-app browsers. Tap the menu (<strong>⋮</strong>{' '}
              or <strong>Share</strong>) and choose <strong>Open in Chrome / Safari</strong>.
            </p>
          </div>
        )}

        {displayedError && (
          <div className="mt-5 rounded-xl bg-red-50 px-4 py-3 text-xs font-semibold text-red-600 dark:bg-red-500/15 dark:text-red-300">
            {displayedError}
          </div>
        )}

        <div className="mt-8 space-y-3">
          <button
            type="button"
            disabled={submitting || isLoading}
            onClick={() => void handleGoogleClick()}
            className="petdesk-pill motion-press flex h-12 w-full items-center justify-center gap-3 border-2 border-[var(--color-primary)] bg-white px-5 text-sm font-bold text-[var(--color-text)] transition hover:bg-[var(--color-primary-soft)] disabled:opacity-60 cursor-pointer"
          >
            {submitting ? (
              <Loader2 className="h-5 w-5 animate-spin text-[var(--color-primary)]" />
            ) : (
              <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
            )}
            <span>Continue with Google</span>
          </button>

          {authMode === 'dev-demo' && (
            <button
              type="button"
              disabled={submitting || isLoading}
              onClick={() => void handleDemoClick()}
              className="petdesk-pill motion-press flex h-11 w-full items-center justify-center gap-2 bg-[var(--color-secondary)] px-5 text-xs font-bold text-white transition hover:opacity-95 disabled:opacity-60 cursor-pointer"
            >
              <Sparkles className="h-4 w-4" />
              <span>Local Dev Preview (Harman &amp; Milo)</span>
            </button>
          )}
        </div>

        <p className="mt-6 text-center text-[11px] text-[var(--color-text-muted)]">
          One-click Google sign-in powered by Firebase Auth.
        </p>
      </div>
    </div>
  )
}
