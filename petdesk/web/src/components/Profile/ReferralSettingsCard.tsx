import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Copy,
  Gift,
  Link2,
  Loader2,
  RefreshCw,
  Share2,
  Sparkles,
  Ticket,
  Users,
  X,
  XCircle,
} from 'lucide-react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../../lib/api'
import {
  buildReferralLink,
  isValidReferralCode,
  normalizeReferralCode,
} from '../../lib/referral'
import { useLanguage } from '../../contexts/LanguageContext'
import { Avatar } from '../Common/Avatar'

function ReferredStatusPill({
  ok,
  label,
  optional = false,
}: {
  ok: boolean
  label: string
  optional?: boolean
}) {
  if (ok) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
        <CheckCircle2 className="h-3 w-3 shrink-0" />
        {label}
      </span>
    )
  }
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
        optional
          ? 'bg-[var(--color-cream-soft)] text-[var(--color-text-muted)]'
          : 'bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-300'
      }`}
    >
      <XCircle className="h-3 w-3 shrink-0" />
      {label}
    </span>
  )
}

export function ReferralSettingsCard({ hideRewardsLink = false }: { hideRewardsLink?: boolean }) {
  const queryClient = useQueryClient()
  const { intlLocale, t } = useLanguage()
  const [searchParams, setSearchParams] = useSearchParams()
  const [inputCode, setInputCode] = useState('')
  const [applyError, setApplyError] = useState<string | null>(null)
  const [applySuccess, setApplySuccess] = useState<string | null>(null)
  const [copiedTarget, setCopiedTarget] = useState<'code' | 'link' | null>(null)
  const [showReferredUsers, setShowReferredUsers] = useState(false)

  const referralQuery = useQuery({
    queryKey: ['referrals', 'me'],
    queryFn: () => api.getMyReferral(),
  })

  const data = referralQuery.data
  const myCode = data?.referralCode ?? null
  const myLink = myCode ? buildReferralLink(myCode) : null
  const canViewReferredUsers = Boolean(myCode || (data?.stats.signupsCount ?? 0) > 0)

  const rawApplyRef = searchParams.get('applyRef')
  const normalizedApplyRef = normalizeReferralCode(rawApplyRef)
  const pendingApplyRef =
    !data?.referredBy &&
    isValidReferralCode(normalizedApplyRef) &&
    normalizedApplyRef !== normalizeReferralCode(myCode)
      ? normalizedApplyRef
      : null

  const applyRefLookupQuery = useQuery({
    queryKey: ['referral', 'lookup', pendingApplyRef],
    queryFn: () => api.lookupReferralCode(pendingApplyRef!),
    enabled: Boolean(pendingApplyRef),
    retry: false,
    staleTime: 5 * 60_000,
  })

  const clearApplyRefParam = () => {
    if (!searchParams.has('applyRef')) return
    const next = new URLSearchParams(searchParams)
    next.delete('applyRef')
    setSearchParams(next, { replace: true })
  }

  const referredUsersQuery = useQuery({
    queryKey: ['referrals', 'me', 'users'],
    queryFn: () => api.getMyReferredUsers(100),
    enabled: canViewReferredUsers && showReferredUsers,
  })

  const handleRefreshReferredUsers = () => {
    void Promise.all([
      referralQuery.refetch(),
      ...(showReferredUsers ? [referredUsersQuery.refetch()] : []),
    ])
  }

  const generateMutation = useMutation({
    mutationFn: () => api.generateReferralCode(),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['referrals', 'me'] }),
        queryClient.invalidateQueries({ queryKey: ['auth', 'me'] }),
      ])
    },
  })

  const applyMutation = useMutation({
    mutationFn: (code: string) => api.applyReferralCode(code),
    onSuccess: async (res) => {
      setApplyError(null)
      setApplySuccess(t('referral.linkedSuccess', { name: res.referredBy.displayName }))
      setInputCode('')
      clearApplyRefParam()
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['referrals', 'me'] }),
        queryClient.invalidateQueries({ queryKey: ['auth', 'me'] }),
      ])
    },
    onError: (err) => {
      setApplySuccess(null)
      setApplyError(err instanceof Error ? err.message : t('referral.applyFailed'))
    },
  })

  const referredUsers = referredUsersQuery.data?.users ?? []
  const isRefreshingTracker = referralQuery.isRefetching || referredUsersQuery.isRefetching

  const handleCopy = async (text: string, target: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedTarget(target)
      window.setTimeout(() => {
        setCopiedTarget((prev) => (prev === target ? null : prev))
      }, 2000)
    } catch {
      // Clipboard fallback ignored if blocked
    }
  }

  const handleNativeShare = async () => {
    if (!myCode || !myLink || typeof navigator.share !== 'function') return
    try {
      await navigator.share({
        title: t('referral.shareTitle'),
        text: t('referral.shareText', { code: myCode }),
        url: myLink,
      })
    } catch {
      // User dismissed share sheet
    }
  }

  const handleApplySubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setApplyError(null)
    setApplySuccess(null)
    const clean = normalizeReferralCode(inputCode)
    if (clean.length < 3) {
      setApplyError(t('referral.invalidCodeError'))
      return
    }
    applyMutation.mutate(clean)
  }

  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  return (
    <section className="petdesk-card mt-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
            <Gift className="h-4.5 w-4.5" />
          </span>
          <div>
            <h2 className="font-heading text-base font-extrabold text-[var(--color-text)]">
              {t('referral.title')}
            </h2>
            <p className="text-xs text-[var(--color-text-muted)]">
              {t('referral.subtitle')}
            </p>
          </div>
        </div>
        {!hideRewardsLink && (
          <Link
            to="/rewards?tab=referrals"
            className="petdesk-pill motion-press inline-flex items-center gap-1 bg-[var(--color-primary-soft)] px-3 py-1.5 text-[11px] font-extrabold text-[var(--color-primary)] hover:bg-[var(--color-primary)] hover:text-white"
          >
            {t('referral.milestones')}
            <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        )}
      </div>

      {referralQuery.isLoading ? (
        <div className="flex justify-center py-6">
          <Loader2 className="h-5 w-5 animate-spin text-[var(--color-primary)]" />
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          {/* Section 1: Generate & Share Own Code + Link */}
          <div className="rounded-2xl bg-[var(--color-cream-soft)] p-4">
            {!myCode ? (
              <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                  <p className="text-sm font-bold text-[var(--color-text)]">
                    {t('referral.createTitle')}
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
                    {t('referral.createBody')}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={generateMutation.isPending}
                  onClick={() => generateMutation.mutate()}
                  className="petdesk-pill motion-press inline-flex shrink-0 items-center gap-1.5 bg-[var(--color-primary)] px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-[var(--color-primary-hover)] disabled:opacity-60 cursor-pointer"
                >
                  {generateMutation.isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  {generateMutation.isPending
                    ? t('referral.generating')
                    : t('referral.generateButton')}
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {/* Invite Link (Primary — auto-applies) */}
                {myLink && (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--color-divider)] bg-[var(--color-surface)] px-3.5 py-2.5">
                    <div className="min-w-0">
                      <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-[var(--color-text-muted)]">
                        <Link2 className="h-3 w-3 text-[var(--color-secondary-hover)]" />
                        {t('referral.yourLink')}
                      </p>
                      <p className="truncate text-xs font-bold text-[var(--color-text)]">
                        {myLink}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleCopy(myLink, 'link')}
                        className="petdesk-pill motion-press inline-flex items-center gap-1.5 border border-[var(--color-border)] bg-[var(--color-cream-soft)] px-3 py-1.5 text-xs font-bold text-[var(--color-text)] hover:border-[var(--color-primary)] cursor-pointer"
                      >
                        {copiedTarget === 'link' ? (
                          <Check className="motion-pop h-3.5 w-3.5 text-[var(--color-secondary-hover)]" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        {copiedTarget === 'link' ? t('common.copied') : t('common.copy')}
                      </button>
                      {canShare && (
                        <button
                          type="button"
                          onClick={() => void handleNativeShare()}
                          aria-label={t('referral.shareLinkAria')}
                          className="petdesk-pill motion-press inline-flex items-center justify-center bg-[var(--color-primary)] p-2 text-white shadow-xs hover:bg-[var(--color-primary-hover)] cursor-pointer"
                        >
                          <Share2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Referral Code (Backup) */}
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--color-divider)] bg-[var(--color-surface)] px-3.5 py-2">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-[var(--color-text-muted)]">
                      <Ticket className="h-3 w-3 text-[var(--color-primary)]" />
                      {t('referral.yourCode')}
                    </p>
                    <p className="truncate font-heading text-sm font-extrabold tracking-wider text-[var(--color-text)]">
                      {myCode}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopy(myCode, 'code')}
                    className="petdesk-pill motion-press inline-flex shrink-0 items-center gap-1.5 border border-[var(--color-border)] bg-[var(--color-cream-soft)] px-3 py-1.5 text-xs font-bold text-[var(--color-text)] hover:border-[var(--color-primary)] cursor-pointer"
                  >
                    {copiedTarget === 'code' ? (
                      <Check className="motion-pop h-3.5 w-3.5 text-[var(--color-secondary-hover)]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copiedTarget === 'code' ? t('common.copied') : t('common.copy')}
                  </button>
                </div>

                {/* Quick Personal Referral Stats */}
                {data && (
                  <div className="space-y-2 pt-0.5">
                    <div className="grid grid-cols-2 gap-2 text-center">
                      <div className="rounded-xl bg-[var(--color-surface)] px-2.5 py-2">
                        <p className="font-heading text-base font-extrabold text-[var(--color-text)]">
                          {data.stats.signupsCount}
                        </p>
                        <p className="text-[10px] font-semibold text-[var(--color-text-muted)]">
                          {t('referral.statSignups')}
                        </p>
                      </div>
                      <div className="rounded-xl bg-[var(--color-surface)] px-2.5 py-2">
                        <p className="font-heading text-base font-extrabold text-[var(--color-primary)]">
                          {data.stats.qualifiedCount}
                        </p>
                        <p className="text-[10px] font-semibold text-[var(--color-text-muted)]">
                          {t('referral.statQualified')}
                        </p>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 text-center sm:grid-cols-5">
                      <div className="rounded-xl bg-[var(--color-surface)] px-2 py-1.5">
                        <p className="font-heading text-xs font-extrabold text-[var(--color-secondary-hover)]">
                          {data.stats.addedToHomeScreenCount}
                        </p>
                        <p className="truncate text-[10px] font-semibold text-[var(--color-text-muted)]">
                          {t('referral.statHomeScreen')}
                        </p>
                      </div>
                      <div className="rounded-xl bg-[var(--color-surface)] px-2 py-1.5">
                        <p className="font-heading text-xs font-extrabold text-[var(--color-accent-dark)]">
                          {data.stats.notificationsOnCount}
                        </p>
                        <p className="truncate text-[10px] font-semibold text-[var(--color-text-muted)]">
                          {t('referral.statNotifications')}
                        </p>
                      </div>
                      <div className="rounded-xl bg-[var(--color-surface)] px-2 py-1.5">
                        <p className="font-heading text-xs font-extrabold text-[var(--color-text)]">
                          {data.stats.createdPetCount}
                        </p>
                        <p className="truncate text-[10px] font-semibold text-[var(--color-text-muted)]">
                          {t('referral.statCreatedPet')}
                        </p>
                      </div>
                      <div className="rounded-xl bg-[var(--color-surface)] px-2 py-1.5">
                        <p className="font-heading text-xs font-extrabold text-[var(--color-text)]">
                          {data.stats.sharedPostCount}
                        </p>
                        <p className="truncate text-[10px] font-semibold text-[var(--color-text-muted)]">
                          {t('referral.statSharedPost')}
                        </p>
                      </div>
                      <div className="col-span-2 rounded-xl bg-[var(--color-surface)] px-2 py-1.5 sm:col-span-1">
                        <p className="font-heading text-xs font-extrabold text-pink-700 dark:text-pink-300">
                          {data.stats.commentedAndLikedCount}
                        </p>
                        <p className="truncate text-[10px] font-semibold text-[var(--color-text-muted)]">
                          {t('referral.statCommentLike')}
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {generateMutation.isError && (
              <p className="mt-2 text-xs font-semibold text-red-600">
                {generateMutation.error instanceof Error
                  ? generateMutation.error.message
                  : t('referral.generateFailed')}
              </p>
            )}
          </div>

          {/* Section 1.5: My Referred Users (Private Self-Tracker) */}
          {canViewReferredUsers && (
            <div className="rounded-2xl border border-[var(--color-divider)] bg-[var(--color-bg)] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setShowReferredUsers((prev) => !prev)}
                  aria-expanded={showReferredUsers}
                  className="motion-press flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
                >
                  <Users className="h-4 w-4 shrink-0 text-[var(--color-primary)]" />
                  <span className="truncate font-heading text-sm font-extrabold text-[var(--color-text)]">
                    {t('referral.myReferredUsers')}
                  </span>
                  <span className="rounded-full bg-[var(--color-primary-soft)] px-2 py-0.5 text-[11px] font-extrabold text-[var(--color-primary)]">
                    {data?.stats.signupsCount ?? referredUsers.length}
                  </span>
                  {showReferredUsers ? (
                    <ChevronUp className="ml-auto h-4 w-4 shrink-0 text-[var(--color-text-muted)]" />
                  ) : (
                    <ChevronDown className="ml-auto h-4 w-4 shrink-0 text-[var(--color-text-muted)]" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleRefreshReferredUsers}
                  disabled={isRefreshingTracker}
                  aria-label={t('referral.refreshTrackerAria')}
                  className="petdesk-pill motion-press inline-flex shrink-0 items-center gap-1 border border-[var(--color-border)] bg-white px-2.5 py-1 text-[11px] font-bold text-[var(--color-text-soft)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)] disabled:opacity-60 cursor-pointer"
                >
                  <RefreshCw
                    className={`h-3 w-3 ${isRefreshingTracker ? 'animate-spin' : ''}`}
                  />
                  {t('common.refresh')}
                </button>
              </div>

              {showReferredUsers && (
                <div className="motion-dropdown-enter mt-3">
                  {referredUsersQuery.isLoading ? (
                    <div className="flex justify-center py-6">
                      <Loader2 className="h-5 w-5 animate-spin text-[var(--color-primary)]" />
                    </div>
                  ) : referredUsersQuery.isError ? (
                    <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-600">
                      {referredUsersQuery.error instanceof Error
                        ? referredUsersQuery.error.message
                        : t('referral.loadReferredFailed')}
                    </p>
                  ) : referredUsers.length === 0 ? (
                    <div className="rounded-xl bg-[var(--color-surface)] px-4 py-5 text-center">
                      <p className="text-xs font-bold text-[var(--color-text)]">
                        {t('referral.noReferredTitle')}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[var(--color-text-muted)]">
                        {t('referral.noReferredBody')}
                      </p>
                    </div>
                  ) : (
                    <div className="max-h-[420px] space-y-2.5 overflow-y-auto pr-0.5">
                      {referredUsers.map((referredUser) => (
                        <div
                          key={referredUser.id}
                          className="rounded-xl border border-[var(--color-divider)] bg-white p-3"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-2.5">
                              <Avatar
                                name={referredUser.displayName}
                                src={referredUser.avatarUrl}
                                size="sm"
                              />
                              <div className="min-w-0">
                                <p className="truncate text-xs font-extrabold text-[var(--color-text)]">
                                  {referredUser.displayName}
                                </p>
                                <p className="text-[11px] text-[var(--color-text-muted)]">
                                  {t('referral.signedUpDate', {
                                    date: new Date(
                                      referredUser.referredAt ?? referredUser.createdAt,
                                    ).toLocaleDateString(intlLocale),
                                  })}
                                </p>
                              </div>
                            </div>
                            <span
                              className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                                referredUser.isQualified
                                  ? 'bg-[var(--color-primary)] text-white'
                                  : 'bg-[var(--color-cream-soft)] text-[var(--color-text-soft)]'
                              }`}
                            >
                              {referredUser.isQualified
                                ? t('referral.statusQualified')
                                : t('referral.statusInProgress', {
                                    done: referredUser.completedTasksCount,
                                  })}
                            </span>
                          </div>

                          <div className="mt-2 flex flex-wrap gap-1.5">
                            <ReferredStatusPill ok label={t('referral.pillSignedUp')} />
                            <ReferredStatusPill
                              ok={referredUser.addedToHomeScreen}
                              label={t('referral.statHomeScreen')}
                            />
                            <ReferredStatusPill
                              ok={referredUser.notificationsOn}
                              label={t('referral.statNotifications')}
                            />
                            <ReferredStatusPill
                              ok={referredUser.createdPet}
                              label={t('referral.pillCreatedPet')}
                            />
                            <ReferredStatusPill
                              ok={referredUser.sharedPost}
                              label={t('referral.pillPhotoCaption')}
                            />
                            <ReferredStatusPill
                              ok={referredUser.commentedPost}
                              label={t('referral.pillCommentedPost')}
                            />
                            <ReferredStatusPill
                              ok={referredUser.likedPost}
                              label={t('referral.pillLikedPost')}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Section 2: Enter Someone Else's Referral Code */}
          <div className="border-t border-[var(--color-divider)] pt-4">
            {data?.referredBy ? (
              <div className="flex items-center gap-2.5 rounded-xl bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>
                  {t('referral.referredByBanner', {
                    name: data.referredBy.displayName,
                    code: data.referredBy.referralCode,
                  })}
                </span>
              </div>
            ) : pendingApplyRef ? (
              <div className="motion-page-enter space-y-2">
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--color-primary)]/30 bg-[var(--color-primary-soft)] px-3.5 py-2.5">
                  <p className="min-w-0 truncate text-xs font-extrabold text-[var(--color-text)]">
                    {applyRefLookupQuery.data
                      ? t('referral.applyInvitedCode', {
                          name: applyRefLookupQuery.data.referrerName,
                          code: pendingApplyRef,
                        })
                      : t('referral.applyCodePrompt', { code: pendingApplyRef })}
                  </p>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      disabled={applyMutation.isPending}
                      onClick={() => {
                        setApplyError(null)
                        setApplySuccess(null)
                        applyMutation.mutate(pendingApplyRef)
                      }}
                      className="petdesk-pill motion-press bg-[var(--color-primary)] px-3.5 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-[var(--color-primary-hover)] disabled:opacity-50 cursor-pointer"
                    >
                      {applyMutation.isPending ? t('referral.applying') : t('referral.apply')}
                    </button>
                    <button
                      type="button"
                      onClick={clearApplyRefParam}
                      aria-label={t('referral.nudgeDismissAria')}
                      className="motion-press flex h-7 w-7 items-center justify-center rounded-full text-[var(--color-text-muted)] hover:bg-black/5 hover:text-[var(--color-text)] dark:hover:bg-white/10 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                {applyError && (
                  <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-600 dark:bg-red-500/15 dark:text-red-300">
                    {applyError}
                  </p>
                )}
              </div>
            ) : (
              <form onSubmit={handleApplySubmit} className="space-y-2">
                <label
                  htmlFor="referral-code-input"
                  className="block text-xs font-bold text-[var(--color-text)]"
                >
                  {t('referral.haveCodeLabel')}
                </label>
                <div className="flex gap-2">
                  <input
                    id="referral-code-input"
                    type="text"
                    maxLength={24}
                    value={inputCode}
                    onChange={(e) => {
                      setInputCode(e.target.value.toUpperCase())
                      if (applyError) setApplyError(null)
                    }}
                    placeholder={t('referral.enterCodePlaceholder')}
                    className="petdesk-pill min-w-0 flex-1 border border-[var(--color-border)] bg-white px-4 py-2 text-sm font-semibold uppercase tracking-wide text-[var(--color-text)] focus:border-[var(--color-primary)] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={applyMutation.isPending || inputCode.trim().length < 3}
                    className="petdesk-pill motion-press shrink-0 bg-[var(--color-secondary)] px-5 py-2 text-xs font-bold text-white shadow-xs hover:bg-[var(--color-secondary-hover)] disabled:opacity-50 cursor-pointer"
                  >
                    {applyMutation.isPending ? t('referral.applying') : t('referral.apply')}
                  </button>
                </div>
                {applyError && (
                  <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-600 dark:bg-red-500/15 dark:text-red-300">
                    {applyError}
                  </p>
                )}
                {applySuccess && (
                  <p className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">
                    {applySuccess}
                  </p>
                )}
              </form>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
