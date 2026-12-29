import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Gift,
  Loader2,
  Package,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Truck,
  XCircle,
} from 'lucide-react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../contexts/AuthContext'
import { useToast } from '../contexts/ToastContext'
import {
  api,
  type AdminRedemptionRow,
  type AdminRewardCatalogItem,
  type FraudFlagCode,
  type RedemptionStatus,
  type RewardCategory,
} from '../lib/api'
import { AppShell } from '../components/Layout/AppShell'
import { RewardItemVisual } from '../components/Rewards/RewardItemVisual'
import { navigateBackOrFallback } from '../lib/navigation'

function FraudBadge({
  flag,
  sharedNames,
}: {
  flag: FraudFlagCode
  sharedNames?: string[]
}) {
  if (flag === 'SHARED_PUSH_DEVICE') {
    const detail =
      sharedNames && sharedNames.length > 0 ? ` (shared with ${sharedNames.join(', ')})` : ''
    return (
      <span
        title={`Same PushDevice token seen on multiple accounts${detail}`}
        className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-[10px] font-extrabold text-red-700 dark:bg-red-500/20 dark:text-red-300"
      >
        <ShieldAlert className="h-3 w-3 shrink-0" />
        Shared Push Device{detail}
      </span>
    )
  }
  return (
    <span
      title="Email domain matches known disposable/temporary mail provider"
      className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-[10px] font-extrabold text-red-700 dark:bg-red-500/20 dark:text-red-300"
    >
      <AlertTriangle className="h-3 w-3 shrink-0" />
      Disposable Email
    </span>
  )
}

