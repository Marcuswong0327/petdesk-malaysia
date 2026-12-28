import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  Inbox,
  Loader2,
  MessageCircle,
  Search,
  Sparkles,
  SquarePen,
  UserCheck,
  X,
} from 'lucide-react'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, type DmConversationSummary } from '../lib/api'
import { useAuth } from '../contexts/AuthContext'
import { useLanguage } from '../contexts/LanguageContext'
import { useToast } from '../contexts/ToastContext'
import { useDmStream, useDmUnreadCount } from '../hooks/useDmStream'
import { blurActiveFormControl, useBodyScrollLock } from '../hooks/useBodyScrollLock'
import { useSheetSwipeToDismiss } from '../hooks/useSheetSwipeToDismiss'
import { formatRelativeTime } from '../lib/time'
import { AppShell } from '../components/Layout/AppShell'
import { Avatar } from '../components/Common/Avatar'
import { PlusUpgradeButton } from '../components/Billing/PlusUpgradeButton'

function NewMessageSheet({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  if (!open) return null
  return <NewMessageSheetInner onClose={onClose} />
}

function NewMessageSheetInner({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate()
  const { t } = useLanguage()
  const { showToast } = useToast()

  const [closing, setClosing] = useState(false)
  const [searchText, setSearchText] = useState('')
  const [plusLimitMsg, setPlusLimitMsg] = useState<string | null>(null)

  useBodyScrollLock(true)

  const { backdropRef, sheetRef } = useSheetSwipeToDismiss({
    open: true,
    onDismiss: onClose,
    disabled: closing,
  })

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setClosing(true)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const requestClose = () => {
    blurActiveFormControl()
    setClosing(true)
  }

  const quotaQuery = useQuery({
    queryKey: ['dm', 'quota'],
    queryFn: () => api.getDmQuota(),
    staleTime: 15_000,
  })

  const usersQuery = useQuery({
    queryKey: ['dm', 'user-search', searchText.trim()],
    queryFn: () => api.searchDmUsers(searchText.trim()),
    staleTime: 15_000,
  })

  const startMutation = useMutation({
    mutationFn: (targetUserId: string) => api.startDirectConversation(targetUserId),
    onSuccess: ({ conversation }) => {
      blurActiveFormControl()
      onClose()
      navigate(`/messages/${encodeURIComponent(conversation.id)}`)
    },
    onError: (err) => {
      const msg = err instanceof Error ? err.message : t('messages.startFailed')
      if (msg.toLowerCase().includes('petdesk plus')) {
        setPlusLimitMsg(msg)
      } else {
        showToast(msg)
      }
    },
  })

  const quota = quotaQuery.data
  const users = usersQuery.data?.items ?? []

  return createPortal(
    <div
      ref={backdropRef}
      role="dialog"
      aria-modal="true"
      aria-label={t('messages.newMessageTitle')}
      onClick={(e) => {
        if (e.target === e.currentTarget) requestClose()
      }}
      className={`fixed inset-0 z-50 flex items-end justify-center bg-black/45 sm:items-center sm:p-4 ${
        closing ? 'motion-backdrop-exit' : 'motion-backdrop-enter'
      }`}
    >
      <div
        ref={sheetRef}
        onAnimationEnd={(e) => {
          if (closing && e.target === e.currentTarget) onClose()
        }}
        className={`flex max-h-[85dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border border-[var(--color-divider)] bg-[var(--color-surface)] shadow-2xl sm:rounded-3xl ${
          closing ? 'motion-sheet-exit' : 'motion-sheet-enter'
        }`}
      >
        <div
          data-sheet-drag-handle="true"
          className="shrink-0 border-b border-[var(--color-divider)] px-5 pb-3.5 pt-2.5"
        >
          <div className="mx-auto mb-2.5 h-1.5 w-11 rounded-full bg-[var(--color-border)] sm:hidden" />
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-heading text-base font-extrabold text-[var(--color-text)]">
                {t('messages.newMessageTitle')}
              </h2>
              {quota && (
                <p className="text-[11px] text-[var(--color-text-muted)]">
                  {t('messages.requestQuotaHint', {
                    used: quota.dailyRequestsUsed,
                    limit: quota.dailyRequestLimit,
                  })}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={requestClose}
              aria-label={t('common.close')}
              className="motion-press flex h-8 w-8 items-center justify-center rounded-full bg-[var(--color-cream-soft)] text-[var(--color-text-soft)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="relative mt-3">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]" />
            <input
              type="search"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder={t('messages.searchPeoplePlaceholder')}
              className="petdesk-pill w-full border border-[var(--color-border)] bg-[var(--color-bg)] py-2 pl-10 pr-4 text-sm text-[var(--color-text)] focus:border-[var(--color-primary)] focus:outline-none"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-3">
          {plusLimitMsg && (
            <div className="mb-3 flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 dark:border-amber-500/30 dark:bg-amber-500/15">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" />
              <div className="text-xs">
                <p className="font-heading font-extrabold text-amber-900 dark:text-amber-200">
                  {t('messages.plusRequestsTitle')}
                </p>
                <p className="mt-0.5 text-amber-800 dark:text-amber-200/90">{plusLimitMsg}</p>
                <PlusUpgradeButton onNavigate={onClose} />
              </div>
            </div>
          )}

          {usersQuery.isLoading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-5 w-5 animate-spin text-[var(--color-primary)]" />
            </div>
          ) : users.length === 0 ? (
            <p className="py-8 text-center text-xs text-[var(--color-text-muted)]">
              {t('messages.noUsersFound')}
            </p>
          ) : (
            <div className="space-y-1.5">
              {users.map((person) => (
                <button
                  key={person.id}
                  type="button"
                  disabled={startMutation.isPending}
                  onClick={() => startMutation.mutate(person.id)}
                  className="motion-press flex w-full items-center justify-between gap-3 rounded-2xl px-3 py-2.5 text-left hover:bg-[var(--color-cream-soft)] disabled:opacity-60 cursor-pointer"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar name={person.displayName} src={person.avatarUrl} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[var(--color-text)]">
                        {person.displayName}
                      </p>
                      {person.bio && (
                        <p className="truncate text-xs text-[var(--color-text-muted)]">
                          {person.bio}
                        </p>
                      )}
                    </div>
                  </div>
                  {person.isMutual ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--color-secondary-soft)] px-2.5 py-0.5 text-[10px] font-extrabold text-[var(--color-secondary-hover)]">
                      <UserCheck className="h-3 w-3" />
                      {t('messages.mutualBadge')}
                    </span>
                  ) : (
                    <span className="shrink-0 rounded-full bg-[var(--color-cream-soft)] px-2.5 py-0.5 text-[10px] font-bold text-[var(--color-text-muted)]">
                      {t('messages.requestBadge')}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}

export function MessagesPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()
  const { user, isAuthenticated } = useAuth()
  const { language, t } = useLanguage()
  const { requestCount } = useDmUnreadCount()

  const activeTab: 'inbox' | 'requests' =
    searchParams.get('tab') === 'requests' ? 'requests' : 'inbox'
  const [newMsgOpen, setNewMsgOpen] = useState(false)

  // Live SSE updates for the inbox & badge counts
  useDmStream({
    enabled: isAuthenticated,
    onMessageNew: () => {
      void queryClient.invalidateQueries({ queryKey: ['dm', 'conversations'] })
      void queryClient.invalidateQueries({ queryKey: ['dm', 'unread-count'] })
    },
    onMessageRead: () => {
      void queryClient.invalidateQueries({ queryKey: ['dm', 'conversations'] })
      void queryClient.invalidateQueries({ queryKey: ['dm', 'unread-count'] })
    },
    onRequestUpdated: () => {
      void queryClient.invalidateQueries({ queryKey: ['dm', 'conversations'] })
      void queryClient.invalidateQueries({ queryKey: ['dm', 'unread-count'] })
    },
  })

  const conversationsQuery = useInfiniteQuery({
    queryKey: ['dm', 'conversations', activeTab],
    queryFn: ({ pageParam }) =>
      api.getDmConversations({
        tab: activeTab,
        cursor: pageParam ?? undefined,
        limit: 25,
      }),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    staleTime: 10_000,
  })

  const items: DmConversationSummary[] =
    conversationsQuery.data?.pages.flatMap((page) => page.items) ?? []

  return (
    <AppShell>
      {/* Calm Header + Tabs */}
      <section className="petdesk-card overflow-hidden p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="font-heading text-xl font-extrabold text-[var(--color-text)]">
              {t('nav.messages')}
            </h1>
            <p className="text-xs text-[var(--color-text-muted)]">
              {t('messages.subtitle')}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setNewMsgOpen(true)}
            className="motion-press petdesk-pill inline-flex items-center gap-1.5 bg-[var(--color-primary)] px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-[var(--color-primary-hover)] cursor-pointer"
          >
            <SquarePen className="h-3.5 w-3.5" />
            {t('messages.newChat')}
          </button>
        </div>

        {/* Inbox / Requests Segmented Tabs */}
        <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-full bg-[var(--color-cream-soft)] p-1">
          <button
            type="button"
            onClick={() => setSearchParams({ tab: 'inbox' }, { replace: true })}
            className={`motion-press petdesk-pill inline-flex items-center justify-center gap-1.5 py-2 text-xs font-extrabold cursor-pointer ${
              activeTab === 'inbox'
                ? 'bg-[var(--color-surface)] text-[var(--color-text)] shadow-2xs'
                : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
            }`}
          >
            <MessageCircle className="h-3.5 w-3.5" />
            <span>{t('messages.tabInbox')}</span>
          </button>

          <button
            type="button"
            onClick={() => setSearchParams({ tab: 'requests' }, { replace: true })}
            className={`motion-press petdesk-pill inline-flex items-center justify-center gap-1.5 py-2 text-xs font-extrabold cursor-pointer ${
              activeTab === 'requests'
                ? 'bg-[var(--color-surface)] text-[var(--color-text)] shadow-2xs'
                : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
            }`}
          >
            <Inbox className="h-3.5 w-3.5" />
            <span>{t('messages.tabRequests')}</span>
            {requestCount > 0 && (
              <span className="rounded-full bg-[var(--color-primary)] px-1.5 py-0.2 text-[10px] font-extrabold text-white">
                {requestCount > 99 ? '99+' : requestCount}
              </span>
            )}
          </button>
        </div>
      </section>

      {/* Conversation List */}
      <section key={activeTab} className="motion-page-enter mt-4">
        {conversationsQuery.isLoading ? (
          <div className="flex justify-center py-14">
            <Loader2 className="h-6 w-6 animate-spin text-[var(--color-primary)]" />
          </div>
        ) : items.length === 0 ? (
          <div className="petdesk-card flex flex-col items-center px-6 py-12 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--color-cream-soft)] text-[var(--color-primary)]">
              {activeTab === 'inbox' ? (
                <MessageCircle className="h-6 w-6" />
              ) : (
                <Inbox className="h-6 w-6" />
              )}
            </span>
            <p className="mt-3 font-heading text-sm font-extrabold text-[var(--color-text)]">
              {activeTab === 'inbox'
                ? t('messages.emptyInboxTitle')
                : t('messages.emptyRequestsTitle')}
            </p>
            <p className="mt-1 max-w-xs text-xs text-[var(--color-text-muted)]">
              {activeTab === 'inbox'
                ? t('messages.emptyInboxBody')
                : t('messages.emptyRequestsBody')}
            </p>
            {activeTab === 'inbox' && (
              <button
                type="button"
                onClick={() => setNewMsgOpen(true)}
                className="motion-press petdesk-pill mt-4 inline-flex items-center gap-1.5 bg-[var(--color-primary)] px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                <SquarePen className="h-3.5 w-3.5" />
                {t('messages.startConversation')}
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            {items.map((conv) => {
              const isSentByMe = conv.lastMessageSenderId === user?.id
              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => navigate(`/messages/${encodeURIComponent(conv.id)}`)}
                  className="motion-press petdesk-card flex w-full items-center gap-3 p-3.5 text-left transition hover:border-[var(--color-primary)]/40 cursor-pointer"
                >
                  <div className="relative shrink-0">
                    <Avatar name={conv.peer.displayName} src={conv.peer.avatarUrl} size="md" />
                    {conv.hasUnread && (
                      <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full bg-[var(--color-primary)] ring-2 ring-[var(--color-surface)]" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p
                        className={`truncate text-sm ${
                          conv.hasUnread
                            ? 'font-extrabold text-[var(--color-text)]'
                            : 'font-bold text-[var(--color-text)]'
                        }`}
                      >
                        {conv.peer.displayName}
                      </p>
                      {conv.lastMessageAt && (
                        <span className="shrink-0 text-[11px] font-medium text-[var(--color-text-muted)]">
                          {formatRelativeTime(conv.lastMessageAt, language)}
                        </span>
                      )}
                    </div>

                    <p
                      className={`mt-0.5 truncate text-xs ${
                        conv.hasUnread
                          ? 'font-bold text-[var(--color-text)]'
                          : 'text-[var(--color-text-muted)]'
                      }`}
                    >
                      {isSentByMe ? `${t('messages.youPrefix')} ` : ''}
                      {conv.lastMessagePreview || t('messages.noMessagesYet')}
                    </p>
                  </div>
                </button>
              )
            })}

            {conversationsQuery.hasNextPage && (
              <div className="pt-2 text-center">
                <button
                  type="button"
                  disabled={conversationsQuery.isFetchingNextPage}
                  onClick={() => void conversationsQuery.fetchNextPage()}
                  className="motion-press petdesk-pill border border-[var(--color-border)] bg-[var(--color-surface)] px-5 py-2 text-xs font-bold text-[var(--color-text)] cursor-pointer"
                >
                  {conversationsQuery.isFetchingNextPage
                    ? t('common.loading')
                    : t('messages.loadMore')}
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      <NewMessageSheet open={newMsgOpen} onClose={() => setNewMsgOpen(false)} />
    </AppShell>
  )
}
