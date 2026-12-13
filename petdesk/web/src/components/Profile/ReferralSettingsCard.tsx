import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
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
  XCircle,
} from 'lucide-react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../../lib/api'
import { buildReferralLink, normalizeReferralCode } from '../../lib/referral'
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
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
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
          : 'bg-red-50 text-red-600'
      }`}
    >
      <XCircle className="h-3 w-3 shrink-0" />
      {label}
    </span>
  )
}

export function ReferralSettingsCard({ hideRewardsLink = false }: { hideRewardsLink?: boolean }) {
  const queryClient = useQueryClient()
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
      setApplySuccess(`Linked! You were referred by ${res.referredBy.displayName}.`)
      setInputCode('')
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['referrals', 'me'] }),
        queryClient.invalidateQueries({ queryKey: ['auth', 'me'] }),
      ])
    },
    onError: (err) => {
      setApplySuccess(null)
      setApplyError(err instanceof Error ? err.message : 'Could not apply referral code.')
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
        title: 'Join me on PetDesk!',
        text: `Track pet care reminders & share pet moments with me on PetDesk. Use my referral code ${myCode}:`,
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
      setApplyError('Please enter a valid referral code.')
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
              Referral Code &amp; Invite Link
            </h2>
            <p className="text-xs text-[var(--color-text-muted)]">
              Share your unique code or short link to invite fellow pet parents
            </p>
          </div>
        </div>
        {!hideRewardsLink && (
          <Link
            to="/rewards?tab=referrals"
            className="petdesk-pill motion-press inline-flex items-center gap-1 bg-[var(--color-primary-soft)] px-3 py-1.5 text-[11px] font-extrabold text-[var(--color-primary)] hover:bg-[var(--color-primary)] hover:text-white"
          >
            Milestones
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
                    Create your unique referral code
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
                    Generates both your personal code and a short invite link you can share anywhere.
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
                  {generateMutation.isPending ? 'Generating...' : 'Generate Referral Code'}
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {/* Box 1: Referral Code */}
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--color-divider)] bg-white px-3.5 py-2.5">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-[var(--color-text-muted)]">
                      <Ticket className="h-3 w-3 text-[var(--color-primary)]" />
                      Your Referral Code
                    </p>
                    <p className="truncate font-heading text-base font-extrabold tracking-wider text-[var(--color-text)]">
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
                    {copiedTarget === 'code' ? 'Copied' : 'Copy'}
                  </button>
                </div>

                {/* Box 2: Shortform Referral Link */}
                {myLink && (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--color-divider)] bg-white px-3.5 py-2.5">
                    <div className="min-w-0">
                      <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-[var(--color-text-muted)]">
                        <Link2 className="h-3 w-3 text-[var(--color-secondary-hover)]" />
                        Your Referral Link
                      </p>
                      <p className="truncate text-xs font-semibold text-[var(--color-text-soft)]">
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
                        {copiedTarget === 'link' ? 'Copied' : 'Copy'}
                      </button>
                      {canShare && (
                        <button
                          type="button"
                          onClick={() => void handleNativeShare()}
                          aria-label="Share referral link"
                          className="petdesk-pill motion-press inline-flex items-center justify-center bg-[var(--color-primary)] p-2 text-white shadow-xs hover:bg-[var(--color-primary-hover)] cursor-pointer"
                        >
                          <Share2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Quick Personal Referral Stats */}
                {data && (
                  <div className="grid grid-cols-2 gap-2 pt-0.5 text-center sm:grid-cols-4">
                    <div className="rounded-xl bg-white/75 px-2 py-2">
                      <p className="font-heading text-sm font-extrabold text-[var(--color-text)]">
                        {data.stats.signupsCount}
                      </p>
                      <p className="text-[10px] font-semibold text-[var(--color-text-muted)]">
                        Signups
                      </p>
                    </div>
                    <div className="rounded-xl bg-white/75 px-2 py-2">
                      <p className="font-heading text-sm font-extrabold text-[var(--color-secondary-hover)]">
                        {data.stats.addedToHomeScreenCount}
                      </p>
                      <p className="text-[10px] font-semibold text-[var(--color-text-muted)]">
                        Home Screen
                      </p>
                    </div>
                    <div className="rounded-xl bg-white/75 px-2 py-2">
                      <p className="font-heading text-sm font-extrabold text-[var(--color-accent-dark)]">
                        {data.stats.notificationsOnCount}
                      </p>
                      <p className="text-[10px] font-semibold text-[var(--color-text-muted)]">
                        Notifications
                      </p>
                    </div>
                    <div className="rounded-xl bg-white/75 px-2 py-2">
                      <p className="font-heading text-sm font-extrabold text-[var(--color-primary)]">
                        {data.stats.qualifiedCount}
                      </p>
                      <p className="text-[10px] font-semibold text-[var(--color-text-muted)]">
                        Qualified
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {generateMutation.isError && (
              <p className="mt-2 text-xs font-semibold text-red-600">
                {generateMutation.error instanceof Error
                  ? generateMutation.error.message
                  : 'Failed to generate referral code.'}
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
                    My Referred Users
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
                  aria-label="Refresh referred users progress"
                  className="petdesk-pill motion-press inline-flex shrink-0 items-center gap-1 border border-[var(--color-border)] bg-white px-2.5 py-1 text-[11px] font-bold text-[var(--color-text-soft)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)] disabled:opacity-60 cursor-pointer"
                >
                  <RefreshCw
                    className={`h-3 w-3 ${isRefreshingTracker ? 'animate-spin' : ''}`}
                  />
                  Refresh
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
                        : 'Could not load your referred users.'}
                    </p>
                  ) : referredUsers.length === 0 ? (
                    <div className="rounded-xl bg-[var(--color-surface)] px-4 py-5 text-center">
                      <p className="text-xs font-bold text-[var(--color-text)]">
                        No referred users yet
                      </p>
                      <p className="mt-0.5 text-[11px] text-[var(--color-text-muted)]">
                        Share your referral code or link above. People who sign up with it will
                        appear here so you can check their progress anytime.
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
                                  Signed up{' '}
                                  {new Date(
                                    referredUser.referredAt ?? referredUser.createdAt,
                                  ).toLocaleDateString()}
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
                              {referredUser.isQualified ? 'Qualified ✓' : 'In Progress'}
                            </span>
                          </div>

                          <div className="mt-2 flex flex-wrap gap-1.5">
                            <ReferredStatusPill ok label="Signed Up" />
                            <ReferredStatusPill
                              ok={referredUser.addedToHomeScreen}
                              label="Home Screen"
                            />
                            <ReferredStatusPill
                              ok={referredUser.notificationsOn}
                              label="Notifications"
                            />
                            <ReferredStatusPill
                              ok={referredUser.createdPet}
                              label="Created Pet"
                            />
                            <ReferredStatusPill
                              ok={referredUser.postedPhotoWithCaption}
                              label="Photo + Caption"
                            />
                            <ReferredStatusPill
                              ok={referredUser.likedPost}
                              label="Liked Post"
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
                  Referred by{' '}
                  <strong className="font-extrabold">{data.referredBy.displayName}</strong> (
                  <span className="font-extrabold">{data.referredBy.referralCode}</span>)
                </span>
              </div>
            ) : data?.canApplyReferral ? (
              <form onSubmit={handleApplySubmit} className="space-y-2">
                <label
                  htmlFor="referral-code-input"
                  className="block text-xs font-bold text-[var(--color-text)]"
                >
                  Have a referral code?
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
                    placeholder="Enter code (e.g. SARAH100)"
                    className="petdesk-pill min-w-0 flex-1 border border-[var(--color-border)] bg-white px-4 py-2 text-sm font-semibold uppercase tracking-wide text-[var(--color-text)] focus:border-[var(--color-primary)] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={applyMutation.isPending || inputCode.trim().length < 3}
                    className="petdesk-pill motion-press shrink-0 bg-[var(--color-secondary)] px-5 py-2 text-xs font-bold text-white shadow-xs hover:bg-[var(--color-secondary-hover)] disabled:opacity-50 cursor-pointer"
                  >
                    {applyMutation.isPending ? 'Applying...' : 'Apply'}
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
            ) : (
              <p className="rounded-xl bg-[var(--color-cream-soft)] px-3.5 py-2.5 text-xs font-medium text-[var(--color-text-muted)]">
                Referral codes can only be applied to new accounts within 24 hours of sign-up.
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