function RedemptionCard({
  row,
  onReview,
  isReviewing,
}: {
  row: AdminRedemptionRow
  onReview: (
    id: string,
    payload: {
      status: Exclude<RedemptionStatus, 'PENDING'>
      trackingNumber?: string | null
      adminNote?: string | null
    },
  ) => void
  isReviewing: boolean
}) {
  const [tracking, setTracking] = useState(row.trackingNumber ?? '')
  const [note, setNote] = useState(row.adminNote ?? '')

  const hasFraudFlags = row.user.fraudFlags.length > 0

  return (
    <article
      className={`rounded-2xl border p-4 ${
        hasFraudFlags
          ? 'border-red-300 bg-red-50/40 dark:border-red-500/40 dark:bg-red-500/10'
          : 'border-[var(--color-divider)] bg-[var(--color-bg)]'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-[var(--color-primary-soft)] px-2.5 py-0.5 font-heading text-xs font-extrabold text-[var(--color-primary)]">
              {row.code}
            </span>
            <p className="text-sm font-extrabold text-[var(--color-text)]">{row.item.title}</p>
            <span className="text-xs font-bold text-[var(--color-text-muted)]">
              ({row.pointsSpent} pts, RM {row.rmValue.toFixed(2)})
            </span>
          </div>
          <div className="mt-1 flex flex-wrap gap-x-2.5 gap-y-0.5 text-xs text-[var(--color-text-soft)]">
            <strong className="text-[var(--color-text)]">{row.user.displayName}</strong>
            {row.user.email && <span>{row.user.email}</span>}
            {row.user.referralCode && <span>Code: {row.user.referralCode}</span>}
            <span>{new Date(row.createdAt).toLocaleString()}</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {row.item.shopeeReferenceUrl && (
            <a
              href={row.item.shopeeReferenceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="petdesk-pill motion-press inline-flex items-center gap-1 border border-[var(--color-border)] bg-white px-2.5 py-1 text-[11px] font-bold text-[var(--color-primary)] hover:border-[var(--color-primary)]"
            >
              Shopee Link
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
              row.status === 'SHIPPED'
                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                : row.status === 'APPROVED'
                  ? 'bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-300'
                  : row.status === 'REJECTED'
                    ? 'bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300'
                    : 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
            }`}
          >
            {row.status}
          </span>
        </div>
      </div>

      {/* Soft Anti-Fraud Red Flags */}
      {hasFraudFlags && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 rounded-xl bg-red-100/70 px-3 py-2 dark:bg-red-500/15">
          <span className="text-[11px] font-extrabold text-red-800 dark:text-red-300">
            Red Flags:
          </span>
          {row.user.fraudFlags.map((flag) => (
            <FraudBadge
              key={flag}
              flag={flag}
              sharedNames={
                flag === 'SHARED_PUSH_DEVICE' ? row.user.sharedDeviceUserNames : undefined
              }
            />
          ))}
        </div>
      )}

      {/* Action Controls for PENDING / APPROVED */}
      {(row.status === 'PENDING' || row.status === 'APPROVED') && (
        <div className="mt-3 space-y-2.5 border-t border-[var(--color-divider)] pt-3">
          <div className="grid gap-2 sm:grid-cols-2">
            <input
              type="text"
              value={tracking}
              onChange={(e) => setTracking(e.target.value)}
              placeholder="Shopee tracking # or TnG PIN ref (optional)"
              className="petdesk-pill border border-[var(--color-border)] bg-white px-3.5 py-1.5 text-xs text-[var(--color-text)] focus:border-[var(--color-primary)] focus:outline-none"
            />
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Admin note (e.g. Verified on WhatsApp / Reason if rejected)"
              className="petdesk-pill border border-[var(--color-border)] bg-white px-3.5 py-1.5 text-xs text-[var(--color-text)] focus:border-[var(--color-primary)] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {row.status === 'PENDING' && (
              <button
                type="button"
                disabled={isReviewing}
                onClick={() =>
                  onReview(row.id, {
                    status: 'APPROVED',
                    adminNote: note.trim() || null,
                  })
                }
                className="petdesk-pill motion-press inline-flex items-center gap-1 bg-sky-600 px-3.5 py-1.5 text-xs font-extrabold text-white hover:bg-sky-700 disabled:opacity-60 cursor-pointer"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Approve
              </button>
            )}
            <button
              type="button"
              disabled={isReviewing}
              onClick={() =>
                onReview(row.id, {
                  status: 'SHIPPED',
                  trackingNumber: tracking.trim() || null,
                  adminNote: note.trim() || null,
                })
              }
              className="petdesk-pill motion-press inline-flex items-center gap-1 bg-emerald-600 px-3.5 py-1.5 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
            >
              <Truck className="h-3.5 w-3.5" />
              Mark Shipped / Sent
            </button>
            <button
              type="button"
              disabled={isReviewing}
              onClick={() =>
                onReview(row.id, {
                  status: 'REJECTED',
                  adminNote: note.trim() || 'Rejected after review',
                })
              }
              className="petdesk-pill motion-press inline-flex items-center gap-1 border border-red-200 bg-red-50 px-3.5 py-1.5 text-xs font-extrabold text-red-700 hover:bg-red-100 disabled:opacity-60 dark:border-red-500/35 dark:bg-red-500/15 dark:text-red-300 dark:hover:bg-red-500/25 cursor-pointer"
            >
              <XCircle className="h-3.5 w-3.5" />
              Reject &amp; Refund {row.pointsSpent} pts
            </button>
          </div>
        </div>
      )}

      {(row.status === 'SHIPPED' || row.status === 'REJECTED') &&
        (row.trackingNumber || row.adminNote) && (
          <div className="mt-2.5 border-t border-[var(--color-divider)] pt-2 text-xs text-[var(--color-text-soft)]">
            {row.trackingNumber && (
              <p>
                Tracking / Ref: <strong className="text-[var(--color-text)]">{row.trackingNumber}</strong>
              </p>
            )}
            {row.adminNote && <p>Note: {row.adminNote}</p>}
          </div>
        )}
    </article>
  )
}

