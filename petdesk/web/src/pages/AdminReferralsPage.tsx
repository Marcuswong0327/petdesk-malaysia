import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  CheckCircle2,
  ChevronRight,
  Download,
  FileText,
  Gift,
  Heart,
  Loader2,
  MessageCircle,
  PawPrint,
  Search,
  ShieldAlert,
  Smartphone,
  Users,
  X,
  XCircle,
} from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { useAuth } from '../contexts/AuthContext'
import { api, type AdminReferrerRow } from '../lib/api'
import { useBodyScrollLock } from '../hooks/useBodyScrollLock'
import { useSheetSwipeToDismiss } from '../hooks/useSheetSwipeToDismiss'
import { AppShell } from '../components/Layout/AppShell'
import { navigateBackOrFallback } from '../lib/navigation'

function StatusPill({ ok, label, optional = false }: { ok: boolean; label: string; optional?: boolean }) {
  if (ok) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
        <CheckCircle2 className="h-3 w-3 shrink-0" />
        {label}
      </span>
    )
  }
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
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

interface DrilldownSheetProps {
  referrer: AdminReferrerRow | null
  onClose: () => void
}

function ReferrerDrilldownSheet({ referrer, onClose }: DrilldownSheetProps) {
  const [closing, setClosing] = useState(false)
  const open = Boolean(referrer)
  useBodyScrollLock(open)

  const { backdropRef, sheetRef } = useSheetSwipeToDismiss({
    open,
    onDismiss: () => {
      setClosing(false)
      onClose()
    },
    disabled: closing,
  })

  const detailQuery = useQuery({
    queryKey: ['admin', 'referrals', 'users', referrer?.referrerId],
    queryFn: () => api.getAdminReferrerUsers(referrer!.referrerId),
    enabled: Boolean(referrer?.referrerId),
  })

  if (!referrer) return null

  const requestClose = () => setClosing(true)
  const users = detailQuery.data?.users ?? []

  return createPortal(
    <div
      ref={backdropRef}
      role="dialog"
      aria-modal="true"
      aria-label={`Referred users for ${referrer.displayName}`}
      className={`fixed inset-0 z-50 flex items-end justify-center overscroll-contain bg-black/50 pt-[max(0.75rem,env(safe-area-inset-top))] sm:items-center sm:p-4 ${
        closing ? 'motion-backdrop-exit' : 'motion-backdrop-enter'
      }`}
      onClick={requestClose}
    >
      <div
        ref={sheetRef}
        className={`flex max-h-full w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:max-h-[88dvh] sm:rounded-3xl ${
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
        <div
          data-sheet-drag-handle
          className="shrink-0 touch-none select-none bg-[var(--color-accent)] px-5 py-4"
        >
          <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-[var(--color-text)]/20 sm:hidden" />
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--color-text-soft)]">
                Referred Users Checklist
              </p>
              <h2 className="truncate font-heading text-lg font-extrabold text-[var(--color-text)]">
                {referrer.displayName}{' '}
                {referrer.referralCode && (
                  <span className="ml-1 rounded-full bg-[var(--color-surface)] px-2.5 py-0.5 text-xs font-extrabold text-[var(--color-primary)]">
                    {referrer.referralCode}
                  </span>
                )}
              </h2>
              <p className="mt-0.5 text-xs font-semibold text-[var(--color-text-soft)]">
                {referrer.signupsCount} signups · {referrer.qualifiedCount} qualified for commission
              </p>
            </div>
            <button
              type="button"
              onClick={requestClose}
              aria-label="Close drill-down"
              className="motion-press flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--color-surface)] text-[var(--color-text)] hover:brightness-95 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:p-5">
          {detailQuery.isLoading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-[var(--color-primary)]" />
            </div>
          ) : detailQuery.isError ? (
            <p className="rounded-xl bg-red-50 px-4 py-3 text-xs font-semibold text-red-600">
              {detailQuery.error instanceof Error
                ? detailQuery.error.message
                : 'Could not load referred users.'}
            </p>
          ) : users.length === 0 ? (
            <div className="rounded-2xl bg-[var(--color-cream-soft)] p-8 text-center">
              <p className="text-sm font-bold text-[var(--color-text)]">No referred signups yet</p>
              <p className="mt-1 text-xs text-[var(--color-text-muted)]">
                Once someone signs up with {referrer.referralCode ?? 'this code'}, their checklist
                will appear here live.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {users.map((u) => (
                <div
                  key={u.id}
                  className="rounded-2xl border border-[var(--color-divider)] bg-[var(--color-bg)] p-3.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[var(--color-text)]">
                        {u.displayName}
                      </p>
                      <p className="truncate text-xs text-[var(--color-text-muted)]">
                        {u.email ?? 'No email'} · Joined{' '}
                        {new Date(u.createdAt).toLocaleDateString()}
                        {u.lastClientEnv ? ` · ${u.lastClientEnv}` : ''}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                        u.isQualified
                          ? 'bg-[var(--color-primary)] text-white'
                          : 'bg-[var(--color-cream-soft)] text-[var(--color-text-soft)]'
                      }`}
                    >
                      {u.isQualified
                        ? 'Qualified ✓ (5/5)'
                        : `${u.completedTasksCount}/5 Tasks`}
                    </span>
                  </div>

                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    <StatusPill ok={u.addedToHomeScreen} label="Home Screen" />
                    <StatusPill ok={u.notificationsOn} label="Push Notifications" />
                    <StatusPill ok={u.createdPet} label="First Pet Profile" />
                    <StatusPill ok={u.sharedPost} label="First Post" />
                    <StatusPill ok={u.commentedPost} label="Commented Post" />
                    <StatusPill ok={u.likedPost} label="Liked Post" />
                  </div>

                  {u.fraudFlags.length > 0 && (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 rounded-xl bg-red-50 px-2.5 py-1.5 dark:bg-red-500/15">
                      <span className="text-[10px] font-extrabold text-red-700 dark:text-red-300">
                        Red Flags:
                      </span>
                      {u.fraudFlags.map((flag) => (
                        <span
                          key={flag}
                          className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-extrabold text-red-700 dark:bg-red-500/25 dark:text-red-200"
                        >
                          {flag === 'SHARED_PUSH_DEVICE' ? (
                            <>
                              <ShieldAlert className="h-3 w-3" />
                              Shared Push Device
                              {u.sharedDeviceUserNames.length > 0
                                ? ` (${u.sharedDeviceUserNames.join(', ')})`
                                : ''}
                            </>
                          ) : (
                            <>
                              <AlertTriangle className="h-3 w-3" />
                              Disposable Email
                            </>
                          )}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}

export function AdminReferralsPage() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const [searchText, setSearchText] = useState('')
  const [onlyWithReferrals, setOnlyWithReferrals] = useState(false)
  const [selectedReferrer, setSelectedReferrer] = useState<AdminReferrerRow | null>(null)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)

  const referralsQuery = useQuery({
    queryKey: ['admin', 'referrals', searchText.trim(), onlyWithReferrals],
    queryFn: () =>
      api.getAdminReferrals({
        q: searchText.trim() || undefined,
        onlyWithReferrals,
        limit: 100,
      }),
    enabled: Boolean(user?.isAdmin),
  })

  if (!user?.isAdmin) {
    return (
      <AppShell>
        <div className="petdesk-card p-8 text-center">
          <h1 className="font-heading text-lg font-extrabold text-[var(--color-text)]">
            Admin Access Required
          </h1>
          <p className="mt-1 text-xs text-[var(--color-text-muted)]">
            Only PetDesk administrators can view referral analytics and commission payouts.
          </p>
          <Link
            to="/profile"
            className="petdesk-pill motion-press mt-4 inline-flex items-center gap-1.5 bg-[var(--color-primary)] px-4 py-2 text-xs font-bold text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Profile
          </Link>
        </div>
      </AppShell>
    )
  }

  const handleExportCsv = async () => {
    setExportError(null)
    setExporting(true)
    try {
      await api.downloadAdminReferralsCsv({
        q: searchText.trim() || undefined,
        onlyWithReferrals,
      })
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Failed to export CSV.')
    } finally {
      setExporting(false)
    }
  }

  const totals = referralsQuery.data?.totals
  const items = referralsQuery.data?.items ?? []

  return (
    <AppShell>
      {/* Header */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => navigateBackOrFallback(navigate, '/profile')}
            aria-label="Go back"
            className="motion-press flex h-9 w-9 items-center justify-center rounded-full bg-[var(--color-surface)] text-[var(--color-text)] shadow-xs hover:text-[var(--color-primary)] cursor-pointer"
          >
            <ArrowLeft className="h-4.5 w-4.5" />
          </button>
          <div>
            <h1 className="font-heading text-xl font-extrabold text-[var(--color-text)]">
              Referrals &amp; Commission Tracker
            </h1>
            <p className="text-xs text-[var(--color-text-muted)]">
              Qualified = All 5 onboarding tasks (Home Screen + Push + First Pet + First Post + Comment &amp; Like)
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={exporting}
          onClick={() => void handleExportCsv()}
          className="petdesk-pill motion-press inline-flex items-center gap-1.5 bg-[var(--color-primary)] px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-[var(--color-primary-hover)] disabled:opacity-60 cursor-pointer"
        >
          {exporting ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Download className="h-3.5 w-3.5" />
          )}
          Export CSV
        </button>
      </div>

      {exportError && (
        <p className="mb-4 rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-600">
          {exportError}
        </p>
      )}

      {/* Top KPI Cards */}
      <div className="mb-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="petdesk-card p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--color-text-muted)]">
            <Users className="h-3.5 w-3.5 text-[var(--color-primary)]" />
            Referred Signups
          </div>
          <p className="mt-1 font-heading text-2xl font-extrabold text-[var(--color-text)]">
            {totals?.totalReferredSignups ?? 0}
          </p>
        </div>
        <div className="petdesk-card p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--color-text-muted)]">
            <Gift className="h-3.5 w-3.5 text-[var(--color-primary)]" />
            Qualified (5/5)
          </div>
          <p className="mt-1 font-heading text-2xl font-extrabold text-[var(--color-primary)]">
            {totals?.totalQualified ?? 0}
          </p>
        </div>
        <div className="petdesk-card p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--color-text-muted)]">
            <Smartphone className="h-3.5 w-3.5 text-[var(--color-secondary-hover)]" />
            Home Screen
          </div>
          <p className="mt-1 font-heading text-2xl font-extrabold text-[var(--color-secondary-hover)]">
            {totals?.totalAddedToHomeScreen ?? 0}
          </p>
        </div>
        <div className="petdesk-card p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--color-text-muted)]">
            <Bell className="h-3.5 w-3.5 text-[var(--color-accent-dark)]" />
            Push Enabled
          </div>
          <p className="mt-1 font-heading text-2xl font-extrabold text-[var(--color-accent-dark)]">
            {totals?.totalNotificationsOn ?? 0}
          </p>
        </div>
      </div>

      {/* Onboarding Task Funnel Breakdown */}
      <div className="mb-4 grid grid-cols-3 gap-2.5">
        <div className="petdesk-card p-3">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--color-text-muted)]">
            <PawPrint className="h-3.5 w-3.5 text-[var(--color-text-soft)]" />
            First Pet Profile
          </div>
          <p className="mt-1 font-heading text-xl font-extrabold text-[var(--color-text)]">
            {totals?.totalCreatedPet ?? 0}
          </p>
        </div>
        <div className="petdesk-card p-3">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--color-text-muted)]">
            <FileText className="h-3.5 w-3.5 text-[var(--color-text-soft)]" />
            Shared First Post
          </div>
          <p className="mt-1 font-heading text-xl font-extrabold text-[var(--color-text)]">
            {totals?.totalSharedPost ?? 0}
          </p>
        </div>
        <div className="petdesk-card p-3">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--color-text-muted)]">
            <Heart className="h-3.5 w-3.5 text-pink-600 dark:text-pink-400" />
            Comment &amp; Like
          </div>
          <p className="mt-1 font-heading text-xl font-extrabold text-pink-700 dark:text-pink-300">
            {totals?.totalCommentedAndLiked ?? 0}
          </p>
        </div>
      </div>

      {/* Filters */}
      <section className="petdesk-card p-4">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Search promoter name, email, or referral code..."
              className="petdesk-pill w-full border border-[var(--color-border)] bg-white py-2 pl-10 pr-4 text-xs font-medium text-[var(--color-text)] focus:border-[var(--color-primary)] focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() => setOnlyWithReferrals((prev) => !prev)}
            className={`petdesk-pill motion-press shrink-0 px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
              onlyWithReferrals
                ? 'bg-[var(--color-secondary)] text-white'
                : 'border border-[var(--color-border)] bg-white text-[var(--color-text-soft)] hover:border-[var(--color-primary)]'
            }`}
          >
            {onlyWithReferrals ? 'Showing Referrers with Signups' : 'Has Signups Only'}
          </button>
        </div>

        {/* Referrer Table / Cards */}
        {referralsQuery.isLoading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-[var(--color-primary)]" />
          </div>
        ) : referralsQuery.isError ? (
          <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-xs font-semibold text-red-600">
            {referralsQuery.error instanceof Error
              ? referralsQuery.error.message
              : 'Failed to load referral stats.'}
          </p>
        ) : items.length === 0 ? (
          <div className="py-12 text-center">
            <p className="font-heading text-sm font-bold text-[var(--color-text)]">
              No referrers found yet
            </p>
            <p className="mt-1 text-xs text-[var(--color-text-muted)]">
              Users appear here once they generate a referral code in Profile Settings or refer
              someone.
            </p>
          </div>
        ) : (
          <div className="mt-4 divide-y divide-[var(--color-divider)]">
            {items.map((row) => (
              <button
                key={row.referrerId}
                type="button"
                onClick={() => setSelectedReferrer(row)}
                className="motion-press flex w-full flex-col gap-2.5 py-3.5 text-left transition hover:bg-[var(--color-cream-soft)]/50 sm:flex-row sm:items-center sm:justify-between sm:rounded-xl sm:px-2 cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-extrabold text-[var(--color-text)]">
                      {row.displayName}
                    </p>
                    {row.referralCode && (
                      <span className="rounded-full bg-[var(--color-primary-soft)] px-2.5 py-0.5 text-[11px] font-extrabold tracking-wide text-[var(--color-primary)]">
                        {row.referralCode}
                      </span>
                    )}
                    {(row.fraudFlags.length > 0 || row.flaggedReferredCount > 0) && (
                      <span
                        title="Soft anti-fraud red flag detected (shared push device or disposable email)"
                        className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-extrabold text-red-700 dark:bg-red-500/20 dark:text-red-300"
                      >
                        <ShieldAlert className="h-3 w-3" />
                        {row.flaggedReferredCount > 0
                          ? `${row.flaggedReferredCount} Flagged`
                          : 'Flagged'}
                      </span>
                    )}
                  </div>
                  {row.email && (
                    <p className="truncate text-xs text-[var(--color-text-muted)]">{row.email}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                  <span className="inline-flex items-center gap-1 rounded-lg bg-[var(--color-cream-soft)] px-2 py-1 text-[var(--color-text)]">
                    <Users className="h-3 w-3 text-[var(--color-text-muted)]" />
                    {row.signupsCount}
                  </span>
                  <span
                    title="Added to Home Screen"
                    className="inline-flex items-center gap-1 rounded-lg bg-[var(--color-secondary-soft)] px-2 py-1 text-[var(--color-secondary-hover)]"
                  >
                    <Smartphone className="h-3 w-3" />
                    {row.addedToHomeScreenCount}
                  </span>
                  <span
                    title="Notifications Enabled"
                    className="inline-flex items-center gap-1 rounded-lg bg-[var(--color-accent-soft)] px-2 py-1 text-[var(--color-accent-dark)]"
                  >
                    <Bell className="h-3 w-3" />
                    {row.notificationsOnCount}
                  </span>
                  <span
                    title="Created First Pet Profile"
                    className="inline-flex items-center gap-1 rounded-lg bg-[var(--color-cream-soft)] px-2 py-1 text-[var(--color-text-soft)]"
                  >
                    <PawPrint className="h-3 w-3" />
                    {row.createdPetCount}
                  </span>
                  <span
                    title="Shared First Post"
                    className="inline-flex items-center gap-1 rounded-lg bg-[var(--color-cream-soft)] px-2 py-1 text-[var(--color-text-soft)]"
                  >
                    <FileText className="h-3 w-3" />
                    {row.sharedPostCount}
                  </span>
                  <span
                    title={`Comment & Like a Post (Commented: ${row.commentedPostCount}, Liked: ${row.likedPostCount})`}
                    className="inline-flex items-center gap-1 rounded-lg bg-pink-50 px-2 py-1 text-pink-700 dark:bg-pink-500/20 dark:text-pink-300"
                  >
                    <MessageCircle className="h-3 w-3" />
                    <Heart className="h-3 w-3" />
                    {row.commentedAndLikedCount}
                  </span>
                  <span
                    title="Qualified for Rewards (All 5 Required)"
                    className="inline-flex items-center gap-1 rounded-lg bg-[var(--color-primary)] px-2.5 py-1 text-white"
                  >
                    <CheckCircle2 className="h-3 w-3" />
                    {row.qualifiedCount} Qualified
                  </span>
                  <ChevronRight className="h-4 w-4 text-[var(--color-text-muted)]" />
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      <ReferrerDrilldownSheet
        key={selectedReferrer?.referrerId ?? 'none'}
        referrer={selectedReferrer}
        onClose={() => setSelectedReferrer(null)}
      />
    </AppShell>
  )
}
