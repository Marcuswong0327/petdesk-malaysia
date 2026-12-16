import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, useNavigate } from 'react-router-dom'
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Bug,
  Check,
  Inbox,
  Lightbulb,
  Loader2,
  MailOpen,
  MessageCircle,
  RefreshCw,
  ShieldAlert,
  X,
} from 'lucide-react'
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../contexts/AuthContext'
import { useToast } from '../contexts/ToastContext'
import {
  api,
  type AdminFeedbackItem,
  type FeedbackCategory,
  type FeedbackStatus,
} from '../lib/api'
import { navigateBackOrFallback } from '../lib/navigation'
import { useBodyScrollLock } from '../hooks/useBodyScrollLock'
import { ADMIN_FEEDBACK_UNREAD_QUERY_KEY } from '../hooks/useAdminFeedbackUnreadCount'
import { AppShell } from '../components/Layout/AppShell'
import { Avatar } from '../components/Common/Avatar'

type StatusFilter = 'ALL' | FeedbackStatus
type CategoryFilter = 'ALL' | FeedbackCategory

const STATUS_TABS: ReadonlyArray<{ value: StatusFilter; label: string }> = [
  { value: 'UNREAD', label: 'Unread' },
  { value: 'READ', label: 'Read' },
  { value: 'ARCHIVED', label: 'Archived' },
  { value: 'ALL', label: 'All' },
]

const CATEGORY_FILTERS: ReadonlyArray<{ value: CategoryFilter; label: string }> = [
  { value: 'ALL', label: 'All' },
  { value: 'BUG', label: 'Bug' },
  { value: 'IDEA', label: 'Idea' },
  { value: 'OTHER', label: 'Other' },
]

function CategoryBadge({ category }: { category: FeedbackCategory }) {
  if (category === 'BUG') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-[11px] font-extrabold text-red-700 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300">
        <Bug className="h-3 w-3 shrink-0" />
        Bug
      </span>
    )
  }
  if (category === 'IDEA') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300">
        <Lightbulb className="h-3 w-3 shrink-0" />
        Idea
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-[11px] font-extrabold text-teal-800 dark:border-teal-500/30 dark:bg-teal-500/15 dark:text-teal-300">
      <MessageCircle className="h-3 w-3 shrink-0" />
      Other
    </span>
  )
}

function ScreenshotLightbox({
  imageUrl,
  onClose,
}: {
  imageUrl: string
  onClose: () => void
}) {
  const [closing, setClosing] = useState(false)

  const requestClose = useCallback(() => {
    setClosing(true)
  }, [])

  useBodyScrollLock(true)

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') requestClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [requestClose])

  return createPortal(
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) requestClose()
      }}
      className={`fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs ${
        closing ? 'motion-backdrop-exit' : 'motion-backdrop-enter'
      }`}
    >
      <button
        type="button"
        onClick={requestClose}
        aria-label="Close screenshot preview"
        className="motion-press fixed right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black cursor-pointer"
      >
        <X className="h-5 w-5" />
      </button>
      <img
        src={imageUrl}
        alt="Feedback screenshot"
        onAnimationEnd={(e) => {
          if (closing && e.target === e.currentTarget) {
            setClosing(false)
            onClose()
          }
        }}
        className={`max-h-[85vh] max-w-full rounded-2xl object-contain shadow-2xl ${
          closing ? 'motion-modal-exit' : 'motion-modal-enter'
        }`}
      />
    </div>,
    document.body,
  )
}