function CatalogItemEditor({
  item,
  onSave,
  isSaving,
}: {
  item: AdminRewardCatalogItem
  onSave: (
    itemId: string,
    payload: {
      pointsCost: number
      monthlyCap: number
      stockRemaining: number
      isActive: boolean
      shopeeReferenceUrl: string | null
    },
  ) => void
  isSaving: boolean
}) {
  const [pointsCost, setPointsCost] = useState(String(item.pointsCost))
  const [monthlyCap, setMonthlyCap] = useState(String(item.monthlyCap))
  const [stockRemaining, setStockRemaining] = useState(String(item.stockRemaining))
  const [isActive, setIsActive] = useState(item.isActive)
  const [shopeeUrl, setShopeeUrl] = useState(item.shopeeReferenceUrl ?? '')

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    onSave(item.id, {
      pointsCost: Math.max(50, Number(pointsCost) || item.pointsCost),
      monthlyCap: Math.max(0, Number(monthlyCap) || 0),
      stockRemaining: Math.max(0, Number(stockRemaining) || 0),
      isActive,
      shopeeReferenceUrl: shopeeUrl.trim() || null,
    })
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-[var(--color-divider)] bg-[var(--color-bg)] p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-3 min-w-0">
          <div className="shrink-0">
            <RewardItemVisual
              slug={item.slug}
              title={item.title}
              imageUrl={item.imageUrl}
              size="thumb"
            />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-heading text-sm font-extrabold text-[var(--color-text)]">
                {item.title}
              </h3>
              <span className="rounded-full bg-[var(--color-cream-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--color-text-soft)]">
                {item.category}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">{item.description}</p>
          </div>
        </div>

        <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--color-text)] cursor-pointer">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
            className="h-4 w-4 accent-[var(--color-primary)]"
          />
          Active
        </label>
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-4">
        <label className="text-[11px] font-bold text-[var(--color-text-muted)]">
          Points Cost
          <input
            type="number"
            min={50}
            value={pointsCost}
            onChange={(e) => setPointsCost(e.target.value)}
            className="mt-1 w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-1.5 text-xs font-bold text-[var(--color-text)]"
          />
        </label>
        <label className="text-[11px] font-bold text-[var(--color-text-muted)]">
          Monthly Cap
          <input
            type="number"
            min={0}
            value={monthlyCap}
            onChange={(e) => setMonthlyCap(e.target.value)}
            className="mt-1 w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-1.5 text-xs font-bold text-[var(--color-text)]"
          />
        </label>
        <label className="text-[11px] font-bold text-[var(--color-text-muted)]">
          Stock Left
          <input
            type="number"
            min={0}
            value={stockRemaining}
            onChange={(e) => setStockRemaining(e.target.value)}
            className="mt-1 w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-1.5 text-xs font-bold text-[var(--color-text)]"
          />
        </label>
        <label className="text-[11px] font-bold text-[var(--color-text-muted)]">
          Shopee Reference URL
          <input
            type="url"
            value={shopeeUrl}
            onChange={(e) => setShopeeUrl(e.target.value)}
            placeholder="https://shopee.com.my/..."
            className="mt-1 w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-1.5 text-xs text-[var(--color-text)]"
          />
        </label>
      </div>

      <div className="mt-3 flex justify-end">
        <button
          type="submit"
          disabled={isSaving}
          className="petdesk-pill motion-press bg-[var(--color-primary)] px-4 py-1.5 text-xs font-extrabold text-white hover:bg-[var(--color-primary-hover)] disabled:opacity-60 cursor-pointer"
        >
          Save Changes
        </button>
      </div>
    </form>
  )
}

