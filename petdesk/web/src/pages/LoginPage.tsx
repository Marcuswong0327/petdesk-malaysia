import { useEffect, useState, type FormEvent } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import {
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Gift,
  Loader2,
  PawPrint,
  Sparkles,
} from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { useAuth } from '../contexts/AuthContext'
import { useLanguage } from '../contexts/LanguageContext'
import { api } from '../lib/api'
import { LANGUAGE_OPTIONS } from '../lib/i18n'
import { isEmbeddedInAppBrowser } from '../lib/authFlow'
import {
  buildReferralLink,
  capturePendingReferralCode,
  extractReferralCodeFromUrl,
  readPendingReferralCode,
  syncDynamicReferralManifest,
} from '../lib/referral'
import { peekPendingAuthRedirect } from '../lib/quickActionDeepLink'

type EmailMode = 'signin' | 'signup' | 'reset'
type SubmitSource = 'google' | 'email' | 'demo' | null

export function LoginPage() {
  const {
    isAuthenticated,
    isLoading,
    authMode,
    authError,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    sendPasswordReset,
    signInDemo,
  } = useAuth()
  const { language, setLanguage, t } = useLanguage()
  const location = useLocation()

  const [emailMode, setEmailMode] = useState<EmailMode>('signin')
  const [stepDirection, setStepDirection] = useState<'forward' | 'back'>('forward')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitSource, setSubmitSource] = useState<SubmitSource>(null)
  const [copiedInviteLink, setCopiedInviteLink] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [resetSentTo, setResetSentTo] = useState<string | null>(null)

  const submitting = submitSource !== null
  const displayedError = errorMsg ?? authError

  const urlCode = extractReferralCodeFromUrl(location.pathname, location.search)
  const activeReferralCode = urlCode ?? readPendingReferralCode()
  const activeReferralLink = activeReferralCode ? buildReferralLink(activeReferralCode) : null
  const isInAppWebView =
    typeof navigator !== 'undefined' && isEmbeddedInAppBrowser(navigator.userAgent || '')

  const switchEmailMode = (nextMode: EmailMode, direction: 'forward' | 'back') => {
    if (nextMode === emailMode) return
    setStepDirection(direction)
    setEmailMode(nextMode)
    setErrorMsg(null)
    setResetSentTo(null)
  }

  const handleCopyInviteLink = async () => {
    if (!activeReferralLink) return
    try {
      await navigator.clipboard.writeText(activeReferralLink)
      setCopiedInviteLink(true)
      window.setTimeout(() => setCopiedInviteLink(false), 2000)
    } catch {
      // Ignore clipboard failures in restricted webviews
    }
  }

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
    const redirectTarget = peekPendingAuthRedirect() ?? '/feed'
    return <Navigate to={redirectTarget} replace />
  }

  const handleGoogleClick = async () => {
    setErrorMsg(null)
    setResetSentTo(null)
    setSubmitSource('google')
    try {
      await signInWithGoogle()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('login.googleFailed'))
    } finally {
      setSubmitSource(null)
    }
  }

  const handleEmailSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setErrorMsg(null)
    setResetSentTo(null)
    setSubmitSource('email')
    try {
      const cleanEmail = email.trim()
      if (emailMode === 'reset') {
        await sendPasswordReset(cleanEmail)
        setResetSentTo(cleanEmail)
      } else if (emailMode === 'signup') {
        await signUpWithEmail({ name: name.trim(), email: cleanEmail, password })
      } else {
        await signInWithEmail(cleanEmail, password)
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('login.emailFailed'))
    } finally {
      setSubmitSource(null)
    }
  }

  const handleDemoClick = async () => {
    setErrorMsg(null)
    setResetSentTo(null)
    setSubmitSource('demo')
    try {
      await signInDemo()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('login.apiFailed'))
    } finally {
      setSubmitSource(null)
    }
  }

  const stepMotionClass =
    stepDirection === 'back' ? 'motion-step-back' : 'motion-step-forward'

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--color-bg)] p-4">
      <div className="motion-page-enter w-full max-w-md rounded-3xl border border-[var(--color-divider)] bg-[var(--color-surface)] p-7 shadow-sm sm:p-8">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--color-primary)] text-[#ffffff] shadow-sm">
              <PawPrint className="h-6 w-6" />
            </span>
            <p className="font-heading text-2xl font-extrabold text-[var(--color-text)]">
              Pet<span className="text-[var(--color-primary)]">Desk</span>
            </p>
          </div>

          <div
            role="radiogroup"
            aria-label={t('settings.language.aria')}
            className="flex shrink-0 items-center gap-0.5 rounded-full bg-[var(--color-cream-soft)] p-0.5"
          >
            {LANGUAGE_OPTIONS.map((opt) => {
              const isActive = language === opt.value
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={isActive}
                  onClick={() => setLanguage(opt.value)}
                  className={`motion-press rounded-full px-2 py-1 text-[11px] font-bold transition cursor-pointer ${
                    isActive
                      ? 'bg-[var(--color-primary)] text-[#ffffff] shadow-xs'
                      : 'text-[var(--color-text-soft)] hover:text-[var(--color-text)]'
                  }`}
                >
                  {opt.shortLabel}
                </button>
              )
            })}
          </div>
        </div>

        <h1 className="mt-7 font-heading text-2xl font-bold leading-tight text-[var(--color-text)] sm:text-3xl">
          {emailMode === 'reset' ? t('login.resetTitle') : t('login.welcome')}
        </h1>

        {activeReferralCode && (
          <div className="motion-page-enter mt-4 flex items-center gap-3 rounded-2xl border border-[var(--color-primary)]/25 bg-[var(--color-primary-soft)] px-4 py-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--color-primary)] text-[#ffffff] shadow-xs">
              <Gift className="h-4.5 w-4.5" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-[var(--color-text)]">
                {referralLookupQuery.data
                  ? t('login.invitedBy', { name: referralLookupQuery.data.referrerName })
                  : t('login.referralDetected')}
              </p>
              <p className="text-[11px] font-semibold text-[var(--color-text-soft)]">
                {t('login.referralAutoApplyPrefix')}{' '}
                <span className="font-extrabold text-[var(--color-primary)]">
                  {activeReferralCode}
                </span>{' '}
                {t('login.referralAutoApplySuffix')}
              </p>
            </div>
          </div>
        )}

        {isInAppWebView && (
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-200">
            <div className="flex items-start gap-2.5">
              <ExternalLink className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" />
              <p className="leading-relaxed">
                {t('login.inAppWarningBeforeMenu')}
                <strong>⋮</strong> {t('login.inAppWarningOr')}{' '}
                <strong>{t('login.inAppWarningShare')}</strong>
                {t('login.inAppWarningChoose')}{' '}
                <strong>{t('login.inAppWarningBrowser')}</strong>.
              </p>
            </div>
            {activeReferralLink && (
              <button
                type="button"
                onClick={() => void handleCopyInviteLink()}
                className="petdesk-pill motion-press mt-2.5 inline-flex items-center gap-1.5 border border-amber-300 bg-[var(--color-surface)] px-3 py-1 text-[11px] font-bold text-amber-900 dark:border-amber-500/40 dark:text-amber-200 cursor-pointer"
              >
                {copiedInviteLink ? (
                  <Check className="motion-pop h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
                {copiedInviteLink ? t('common.copied') : t('login.copyInviteLink')}
              </button>
            )}
          </div>
        )}

        {displayedError && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300"
          >
            {displayedError}
          </div>
        )}

        {resetSentTo && (
          <div
            role="status"
            className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300"
          >
            {t('login.resetSent', { email: resetSentTo })}
          </div>
        )}

        {emailMode === 'reset' ? (
          <form
            key="reset"
            onSubmit={(e) => void handleEmailSubmit(e)}
            className={`${stepMotionClass} mt-5 space-y-4`}
          >
            <p className="text-sm text-[var(--color-text-muted)]">
              {t('login.resetDescription')}
            </p>

            <div className="space-y-1.5">
              <label
                htmlFor="login-reset-email"
                className="block text-xs font-semibold text-[var(--color-text-soft)]"
              >
                {t('login.emailLabel')}
              </label>
              <input
                id="login-reset-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={t('login.emailPlaceholder')}
                className="h-11 w-full rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg)] px-4 text-sm text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] transition focus:border-[var(--color-primary)] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || isLoading}
              className="petdesk-pill motion-press flex h-12 w-full items-center justify-center gap-2 bg-[var(--color-primary)] px-5 text-sm font-bold text-[#ffffff] transition hover:bg-[var(--color-primary-hover)] disabled:opacity-60 cursor-pointer"
            >
              {submitSource === 'email' && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{t('login.sendResetButton')}</span>
            </button>

            <button
              type="button"
              onClick={() => switchEmailMode('signin', 'back')}
              className="motion-press inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-text-soft)] hover:text-[var(--color-text)] cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{t('login.backToSignIn')}</span>
            </button>
          </form>
        ) : (
          <div className="mt-6 space-y-5">
            <button
              type="button"
              disabled={submitting || isLoading}
              onClick={() => void handleGoogleClick()}
              className="petdesk-pill motion-press flex h-12 w-full items-center justify-center gap-3 border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-5 text-sm font-bold text-[var(--color-text)] transition hover:bg-[var(--color-cream-soft)] disabled:opacity-60 cursor-pointer"
            >
              {submitSource === 'google' ? (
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
              <span>{t('login.continueWithGoogle')}</span>
            </button>

            <div className="flex items-center gap-3">
              <div className="h-px flex-1 bg-[var(--color-divider)]" />
              <span className="text-xs font-semibold text-[var(--color-text-muted)]">
                {t('login.orDivider')}
              </span>
              <div className="h-px flex-1 bg-[var(--color-divider)]" />
            </div>

            <div
              role="tablist"
              className="grid grid-cols-2 rounded-full bg-[var(--color-cream-soft)] p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={emailMode === 'signin'}
                onClick={() => switchEmailMode('signin', 'back')}
                className={`motion-press rounded-full py-2 text-xs font-bold transition cursor-pointer ${
                  emailMode === 'signin'
                    ? 'bg-[var(--color-surface)] text-[var(--color-text)] shadow-xs'
                    : 'text-[var(--color-text-soft)] hover:text-[var(--color-text)]'
                }`}
              >
                {t('login.tabSignIn')}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={emailMode === 'signup'}
                onClick={() => switchEmailMode('signup', 'forward')}
                className={`motion-press rounded-full py-2 text-xs font-bold transition cursor-pointer ${
                  emailMode === 'signup'
                    ? 'bg-[var(--color-surface)] text-[var(--color-text)] shadow-xs'
                    : 'text-[var(--color-text-soft)] hover:text-[var(--color-text)]'
                }`}
              >
                {t('login.tabCreateAccount')}
              </button>
            </div>

            <form
              key={emailMode}
              onSubmit={(e) => void handleEmailSubmit(e)}
              className={`${stepMotionClass} space-y-3.5`}
            >
              {emailMode === 'signup' && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="login-name"
                    className="block text-xs font-semibold text-[var(--color-text-soft)]"
                  >
                    {t('login.nameLabel')}
                  </label>
                  <input
                    id="login-name"
                    type="text"
                    autoComplete="name"
                    required
                    maxLength={60}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={t('login.namePlaceholder')}
                    className="h-11 w-full rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg)] px-4 text-sm text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] transition focus:border-[var(--color-primary)] focus:outline-none"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="login-email"
                  className="block text-xs font-semibold text-[var(--color-text-soft)]"
                >
                  {t('login.emailLabel')}
                </label>
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t('login.emailPlaceholder')}
                  className="h-11 w-full rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg)] px-4 text-sm text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] transition focus:border-[var(--color-primary)] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-semibold text-[var(--color-text-soft)]"
                  >
                    {t('login.passwordLabel')}
                  </label>
                  {emailMode === 'signin' && (
                    <button
                      type="button"
                      onClick={() => switchEmailMode('reset', 'forward')}
                      className="motion-press text-xs font-semibold text-[var(--color-primary)] hover:underline cursor-pointer"
                    >
                      {t('login.forgotPassword')}
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={emailMode === 'signup' ? 'new-password' : 'current-password'}
                    required
                    minLength={emailMode === 'signup' ? 6 : undefined}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t('login.passwordPlaceholder')}
                    className="h-11 w-full rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg)] pl-4 pr-11 text-sm text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] transition focus:border-[var(--color-primary)] focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label={
                      showPassword ? t('login.hidePassword') : t('login.showPassword')
                    }
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="motion-press absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-xl text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {emailMode === 'signup' && (
                  <p className="text-[11px] text-[var(--color-text-muted)]">
                    {t('login.passwordHint')}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting || isLoading}
                className="petdesk-pill motion-press flex h-12 w-full items-center justify-center gap-2 bg-[var(--color-primary)] px-5 text-sm font-bold text-[#ffffff] transition hover:bg-[var(--color-primary-hover)] disabled:opacity-60 cursor-pointer"
              >
                {submitSource === 'email' && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>
                  {emailMode === 'signup'
                    ? t('login.createAccountButton')
                    : t('login.signInButton')}
                </span>
              </button>
            </form>

            {authMode === 'dev-demo' && (
              <button
                type="button"
                disabled={submitting || isLoading}
                onClick={() => void handleDemoClick()}
                className="petdesk-pill motion-press flex h-11 w-full items-center justify-center gap-2 bg-[var(--color-secondary)] px-5 text-xs font-bold text-[#ffffff] transition hover:opacity-95 disabled:opacity-60 cursor-pointer"
              >
                {submitSource === 'demo' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                <span>{t('login.devDemoButton')}</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