function FeedbackCard({
  item,
  isUpdating,
  onUpdateStatus,
  onOpenScreenshot,
}: {
  item: AdminFeedbackItem
  isUpdating: boolean
  onUpdateStatus: (id: string, status: FeedbackStatus) => void
  onOpenScreenshot: (url: string) => void
}) {
  const isUnread = item.status === 'UNREAD'
  const isArchived = item.status === 'ARCHIVED'

  return (
    <article
      className={`rounded-2xl border p-4 transition ${
        isUnread
          ? 'border-[var(--color-primary)]/40 bg-[var(--color-surface)] shadow-xs'
          : 'border-[var(--color-divider)] bg-[var(--color-surface)]'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {isUnread && (
            <span
              aria-label="Unread"
              className="h-2 w-2 shrink-0 rounded-full bg-[var(--color-primary)]"
            />
          )}
          <CategoryBadge category={item.category} />
          {isArchived && (
            <span className="rounded-full border border-[var(--color-border)] bg-[var(--color-cream-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--color-text-muted)]">
              Archived
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {isArchived ? (
            <button
              type="button"
              disabled={isUpdating}
              onClick={() => onUpdateStatus(item.id, 'READ')}
              className="petdesk-pill motion-press inline-flex items-center gap-1 border border-[var(--color-border)] bg-[var(--color-bg)] px-2.5 py-1 text-[11px] font-bold text-[var(--color-text-soft)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)] disabled:opacity-50 cursor-pointer"
            >
              <ArchiveRestore className="h-3.5 w-3.5" />
              Unarchive
            </button>
          ) : (
            <>
              {isUnread ? (
                <button
                  type="button"
                  disabled={isUpdating}
                  onClick={() => onUpdateStatus(item.id, 'READ')}
                  className="petdesk-pill motion-press inline-flex items-center gap-1 border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300 dark:hover:bg-emerald-500/25 cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" />
                  Mark Read
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isUpdating}
                  onClick={() => onUpdateStatus(item.id, 'UNREAD')}
                  className="petdesk-pill motion-press inline-flex items-center gap-1 border border-[var(--color-border)] bg-[var(--color-bg)] px-2.5 py-1 text-[11px] font-bold text-[var(--color-text-soft)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)] disabled:opacity-50 cursor-pointer"
                >
                  <MailOpen className="h-3.5 w-3.5" />
                  Unread
                </button>
              )}

              <button
                type="button"
                disabled={isUpdating}
                onClick={() => onUpdateStatus(item.id, 'ARCHIVED')}
                className="petdesk-pill motion-press inline-flex items-center gap-1 border border-[var(--color-border)] bg-[var(--color-bg)] px-2.5 py-1 text-[11px] font-bold text-[var(--color-text-muted)] hover:border-[var(--color-text-soft)] hover:text-[var(--color-text)] disabled:opacity-50 cursor-pointer"
              >
                <Archive className="h-3.5 w-3.5" />
                Archive
              </button>
            </>
          )}
        </div>
      </div>

      {/* Feedback Message */}
      <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-[var(--color-text)]">
        {item.message}
      </p>

      {/* Optional Screenshot Thumbnail */}
      {item.screenshotUrl && (
        <div className="mt-3">
          <button
            type="button"
            onClick={() => onOpenScreenshot(item.screenshotUrl!)}
            className="motion-press overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] cursor-pointer"
          >
            <img
              src={item.screenshotUrl}
              alt="Attached screenshot"
              loading="lazy"
              className="h-24 w-36 object-cover"
            />
          </button>
        </div>
      )}

      {/* Submitter & Context Metadata */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-divider)] pt-2.5 text-[11px] text-[var(--color-text-muted)]">
        <div className="flex min-w-0 items-center gap-2">
          <Avatar name={item.user.displayName} src={item.user.avatarUrl} size="sm" />
          <div className="min-w-0 truncate">
            <span className="font-bold text-[var(--color-text-soft)]">
              {item.user.displayName}
            </span>
            {item.user.email && <span className="ml-1.5">{item.user.email}</span>}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {item.pagePath && (
            <span className="rounded-md bg-[var(--color-cream-soft)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--color-text-soft)]">
              {item.pagePath}
            </span>
          )}
          {item.locale && (
            <span className="rounded-md bg-[var(--color-cream-soft)] px-1.5 py-0.5 uppercase text-[10px] font-bold text-[var(--color-text-soft)]">
              {item.locale}
            </span>
          )}
          {item.clientEnv && (
            <span className="rounded-md bg-[var(--color-cream-soft)] px-1.5 py-0.5 text-[10px] text-[var(--color-text-muted)]">
              {item.clientEnv}
            </span>
          )}
          <span>{new Date(item.createdAt).toLocaleString()}</span>
        </div>
      </div>
    </article>
  )
}

export function AdminFeedbackPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { showToast } = useToast()

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('UNREAD')
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('ALL')
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null)
  const [updatingId, setUpdatingId] = useState<string | null>(null)

  const feedbackQuery = useInfiniteQuery({
    queryKey: ['admin', 'feedback', 'list', statusFilter, categoryFilter],
    queryFn: async ({ pageParam }) => {
      const data = await api.getAdminFeedback({
        status: statusFilter,
        category: categoryFilter,
        cursor: pageParam ?? undefined,
        limit: 25,
      })
      queryClient.setQueryData(ADMIN_FEEDBACK_UNREAD_QUERY_KEY, {
        unreadCount: data.summary.unread,
      })
      return data
    },
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    enabled: Boolean(user?.isAdmin),
  })

  const updateStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: FeedbackStatus }) =>
      api.updateAdminFeedbackStatus(id, status),
    onMutate: ({ id }) => {
      setUpdatingId(id)
    },
    onSuccess: (res) => {
      queryClient.setQueryData(ADMIN_FEEDBACK_UNREAD_QUERY_KEY, {
        unreadCount: res.unreadCount,
      })
      void queryClient.invalidateQueries({ queryKey: ['admin', 'feedback', 'list'] })
    },
    onError: (err) => {
      showToast(err instanceof Error ? err.message : 'Could not update feedback status')
    },
    onSettled: () => {
      setUpdatingId(null)
    },
  })

  if (!user?.isAdmin) {
    return (
      <AppShell>
        <div className="petdesk-card flex flex-col items-center p-8 text-center">
          <ShieldAlert className="mb-3 h-10 w-10 text-[var(--color-primary)]" />
          <h1 className="font-heading text-lg font-extrabold text-[var(--color-text)]">
            Admin Access Only
          </h1>
          <p className="mt-1 text-xs text-[var(--color-text-muted)]">
            Sign in with an admin account to view user feedback.
          </p>
          <Link
            to="/feed"
            className="petdesk-pill motion-press mt-4 bg-[var(--color-primary)] px-4 py-2 text-xs font-bold text-white"
          >
            Back to Feed
          </Link>
        </div>
      </AppShell>
    )
  }

  const summary = feedbackQuery.data?.pages[0]?.summary ?? {
    total: 0,
    unread: 0,
    read: 0,
    archived: 0,
    bugs: 0,
    ideas: 0,
    other: 0,
  }
  const items = feedbackQuery.data?.pages.flatMap((page) => page.items) ?? []

  return (
    <AppShell>
      {/* Header */}
      <header className="mb-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => navigateBackOrFallback(navigate, '/profile')}
            aria-label="Go back"
            className="motion-press flex h-9 w-9 items-center justify-center rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] hover:border-[var(--color-primary)] cursor-pointer"
          >
            <ArrowLeft className="h-4.5 w-4.5" />
          </button>
          <div>
            <h1 className="font-heading text-lg font-extrabold text-[var(--color-text)]">
              Feedback Inbox
            </h1>
            <p className="text-xs text-[var(--color-text-muted)]">
              User bugs, ideas, and quick notes
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void feedbackQuery.refetch()}
          disabled={feedbackQuery.isFetching}
          className="petdesk-pill motion-press inline-flex items-center gap-1.5 border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 text-xs font-bold text-[var(--color-text-soft)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)] disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${feedbackQuery.isFetching ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </header>

      {/* Summary Strip */}
      <section className="mb-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <button
          type="button"
          onClick={() => {
            setStatusFilter('UNREAD')
            setCategoryFilter('ALL')
          }}
          className="petdesk-card motion-press p-3.5 text-left hover:border-[var(--color-primary)] cursor-pointer"
        >
          <p className="text-[11px] font-bold text-[var(--color-text-muted)]">Unread</p>
          <p className="mt-0.5 font-heading text-2xl font-extrabold text-[var(--color-primary)]">
            {summary.unread}
          </p>
        </button>
        <button
          type="button"
          onClick={() => {
            setStatusFilter('ALL')
            setCategoryFilter('ALL')
          }}
          className="petdesk-card motion-press p-3.5 text-left hover:border-[var(--color-primary)] cursor-pointer"
        >
          <p className="text-[11px] font-bold text-[var(--color-text-muted)]">Total</p>
          <p className="mt-0.5 font-heading text-2xl font-extrabold text-[var(--color-text)]">
            {summary.total}
          </p>
        </button>
        <button
          type="button"
          onClick={() => {
            setStatusFilter('ALL')
            setCategoryFilter('BUG')
          }}
          className="petdesk-card motion-press p-3.5 text-left hover:border-red-400 cursor-pointer"
        >
          <p className="text-[11px] font-bold text-[var(--color-text-muted)]">Bugs</p>
          <p className="mt-0.5 font-heading text-2xl font-extrabold text-red-600 dark:text-red-400">
            {summary.bugs}
          </p>
        </button>
        <button
          type="button"
          onClick={() => {
            setStatusFilter('ALL')
            setCategoryFilter('IDEA')
          }}
          className="petdesk-card motion-press p-3.5 text-left hover:border-amber-400 cursor-pointer"
        >
          <p className="text-[11px] font-bold text-[var(--color-text-muted)]">Ideas</p>
          <p className="mt-0.5 font-heading text-2xl font-extrabold text-amber-600 dark:text-amber-400">
            {summary.ideas}
          </p>
        </button>
      </section>

      {/* Filters */}
      <section className="mb-4 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {STATUS_TABS.map((tab) => {
            const active = statusFilter === tab.value
            const count =
              tab.value === 'UNREAD'
                ? summary.unread
                : tab.value === 'READ'
                  ? summary.read
                  : tab.value === 'ARCHIVED'
                    ? summary.archived
                    : summary.total
            return (
              <button
                key={tab.value}
                type="button"
                onClick={() => setStatusFilter(tab.value)}
                className={`petdesk-pill motion-press inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold cursor-pointer ${
                  active
                    ? 'bg-[var(--color-primary)] text-white shadow-xs'
                    : 'border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-soft)] hover:text-[var(--color-text)]'
                }`}
              >
                {tab.label}
                <span
                  className={`rounded-full px-1.5 text-[10px] font-extrabold ${
                    active
                      ? 'bg-[#ffffff]/25 text-white'
                      : 'bg-[var(--color-cream-soft)] text-[var(--color-text-muted)]'
                  }`}
                >
                  {count}
                </span>
              </button>
            )
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {CATEGORY_FILTERS.map((cat) => {
            const active = categoryFilter === cat.value
            return (
              <button
                key={cat.value}
                type="button"
                onClick={() => setCategoryFilter(cat.value)}
                className={`petdesk-pill motion-press px-3 py-1 text-xs font-bold cursor-pointer ${
                  active
                    ? 'bg-[var(--color-secondary)] text-white shadow-xs'
                    : 'border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-soft)] hover:text-[var(--color-text)]'
                }`}
              >
                {cat.label}
              </button>
            )
          })}
        </div>
      </section>

      {/* List */}
      {feedbackQuery.isLoading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-[var(--color-primary)]" />
        </div>
      ) : feedbackQuery.isError ? (
        <div className="petdesk-card p-6 text-center">
          <p className="text-sm font-bold text-red-600 dark:text-red-400">
            Could not load feedback right now.
          </p>
          <button
            type="button"
            onClick={() => void feedbackQuery.refetch()}
            className="petdesk-pill motion-press mt-3 bg-[var(--color-primary)] px-4 py-1.5 text-xs font-bold text-white cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="petdesk-card flex flex-col items-center p-10 text-center">
          <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--color-cream-soft)] text-[var(--color-text-muted)]">
            <Inbox className="h-6 w-6" />
          </span>
          <p className="font-heading text-sm font-bold text-[var(--color-text)]">
            {statusFilter === 'UNREAD' ? 'All caught up!' : 'No feedback here yet'}
          </p>
          <p className="mt-1 text-xs text-[var(--color-text-muted)]">
            {statusFilter === 'UNREAD'
              ? 'No unread messages right now.'
              : 'Try switching status or category filters.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <FeedbackCard
              key={item.id}
              item={item}
              isUpdating={updatingId === item.id}
              onUpdateStatus={(id, status) => updateStatusMutation.mutate({ id, status })}
              onOpenScreenshot={(url) => setLightboxUrl(url)}
            />
          ))}

          {feedbackQuery.hasNextPage && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                disabled={feedbackQuery.isFetchingNextPage}
                onClick={() => void feedbackQuery.fetchNextPage()}
                className="petdesk-pill motion-press inline-flex items-center gap-2 border border-[var(--color-border)] bg-[var(--color-surface)] px-5 py-2 text-xs font-bold text-[var(--color-text)] hover:border-[var(--color-primary)] disabled:opacity-50 cursor-pointer"
              >
                {feedbackQuery.isFetchingNextPage ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Loading...
                  </>
                ) : (
                  'Load more'
                )}
              </button>
            </div>
          )}
        </div>
      )}

      {lightboxUrl && (
        <ScreenshotLightbox imageUrl={lightboxUrl} onClose={() => setLightboxUrl(null)} />
      )}
    </AppShell>
  )
}