export function AdminRewardsPage() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const { showToast } = useToast()
  const queryClient = useQueryClient()

  const [tab, setTab] = useState<'redemptions' | 'catalog'>('redemptions')
  const [statusFilter, setStatusFilter] = useState<'ALL' | RedemptionStatus>('PENDING')
  const [showAddForm, setShowAddForm] = useState(false)

  // Add new gift form state
  const [newSlug, setNewSlug] = useState('')
  const [newTitle, setNewTitle] = useState('')
  const [newDescription, setNewDescription] = useState('')
  const [newCategory, setNewCategory] = useState<RewardCategory>('UNIVERSAL')
  const [newCost, setNewCost] = useState('800')
  const [newCap, setNewCap] = useState('5')
  const [newShopeeUrl, setNewShopeeUrl] = useState('')

  const overviewQuery = useQuery({
    queryKey: ['admin', 'rewards', 'overview'],
    queryFn: () => api.getAdminRewardsOverview(),
    enabled: Boolean(user?.isAdmin),
  })

  const redemptionsQuery = useQuery({
    queryKey: ['admin', 'rewards', 'redemptions', statusFilter],
    queryFn: () => api.getAdminRedemptions(statusFilter, 100),
    enabled: Boolean(user?.isAdmin),
  })

  const reviewMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string
      payload: {
        status: Exclude<RedemptionStatus, 'PENDING'>
        trackingNumber?: string | null
        adminNote?: string | null
      }
    }) => api.reviewAdminRedemption(id, payload),
    onSuccess: async (res) => {
      showToast({
        message:
          res.redemption.status === 'REJECTED'
            ? `Rejected ${res.redemption.code} and refunded points.`
            : `Updated ${res.redemption.code} → ${res.redemption.status}.`,
        tone: 'success',
      })
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'rewards'] }),
        queryClient.invalidateQueries({ queryKey: ['rewards', 'overview'] }),
      ])
    },
    onError: (err) => {
      showToast(err instanceof Error ? err.message : 'Could not update redemption.')
    },
  })

  const updateItemMutation = useMutation({
    mutationFn: ({
      itemId,
      payload,
    }: {
      itemId: string
      payload: {
        pointsCost: number
        monthlyCap: number
        stockRemaining: number
        isActive: boolean
        shopeeReferenceUrl: string | null
      }
    }) => api.updateAdminRewardItem(itemId, payload),
    onSuccess: async () => {
      showToast({ message: 'Catalog item updated.', tone: 'success' })
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'rewards'] }),
        queryClient.invalidateQueries({ queryKey: ['rewards', 'overview'] }),
      ])
    },
    onError: (err) => {
      showToast(err instanceof Error ? err.message : 'Could not update catalog item.')
    },
  })

  const createItemMutation = useMutation({
    mutationFn: () =>
      api.createAdminRewardItem({
        slug: newSlug.trim().toLowerCase(),
        title: newTitle.trim(),
        description: newDescription.trim(),
        category: newCategory,
        pointsCost: Math.max(50, Number(newCost) || 800),
        monthlyCap: Math.max(1, Number(newCap) || 5),
        shopeeReferenceUrl: newShopeeUrl.trim() || null,
      }),
    onSuccess: async () => {
      showToast({ message: 'New gift added to catalog!', tone: 'success' })
      setNewSlug('')
      setNewTitle('')
      setNewDescription('')
      setNewShopeeUrl('')
      setShowAddForm(false)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'rewards'] }),
        queryClient.invalidateQueries({ queryKey: ['rewards', 'overview'] }),
      ])
    },
    onError: (err) => {
      showToast(err instanceof Error ? err.message : 'Could not add gift item.')
    },
  })

  const resetStockMutation = useMutation({
    mutationFn: () => api.resetAdminMonthlyRewardStock(),
    onSuccess: async (res) => {
      showToast({
        message: `Reset monthly stock for ${res.updatedCount} active gifts.`,
        tone: 'success',
      })
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'rewards'] }),
        queryClient.invalidateQueries({ queryKey: ['rewards', 'overview'] }),
      ])
    },
    onError: (err) => {
      showToast(err instanceof Error ? err.message : 'Could not reset monthly stock.')
    },
  })

  if (!user?.isAdmin) {
    return (
      <AppShell>
        <div className="petdesk-card p-8 text-center">
          <h1 className="font-heading text-lg font-extrabold text-[var(--color-text)]">
            Admin Access Required
          </h1>
          <p className="mt-1 text-xs text-[var(--color-text-muted)]">
            Only PetDesk administrators can manage reward redemptions and Shopee catalog stock.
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

  const totals = overviewQuery.data?.totals
  const catalogItems = overviewQuery.data?.items ?? []
  const redemptions = redemptionsQuery.data?.items ?? []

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
              Rewards &amp; Shopee Fulfillment Studio
            </h1>
            <p className="text-xs text-[var(--color-text-muted)]">
              Review WhatsApp redemptions with fraud soft-flags &amp; manage monthly gift stock
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            void overviewQuery.refetch()
            void redemptionsQuery.refetch()
          }}
          className="petdesk-pill motion-press inline-flex items-center gap-1.5 border border-[var(--color-border)] bg-white px-3.5 py-2 text-xs font-bold text-[var(--color-text)] hover:border-[var(--color-primary)] cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>

      {/* KPI Cards */}
      <div className="mb-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="petdesk-card p-4">
          <p className="text-[11px] font-bold text-[var(--color-text-muted)]">Pending Review</p>
          <p className="mt-1 font-heading text-2xl font-extrabold text-amber-600 dark:text-amber-400">
            {totals?.pendingCount ?? 0}
          </p>
        </div>
        <div className="petdesk-card p-4">
          <p className="text-[11px] font-bold text-[var(--color-text-muted)]">Shipped / Sent</p>
          <p className="mt-1 font-heading text-2xl font-extrabold text-emerald-700 dark:text-emerald-400">
            {totals?.shippedCount ?? 0}
          </p>
        </div>
        <div className="petdesk-card p-4">
          <p className="text-[11px] font-bold text-[var(--color-text-muted)]">Points Issued</p>
          <p className="mt-1 font-heading text-2xl font-extrabold text-[var(--color-primary)]">
            {(totals?.totalPointsIssued ?? 0).toLocaleString()}
          </p>
        </div>
        <div className="petdesk-card p-4">
          <p className="text-[11px] font-bold text-[var(--color-text-muted)]">Redeemed Value</p>
          <p className="mt-1 font-heading text-2xl font-extrabold text-[var(--color-text)]">
            RM {(totals?.activeRedeemedRm ?? 0).toFixed(2)}
          </p>
        </div>
      </div>

      {/* Main Switcher */}
      <div className="mb-4 grid grid-cols-2 gap-2 rounded-2xl bg-white p-1.5 shadow-xs">
        <button
          type="button"
          onClick={() => setTab('redemptions')}
          className={`motion-press flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold transition cursor-pointer ${
            tab === 'redemptions'
              ? 'bg-[var(--color-primary)] text-white shadow-xs'
              : 'text-[var(--color-text-soft)] hover:bg-[var(--color-cream-soft)]'
          }`}
        >
          <Gift className="h-4 w-4" />
          Redemptions Queue ({totals?.pendingCount ?? 0} pending)
        </button>
        <button
          type="button"
          onClick={() => setTab('catalog')}
          className={`motion-press flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold transition cursor-pointer ${
            tab === 'catalog'
              ? 'bg-[var(--color-secondary)] text-white shadow-xs'
              : 'text-[var(--color-text-soft)] hover:bg-[var(--color-cream-soft)]'
          }`}
        >
          <Package className="h-4 w-4" />
          Shopee &amp; TnG Catalog ({catalogItems.length})
        </button>
      </div>

      {tab === 'redemptions' ? (
        <section className="petdesk-card p-4">
          <div className="mb-4 flex flex-wrap items-center gap-2">
            {(['PENDING', 'APPROVED', 'SHIPPED', 'REJECTED', 'ALL'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`petdesk-pill motion-press px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                  statusFilter === st
                    ? 'bg-[var(--color-secondary)] text-white'
                    : 'border border-[var(--color-border)] bg-white text-[var(--color-text-soft)] hover:border-[var(--color-primary)]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          {redemptionsQuery.isLoading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-[var(--color-primary)]" />
            </div>
          ) : redemptions.length === 0 ? (
            <div className="rounded-2xl bg-[var(--color-cream-soft)] p-8 text-center">
              <p className="font-heading text-sm font-bold text-[var(--color-text)]">
                No {statusFilter === 'ALL' ? '' : statusFilter.toLowerCase()} redemptions yet
              </p>
              <p className="mt-1 text-xs text-[var(--color-text-muted)]">
                When users redeem a gift and message you on WhatsApp, their code &amp; fraud checks
                appear here.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {redemptions.map((row) => (
                <RedemptionCard
                  key={row.id}
                  row={row}
                  isReviewing={reviewMutation.isPending}
                  onReview={(id, payload) => reviewMutation.mutate({ id, payload })}
                />
              ))}
            </div>
          )}
        </section>
      ) : (
        <section className="petdesk-card space-y-4 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm((prev) => !prev)}
              className="petdesk-pill motion-press inline-flex items-center gap-1.5 bg-[var(--color-primary)] px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-[var(--color-primary-hover)] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              {showAddForm ? 'Close Add Form' : 'Add Gift Item'}
            </button>

            <button
              type="button"
              disabled={resetStockMutation.isPending}
              onClick={() => resetStockMutation.mutate()}
              className="petdesk-pill motion-press inline-flex items-center gap-1.5 border border-[var(--color-border)] bg-white px-3.5 py-2 text-xs font-bold text-[var(--color-text)] hover:border-[var(--color-primary)] disabled:opacity-60 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Monthly Stock
            </button>
          </div>

          {showAddForm && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                createItemMutation.mutate()
              }}
              className="motion-dropdown-enter space-y-3 rounded-2xl border border-orange-200 bg-orange-50/40 p-4 dark:border-orange-500/35 dark:bg-orange-500/10"
            >
              <h3 className="font-heading text-sm font-extrabold text-[var(--color-text)]">
                Add New Reward Item
              </h3>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  value={newSlug}
                  onChange={(e) => setNewSlug(e.target.value)}
                  placeholder="Slug (e.g. cat-lick-pack-10)"
                  className="rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Title (e.g. Ciao Churu 10-Pack)"
                  className="rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-xs"
                />
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as RewardCategory)}
                  className="rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-xs font-bold"
                >
                  <option value="CAT">Cat</option>
                  <option value="DOG">Dog</option>
                  <option value="UNIVERSAL">Universal / TnG</option>
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min={50}
                    required
                    value={newCost}
                    onChange={(e) => setNewCost(e.target.value)}
                    placeholder="Points cost"
                    className="rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-xs font-bold"
                  />
                  <input
                    type="number"
                    min={1}
                    required
                    value={newCap}
                    onChange={(e) => setNewCap(e.target.value)}
                    placeholder="Monthly cap"
                    className="rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-xs font-bold"
                  />
                </div>
              </div>
              <textarea
                rows={2}
                required
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder="Short description shown to users..."
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-xs"
              />
              <input
                type="url"
                value={newShopeeUrl}
                onChange={(e) => setNewShopeeUrl(e.target.value)}
                placeholder="Admin Shopee Reference URL (optional)"
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-xs"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={createItemMutation.isPending}
                  className="petdesk-pill motion-press bg-[var(--color-primary)] px-4 py-2 text-xs font-extrabold text-white cursor-pointer"
                >
                  {createItemMutation.isPending ? 'Creating...' : 'Create Gift Item'}
                </button>
              </div>
            </form>
          )}

          <div className="space-y-3">
            {catalogItems.map((item) => (
              <CatalogItemEditor
                key={item.id}
                item={item}
                isSaving={updateItemMutation.isPending}
                onSave={(itemId, payload) => updateItemMutation.mutate({ itemId, payload })}
              />
            ))}
          </div>
        </section>
      )}
    </AppShell>
  )
}
