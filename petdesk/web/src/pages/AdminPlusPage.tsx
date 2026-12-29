import { useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { Navigate } from 'react-router-dom'
import {
  Check,
  CheckCircle2,
  Clock,
  Loader2,
  Receipt,
  RotateCcw,
  Search,
  Sparkles,
  Users,
  X,
  XCircle,
} from 'lucide-react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  api,
  type AdminPaymentRequestItem,
  type AdminPlusUserItem,
  type BillingInterval,
  type PaymentRequestStatus,
} from '../lib/api'
import { useAuth } from '../contexts/AuthContext'
import { useToast } from '../contexts/ToastContext'
import { useBodyScrollLock } from '../hooks/useBodyScrollLock'
import { AppShell } from '../components/Layout/AppShell'
import { Avatar } from '../components/Common/Avatar'

function formatShortDate(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat('en-MY', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

function formatDateTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat('en-MY', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date)
}

function formatRm(cents: number): string {
  return `RM ${(cents / 100).toLocaleString('en-MY', {
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`
}

export function AdminPlusPage() {
  const { user } = useAuth()
  const { showToast } = useToast()
  const queryClient = useQueryClient()

  const [activeTab, setActiveTab] = useState<'approvals' | 'users'>('approvals')
  const [requestStatusFilter, setRequestStatusFilter] = useState<'ALL' | PaymentRequestStatus>(
    'PENDING',
  )
  const [searchInput, setSearchInput] = useState('')
  const [submittedQuery, setSubmittedQuery] = useState('')
  const [userFilter, setUserFilter] = useState<'all' | 'plus'>('all')
  const [includeBonusWeek, setIncludeBonusWeek] = useState(false)
  const [confirmRevokeId, setConfirmRevokeId] = useState<string | null>(null)
  const [rejectingId, setRejectingId] = useState<string | null>(null)
  const [rejectNote, setRejectNote] = useState('')
  const [pendingActionKey, setPendingActionKey] = useState<string | null>(null)
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null)

  useBodyScrollLock(Boolean(lightboxUrl))

  const requestsQuery = useQuery({
    queryKey: ['admin', 'plus', 'requests', requestStatusFilter],
    queryFn: () =>
      api.getAdminPlusPaymentRequests({
        status: requestStatusFilter,
        limit: 40,
      }),
    enabled: Boolean(user?.isAdmin),
    staleTime: 10_000,
  })

  const usersQuery = useQuery({
    queryKey: ['admin', 'plus', 'users', submittedQuery, userFilter],
    queryFn: () =>
      api.getAdminPlusUsers({
        q: submittedQuery || undefined,
        filter: userFilter,
        limit: 40,
      }),
    enabled: Boolean(user?.isAdmin) && activeTab === 'users',
    staleTime: 10_000,
  })

  const approveMutation = useMutation({
    mutationFn: (vars: { req: AdminPaymentRequestItem; bonusDays: number }) =>
      api.approveAdminPlusPaymentRequest(vars.req.id, { bonusDays: vars.bonusDays }),
    onMutate: (vars) => {
      setPendingActionKey(`approve:${vars.req.id}`)
      setRejectingId(null)
    },
    onSuccess: (res, vars) => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'plus'] })
      if (vars.req.user.id === user?.id) {
        void queryClient.invalidateQueries({ queryKey: ['auth', 'me'] })
        void queryClient.invalidateQueries({ queryKey: ['billing', 'me'] })
      }
      const label = vars.req.interval === 'YEARLY' ? '1 year' : '30 days'
      const bonusNote = vars.bonusDays > 0 ? ` (+${vars.bonusDays}d bonus)` : ''
      showToast({
        message: `Approved & granted ${label}${bonusNote} Plus to ${res.user.displayName}.`,
        tone: 'success',
      })
    },
    onError: (err) => {
      showToast(err instanceof Error ? err.message : 'Could not approve payment.')
    },
    onSettled: () => {
      setPendingActionKey(null)
    },
  })

  const rejectMutation = useMutation({
    mutationFn: (vars: { requestId: string; adminNote: string }) =>
      api.rejectAdminPlusPaymentRequest(vars.requestId, {
        adminNote: vars.adminNote.trim() || null,
      }),
    onMutate: (vars) => {
      setPendingActionKey(`reject:${vars.requestId}`)
    },
    onSuccess: () => {
      setRejectingId(null)
      setRejectNote('')
      void queryClient.invalidateQueries({ queryKey: ['admin', 'plus'] })
      showToast({ message: 'Payment request rejected.', tone: 'success' })
    },
    onError: (err) => {
      showToast(err instanceof Error ? err.message : 'Could not reject request.')
    },
    onSettled: () => {
      setPendingActionKey(null)
    },
  })

  const grantMutation = useMutation({
    mutationFn: (vars: {
      target: AdminPlusUserItem
      interval: BillingInterval
      bonusDays: number
    }) =>
      api.grantAdminPlus(vars.target.id, {
        interval: vars.interval,
        bonusDays: vars.bonusDays,
      }),
    onMutate: (vars) => {
      setPendingActionKey(`${vars.target.id}:${vars.interval}`)
      setConfirmRevokeId(null)
    },
    onSuccess: (res, vars) => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'plus'] })
      if (vars.target.id === user?.id) {
        void queryClient.invalidateQueries({ queryKey: ['auth', 'me'] })
        void queryClient.invalidateQueries({ queryKey: ['billing', 'me'] })
      }
      const label = vars.interval === 'YEARLY' ? '1 year' : '30 days'
      const bonusNote = vars.bonusDays > 0 ? ` (+${vars.bonusDays}d bonus)` : ''
      showToast({
        message: `Granted ${label}${bonusNote} Plus to ${res.user.displayName}.`,
        tone: 'success',
      })
    },
    onError: (err) => {
      showToast(err instanceof Error ? err.message : 'Could not grant Plus.')
    },
    onSettled: () => {
      setPendingActionKey(null)
    },
  })

  const revokeMutation = useMutation({
    mutationFn: (target: AdminPlusUserItem) => api.revokeAdminPlus(target.id),
    onMutate: (target) => {
      setPendingActionKey(`${target.id}:REVOKE`)
    },
    onSuccess: (res, target) => {
      setConfirmRevokeId(null)
      void queryClient.invalidateQueries({ queryKey: ['admin', 'plus'] })
      if (target.id === user?.id) {
        void queryClient.invalidateQueries({ queryKey: ['auth', 'me'] })
        void queryClient.invalidateQueries({ queryKey: ['billing', 'me'] })
      }
      showToast({
        message: `Revoked Plus from ${res.user.displayName}.`,
        tone: 'success',
      })
    },
    onError: (err) => {
      showToast(err instanceof Error ? err.message : 'Could not revoke Plus.')
    },
    onSettled: () => {
      setPendingActionKey(null)
    },
  })

  if (user && !user.isAdmin) {
    return <Navigate to="/feed" replace />
  }

  const handleSearchSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setSubmittedQuery(searchInput.trim())
  }

  const requestItems = requestsQuery.data?.items ?? []
  const pendingCount = requestsQuery.data?.pendingCount ?? 0
  const userItems = usersQuery.data?.items ?? []
  const activePlusCount = usersQuery.data?.activePlusCount ?? 0
  const bonusDays = includeBonusWeek ? 7 : 0

  return (
    <AppShell>
      <div className="space-y-4 pb-6">
        {/* Header & Tabs */}
        <header className="petdesk-card p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#F5842B] to-[#E56817] text-[#ffffff] shadow-xs">
                <Sparkles className="h-5 w-5" />
              </span>
              <h1 className="font-heading text-xl font-extrabold text-[var(--color-text)]">
                Plus Admin
              </h1>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--color-text-soft)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeBonusWeek}
                onChange={(e) => setIncludeBonusWeek(e.target.checked)}
                className="h-4 w-4 rounded accent-[var(--color-primary)]"
              />
              Add +7 bonus days
            </label>
          </div>

          {/* Primary Tab Switcher */}
          <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-full bg-[var(--color-cream-soft)] p-1">
            <button
              type="button"
              onClick={() => setActiveTab('approvals')}
              className={`motion-press petdesk-pill inline-flex items-center justify-center gap-1.5 py-2 text-xs font-extrabold cursor-pointer ${
                activeTab === 'approvals'
                  ? 'bg-[var(--color-surface)] text-[var(--color-text)] shadow-2xs'
                  : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
              }`}
            >
              <Receipt className="h-3.5 w-3.5" />
              <span>Pending Approvals</span>
              {pendingCount > 0 && (
                <span className="rounded-full bg-[var(--color-primary)] px-1.5 py-0.2 text-[10px] font-extrabold text-[#ffffff]">
                  {pendingCount > 99 ? '99+' : pendingCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('users')}
              className={`motion-press petdesk-pill inline-flex items-center justify-center gap-1.5 py-2 text-xs font-extrabold cursor-pointer ${
                activeTab === 'users'
                  ? 'bg-[var(--color-surface)] text-[var(--color-text)] shadow-2xs'
                  : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              <span>All Users</span>
              {activePlusCount > 0 && (
                <span className="rounded-full bg-emerald-100 px-1.5 py-0.2 text-[10px] font-extrabold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                  {activePlusCount}
                </span>
              )}
            </button>
          </div>

          {activeTab === 'approvals' ? (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {(['PENDING', 'APPROVED', 'REJECTED', 'ALL'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setRequestStatusFilter(st)}
                  className={`motion-press petdesk-pill px-3 py-1 text-xs font-bold cursor-pointer ${
                    requestStatusFilter === st
                      ? 'bg-[var(--color-secondary)] text-[#ffffff] shadow-2xs'
                      : 'border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-soft)] hover:border-[var(--color-primary)]'
                  }`}
                >
                  {st === 'PENDING'
                    ? 'Pending'
                    : st === 'APPROVED'
                      ? 'Approved'
                      : st === 'REJECTED'
                        ? 'Rejected'
                        : 'All'}
                </button>
              ))}
            </div>
          ) : (
            <>
              <form onSubmit={handleSearchSubmit} className="mt-3 flex gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]" />
                  <input
                    type="search"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Search by email, name, code, or user ID..."
                    className="petdesk-pill w-full border border-[var(--color-border)] bg-[var(--color-bg)] py-2.5 pl-10 pr-9 text-sm text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-primary)] focus:outline-none"
                  />
                  {searchInput && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchInput('')
                        setSubmittedQuery('')
                      }}
                      aria-label="Clear search"
                      className="motion-press absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <button
                  type="submit"
                  className="petdesk-pill motion-press shrink-0 bg-[var(--color-primary)] px-4 py-2.5 text-xs font-bold text-[#ffffff] hover:bg-[var(--color-primary-hover)] cursor-pointer"
                >
                  Search
                </button>
              </form>

              <div className="mt-2.5 inline-flex rounded-full bg-[var(--color-cream-soft)] p-1">
                <button
                  type="button"
                  onClick={() => setUserFilter('all')}
                  className={`motion-press rounded-full px-3.5 py-1 text-xs font-bold cursor-pointer ${
                    userFilter === 'all'
                      ? 'bg-[var(--color-surface)] text-[var(--color-text)] shadow-2xs'
                      : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                  }`}
                >
                  All users
                </button>
                <button
                  type="button"
                  onClick={() => setUserFilter('plus')}
                  className={`motion-press rounded-full px-3.5 py-1 text-xs font-bold cursor-pointer ${
                    userFilter === 'plus'
                      ? 'bg-[var(--color-surface)] text-[var(--color-text)] shadow-2xs'
                      : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                  }`}
                >
                  Active Plus
                </button>
              </div>
            </>
          )}
        </header>

        {/* TAB 1: PENDING APPROVALS */}
        {activeTab === 'approvals' ? (
          requestsQuery.isLoading ? (
            <div className="flex justify-center py-14">
              <Loader2 className="h-6 w-6 animate-spin text-[var(--color-primary)]" />
            </div>
          ) : requestsQuery.isError ? (
            <div className="petdesk-card p-6 text-center text-xs font-semibold text-red-600 dark:text-red-300">
              {requestsQuery.error instanceof Error
                ? requestsQuery.error.message
                : 'Could not load payment requests.'}
            </div>
          ) : requestItems.length === 0 ? (
            <div className="petdesk-card p-8 text-center">
              <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-500" />
              <p className="mt-2 font-heading text-sm font-bold text-[var(--color-text)]">
                {requestStatusFilter === 'PENDING'
                  ? 'No pending receipts'
                  : 'No payment requests'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {requestItems.map((req) => {
                const isApproving = pendingActionKey === `approve:${req.id}`
                const isRejecting = pendingActionKey === `reject:${req.id}`
                const isBusy = isApproving || isRejecting

                return (
                  <article key={req.id} className="petdesk-card p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3">
                        <Avatar
                          name={req.user.displayName}
                          src={req.user.avatarUrl}
                          size="md"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate font-heading text-sm font-extrabold text-[var(--color-text)]">
                              {req.user.displayName}
                            </p>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                                req.status === 'APPROVED'
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                                  : req.status === 'REJECTED'
                                    ? 'bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300'
                                    : 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                              }`}
                            >
                              {req.status === 'APPROVED'
                                ? 'Approved'
                                : req.status === 'REJECTED'
                                  ? 'Rejected'
                                  : 'Pending'}
                            </span>
                          </div>

                          <div className="mt-0.5 flex flex-wrap gap-x-2.5 gap-y-0.5 text-xs text-[var(--color-text-muted)]">
                            {req.user.email && <span className="truncate">{req.user.email}</span>}
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3 w-3" />
                              {formatDateTime(req.createdAt)}
                            </span>
                          </div>

                          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
                            <span className="rounded-full bg-[var(--color-primary-soft)] px-2.5 py-0.5 font-extrabold text-[var(--color-primary)]">
                              {req.interval === 'YEARLY' ? 'Yearly Pass' : 'Monthly Pass'}{' '}
                              ({formatRm(req.amountCents)})
                            </span>
                            {req.user.isPlus && req.user.planExpiresAt && (
                              <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                                Active until {formatShortDate(req.user.planExpiresAt)}
                              </span>
                            )}
                          </div>

                          {req.adminNote && (
                            <p className="mt-1.5 text-xs text-[var(--color-text-soft)]">
                              Note: {req.adminNote}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Clickable Receipt Thumbnail */}
                      <button
                        type="button"
                        onClick={() => setLightboxUrl(req.receiptUrl)}
                        className="motion-press shrink-0 overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-cream-soft)] shadow-2xs cursor-zoom-in"
                      >
                        <img
                          src={req.receiptUrl}
                          alt="Payment receipt"
                          className="h-20 w-20 object-cover"
                        />
                      </button>
                    </div>

                    {/* Pending Approve / Reject Controls */}
                    {req.status === 'PENDING' && (
                      <div className="mt-3 border-t border-[var(--color-divider)] pt-3">
                        {rejectingId === req.id ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              maxLength={200}
                              value={rejectNote}
                              onChange={(e) => setRejectNote(e.target.value)}
                              placeholder="Reason (optional, e.g. wrong amount)"
                              className="petdesk-pill min-w-0 flex-1 border border-[var(--color-border)] bg-[var(--color-bg)] px-3.5 py-1.5 text-xs text-[var(--color-text)] focus:border-red-400 focus:outline-none"
                            />
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                rejectMutation.mutate({
                                  requestId: req.id,
                                  adminNote: rejectNote,
                                })
                              }
                              className="petdesk-pill motion-press inline-flex items-center gap-1 bg-red-600 px-3.5 py-1.5 text-xs font-bold text-[#ffffff] hover:bg-red-700 disabled:opacity-60 cursor-pointer"
                            >
                              {isRejecting && <Loader2 className="h-3 w-3 animate-spin" />}
                              Confirm reject
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setRejectingId(null)
                                setRejectNote('')
                              }}
                              className="petdesk-pill motion-press px-2.5 py-1.5 text-xs font-bold text-[var(--color-text-muted)] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                approveMutation.mutate({
                                  req,
                                  bonusDays,
                                })
                              }
                              className="petdesk-pill motion-press inline-flex items-center gap-1.5 bg-gradient-to-r from-[#F5842B] to-[#E56817] px-4 py-2 text-xs font-extrabold text-[#ffffff] shadow-2xs hover:brightness-105 disabled:opacity-60 cursor-pointer"
                            >
                              {isApproving ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Check className="h-3.5 w-3.5" />
                              )}
                              Approve &amp; Grant{' '}
                              {req.interval === 'YEARLY' ? '1y' : '30d'}
                              {bonusDays > 0 ? ` +${bonusDays}d` : ''}
                            </button>

                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setRejectingId(req.id)
                                setRejectNote('')
                              }}
                              className="petdesk-pill motion-press ml-auto inline-flex items-center gap-1 border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-600 hover:bg-red-100 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300 dark:hover:bg-red-500/25 cursor-pointer"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Reject
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </article>
                )
              })}
            </div>
          )
        ) : /* TAB 2: ALL USERS */ usersQuery.isLoading ? (
          <div className="flex justify-center py-14">
            <Loader2 className="h-6 w-6 animate-spin text-[var(--color-primary)]" />
          </div>
        ) : usersQuery.isError ? (
          <div className="petdesk-card p-6 text-center text-xs font-semibold text-red-600 dark:text-red-300">
            {usersQuery.error instanceof Error
              ? usersQuery.error.message
              : 'Could not load users.'}
          </div>
        ) : userItems.length === 0 ? (
          <div className="petdesk-card p-8 text-center">
            <p className="font-heading text-sm font-bold text-[var(--color-text)]">
              No users found
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {userItems.map((item) => {
              const isGrantingMonthly = pendingActionKey === `${item.id}:MONTHLY`
              const isGrantingYearly = pendingActionKey === `${item.id}:YEARLY`
              const isRevoking = pendingActionKey === `${item.id}:REVOKE`
              const isBusy = isGrantingMonthly || isGrantingYearly || isRevoking

              return (
                <article key={item.id} className="petdesk-card p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar name={item.displayName} src={item.avatarUrl} size="md" />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate font-heading text-sm font-extrabold text-[var(--color-text)]">
                            {item.displayName}
                          </p>
                          {item.isPlus ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                              <Sparkles className="h-2.5 w-2.5" />
                              Plus
                              {item.planInterval
                                ? ` (${item.planInterval === 'YEARLY' ? 'Yearly' : 'Monthly'})`
                                : ''}
                            </span>
                          ) : (
                            <span className="rounded-full bg-[var(--color-cream-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--color-text-muted)]">
                              Free
                            </span>
                          )}
                        </div>

                        <div className="mt-0.5 flex flex-wrap gap-x-2.5 gap-y-0.5 text-xs text-[var(--color-text-muted)]">
                          {item.email && <span className="truncate">{item.email}</span>}
                          {item.referralCode && <span>Code: {item.referralCode}</span>}
                        </div>

                        {item.isPlus && (
                          <p className="mt-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                            {item.planExpiresAt
                              ? `Valid until ${formatShortDate(item.planExpiresAt)} (${item.daysRemaining ?? 0}d left)`
                              : 'Lifetime Plus'}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* 1-Tap Manual Grant / Revoke */}
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--color-divider)] pt-3">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        grantMutation.mutate({
                          target: item,
                          interval: 'YEARLY',
                          bonusDays,
                        })
                      }
                      className="petdesk-pill motion-press inline-flex items-center gap-1.5 bg-gradient-to-r from-[#F5842B] to-[#E56817] px-3.5 py-2 text-xs font-extrabold text-[#ffffff] shadow-2xs hover:brightness-105 disabled:opacity-60 cursor-pointer"
                    >
                      {isGrantingYearly ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5" />
                      )}
                      {item.isPlus ? 'Extend +1y' : 'Grant 1y (RM 79)'}
                      {bonusDays > 0 ? ` +${bonusDays}d` : ''}
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        grantMutation.mutate({
                          target: item,
                          interval: 'MONTHLY',
                          bonusDays,
                        })
                      }
                      className="petdesk-pill motion-press inline-flex items-center gap-1.5 bg-[var(--color-secondary)] px-3.5 py-2 text-xs font-extrabold text-[#ffffff] shadow-2xs hover:bg-[var(--color-secondary-hover)] disabled:opacity-60 cursor-pointer"
                    >
                      {isGrantingMonthly && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      {item.isPlus ? 'Extend +30d' : 'Grant 30d (RM 9.90)'}
                      {bonusDays > 0 ? ` +${bonusDays}d` : ''}
                    </button>

                    {item.isPlus &&
                      (confirmRevokeId === item.id ? (
                        <div className="ml-auto flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => revokeMutation.mutate(item)}
                            className="petdesk-pill motion-press inline-flex items-center gap-1 bg-red-600 px-3 py-1.5 text-xs font-bold text-[#ffffff] hover:bg-red-700 disabled:opacity-60 cursor-pointer"
                          >
                            {isRevoking && <Loader2 className="h-3 w-3 animate-spin" />}
                            Confirm revoke
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmRevokeId(null)}
                            className="petdesk-pill motion-press px-2.5 py-1.5 text-xs font-bold text-[var(--color-text-muted)] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmRevokeId(item.id)}
                          className="petdesk-pill motion-press ml-auto inline-flex items-center gap-1 border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-600 hover:bg-red-100 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300 dark:hover:bg-red-500/25 cursor-pointer"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Revoke
                        </button>
                      ))}
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </div>

      {/* Receipt Lightbox */}
      {lightboxUrl &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Receipt preview"
            className="motion-backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
            onClick={() => setLightboxUrl(null)}
          >
            <button
              type="button"
              onClick={() => setLightboxUrl(null)}
              aria-label="Close receipt preview"
              className="motion-press absolute right-4 top-4 rounded-full bg-white/15 p-2 text-[#ffffff] hover:bg-white/25 cursor-pointer"
            >
              <X className="h-6 w-6" />
            </button>
            <img
              src={lightboxUrl}
              alt="Payment receipt"
              className="motion-modal-enter max-h-[88dvh] max-w-[94vw] rounded-2xl object-contain"
              onClick={(e) => e.stopPropagation()}
            />
          </div>,
          document.body,
        )}
    </AppShell>
  )
}
