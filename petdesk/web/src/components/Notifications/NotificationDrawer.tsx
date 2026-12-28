import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import {
  Bell,
  BellRing,
  CheckCheck,
  Loader2,
  X,
} from 'lucide-react'
import {
  CommentBubbleColorIcon,
  DealTagColorIcon,
  FollowerColorIcon,
  GiftColorIcon,
  GroomingSparkleIcon,
  MegaphoneColorIcon,
  PawHeartIcon,
  VetCalendarIcon,
} from '../Icons/PetColorIcons'
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useNotifications } from '../../contexts/NotificationContext'
import { useLanguage } from '../../contexts/LanguageContext'
import { useToast } from '../../contexts/ToastContext'
import { api, type NotificationItem, type NotificationType } from '../../lib/api'
import { normalizeNotificationTargetUrl } from '../../lib/quickActionDeepLink'
import {
  patchAllNotificationsRead,
  patchNotificationRead,
  restoreQueryCaches,
  snapshotQueryCaches,
  type QuerySnapshot,
} from '../../lib/optimisticCache'
import { formatRelativeTime } from '../../lib/time'
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock'
import { useSheetSwipeToDismiss } from '../../hooks/useSheetSwipeToDismiss'
import { Avatar } from '../Common/Avatar'

function renderTypeBadge(type: NotificationType) {
  switch (type) {
    case 'POST_LIKE':
    case 'COMMENT_LIKE':
      return (
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-rose-100">
          <PawHeartIcon className="h-4 w-4" />
        </span>
      )
    case 'POST_COMMENT':
    case 'COMMENT_REPLY':
      return (
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--color-secondary-soft)]">
          <CommentBubbleColorIcon className="h-4 w-4" />
        </span>
      )
    case 'NEW_FOLLOWER':
      return (
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-orange-100">
          <FollowerColorIcon className="h-4 w-4" />
        </span>
      )
    case 'REMINDER_DUE':
      return (
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-100 dark:bg-amber-500/20">
          <VetCalendarIcon className="h-4 w-4" />
        </span>
      )
    case 'PET_FAMILY_JOINED':
      return (
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-teal-100 dark:bg-teal-500/20">
          <FollowerColorIcon className="h-4 w-4" />
        </span>
      )
    case 'PLUS_ACTIVATED':
    case 'PLUS_EXPIRING':
      return (
        <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-100 dark:bg-amber-500/20">
          <GroomingSparkleIcon className="h-6 w-6" />
        </span>
      )
    case 'GIFT':
      return (
        <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-rose-100">
          <GiftColorIcon className="h-6 w-6" />
        </span>
      )
    case 'DEAL':
    case 'PROMO':
      return (
        <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-100">
          <DealTagColorIcon className="h-6 w-6" />
        </span>
      )
    case 'NEWS':
      return (
        <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-orange-100">
          <MegaphoneColorIcon className="h-6 w-6" />
        </span>
      )
    case 'WELCOME':
    default:
      return (
        <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--color-cream-soft)]">
          <GroomingSparkleIcon className="h-6 w-6" />
        </span>
      )
  }
}

export function NotificationDrawer() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { language, t } = useLanguage()
  const { showToast } = useToast()
  const {
    drawerOpen,
    closeDrawer,
    unreadCount,
    openSetupSheet,
    permissionState,
    isInstalledPwa,
  } = useNotifications()
  const [closing, setClosing] = useState(false)

  const requestClose = useCallback(() => {
    setClosing(true)
  }, [])

  // External Escape key listener (AGENTS.md Section 4.6)
  useBodyScrollLock(drawerOpen)

  const { backdropRef, sheetRef } = useSheetSwipeToDismiss({
    open: drawerOpen,
    onDismiss: () => {
      setClosing(false)
      closeDrawer()
    },
    disabled: closing,
    canStart: () => !window.matchMedia('(min-width: 768px)').matches,
  })

  useEffect(() => {
    if (!drawerOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') requestClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [drawerOpen, requestClose])

  const inboxQuery = useInfiniteQuery({
    queryKey: ['notifications', 'inbox'],
    queryFn: ({ pageParam }) => api.getNotifications(pageParam ?? undefined, 20),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    enabled: drawerOpen,
  })

  const markReadMutation = useMutation<
    { id: string; readAt: string; unreadCount: number },
    Error,
    string,
    { snapshot: QuerySnapshot }
  >({
    mutationFn: (id: string) => api.markNotificationRead(id),
    onMutate: async (id) => {
      const snapshot = snapshotQueryCaches(queryClient, [['notifications']])
      patchNotificationRead(queryClient, id)
      return { snapshot }
    },
    onSuccess: (res) => {
      queryClient.setQueriesData<{ unreadCount: number }>(
        { queryKey: ['notifications', 'unread-count'] },
        () => ({ unreadCount: res.unreadCount }),
      )
    },
    onError: (_err, _id, ctx) => {
      if (ctx?.snapshot) restoreQueryCaches(queryClient, ctx.snapshot)
    },
  })

  const markAllMutation = useMutation<
    { updatedCount: number; unreadCount: number },
    Error,
    void,
    { snapshot: QuerySnapshot }
  >({
    mutationFn: () => api.markAllNotificationsRead(),
    onMutate: async () => {
      const snapshot = snapshotQueryCaches(queryClient, [['notifications']])
      patchAllNotificationsRead(queryClient)
      return { snapshot }
    },
    onSuccess: (res) => {
      queryClient.setQueriesData<{ unreadCount: number }>(
        { queryKey: ['notifications', 'unread-count'] },
        () => ({ unreadCount: res.unreadCount }),
      )
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.snapshot) restoreQueryCaches(queryClient, ctx.snapshot)
      showToast(t('notifications.markAllFailed'))
    },
  })

  if (!drawerOpen) return null

  const items = inboxQuery.data?.pages.flatMap((p) => p.items) ?? []
  const showSetupBanner = permissionState !== 'granted' || !isInstalledPwa

  const handleItemClick = (item: NotificationItem) => {
    if (!item.readAt) {
      markReadMutation.mutate(item.id)
    }
    setClosing(false)
    closeDrawer()
    const resolved = normalizeNotificationTargetUrl(item.targetUrl)
    if (resolved.externalUrl) {
      window.open(resolved.externalUrl, '_blank', 'noopener,noreferrer')
      return
    }
    navigate(resolved.internalPath ?? '/feed')
  }

  return createPortal(
    <div
      ref={backdropRef}
      role="dialog"
      aria-modal="true"
      aria-label={t('nav.notifications')}
      className={`fixed inset-0 z-50 flex items-end justify-center overscroll-contain bg-black/45 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur-[2px] md:items-stretch md:justify-end md:pt-0 ${
        closing ? 'motion-backdrop-exit' : 'motion-backdrop-enter'
      }`}
      onClick={(e) => {
        if (e.target === e.currentTarget) requestClose()
      }}
    >
      <div
        ref={sheetRef}
        onAnimationEnd={(e) => {
          if (closing && e.target === e.currentTarget) {
            setClosing(false)
            closeDrawer()
          }
        }}
        className={`flex max-h-full w-full flex-col overflow-hidden rounded-t-[28px] bg-[var(--color-bg)] shadow-2xl md:h-full md:max-w-md md:rounded-none md:rounded-l-[28px] ${
          closing ? 'motion-sheet-exit' : 'motion-sheet-enter'
        }`}
      >
        {/* Mobile grabber & header (drag down to dismiss on mobile) */}
        <div data-sheet-drag-handle className="shrink-0 touch-none select-none md:touch-auto md:select-auto">
          <div className="flex justify-center pt-2.5 md:hidden">
            <span className="h-1 w-10 rounded-full bg-[var(--color-border)]" />
          </div>

          {/* Header */}
          <div className="flex items-center justify-between border-b border-[var(--color-divider)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
              <Bell className="h-4.5 w-4.5" />
            </span>
            <div>
              <h2 className="font-heading text-base font-extrabold text-[var(--color-text)]">
                {t('nav.notifications')}
              </h2>
              <p className="text-[11px] font-medium text-[var(--color-text-muted)]">
                {unreadCount > 0
                  ? t('notifications.unreadCount', { count: unreadCount })
                  : t('notifications.allCaughtUp')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {unreadCount > 0 && (
              <button
                type="button"
                disabled={markAllMutation.isPending}
                onClick={() => markAllMutation.mutate()}
                className="petdesk-pill motion-press inline-flex items-center gap-1 border border-[var(--color-border)] bg-white px-3 py-1.5 text-xs font-bold text-[var(--color-text-soft)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)] disabled:opacity-60 cursor-pointer"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                {t('notifications.readAll')}
              </button>
            )}
            <button
              type="button"
              onClick={requestClose}
              aria-label={t('notifications.closeAria')}
              className="motion-press flex h-9 w-9 items-center justify-center rounded-full bg-white text-[var(--color-text-muted)] shadow-xs hover:text-[var(--color-text)] cursor-pointer"
            >
              <X className="h-4.5 w-4.5" />
            </button>
          </div>
        </div>
        </div>

        {/* Home Screen & Phone Alerts quick banner */}
        {showSetupBanner && (
          <div className="border-b border-[var(--color-divider)] bg-[var(--color-cream-soft)] px-4 py-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[var(--color-primary)] text-white shadow-xs">
                  <BellRing className="h-4.5 w-4.5" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[var(--color-text)]">
                    {t('notifications.setupBannerTitle')}
                  </p>
                  <p className="text-[11px] text-[var(--color-text-soft)]">
                    {t('notifications.setupBannerBody')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  closeDrawer()
                  openSetupSheet()
                }}
                className="petdesk-pill motion-press shrink-0 bg-[var(--color-primary)] px-3.5 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-[var(--color-primary-hover)] cursor-pointer"
              >
                {t('notifications.setUp')}
              </button>
            </div>
          </div>
        )}

        {/* Notification List */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] md:pb-4">
          {inboxQuery.isLoading ? (
            <div className="flex justify-center py-14">
              <Loader2 className="h-6 w-6 animate-spin text-[var(--color-primary)]" />
            </div>
          ) : items.length === 0 ? (
            <div className="petdesk-card mx-1 my-4 p-8 text-center">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--color-cream-soft)] text-[var(--color-primary)]">
                <Bell className="h-6 w-6" />
              </div>
              <p className="font-heading text-sm font-bold text-[var(--color-text)]">
                {t('notifications.emptyTitle')}
              </p>
              <p className="mt-1 text-xs text-[var(--color-text-muted)]">
                {t('notifications.emptyBody')}
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {items.map((item) => {
                const isUnread = !item.readAt
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleItemClick(item)}
                    className={`motion-press flex w-full items-start gap-3 rounded-2xl border p-3.5 text-left transition cursor-pointer ${
                      isUnread
                        ? 'border-[var(--color-border)] bg-white shadow-xs'
                        : 'border-transparent bg-white/65 hover:bg-white'
                    }`}
                  >
                    <div className="relative shrink-0">
                      {item.actor ? (
                        <>
                          <Avatar
                            name={item.actor.displayName}
                            src={item.actor.avatarUrl}
                            size="md"
                          />
                          <div className="absolute -right-1 -bottom-1 ring-2 ring-white rounded-full">
                            {renderTypeBadge(item.type)}
                          </div>
                        </>
                      ) : (
                        renderTypeBadge(item.type)
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p
                          className={`text-sm leading-snug ${
                            isUnread
                              ? 'font-bold text-[var(--color-text)]'
                              : 'font-semibold text-[var(--color-text-soft)]'
                          }`}
                        >
                          {item.title}
                        </p>
                        {isUnread && (
                          <span
                            aria-label={t('notifications.unreadAria')}
                            className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-[var(--color-primary)]"
                          />
                        )}
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-[var(--color-text-soft)]">
                        {item.body}
                      </p>
                      {item.imageUrl && (
                        <img
                          src={item.imageUrl}
                          alt=""
                          className="mt-2 h-24 w-full rounded-xl object-cover"
                        />
                      )}
                      <p className="mt-1.5 text-[11px] font-medium text-[var(--color-text-muted)]">
                        {formatRelativeTime(item.createdAt, language)}
                      </p>
                    </div>
                  </button>
                )
              })}

              {inboxQuery.hasNextPage && (
                <div className="pt-2 text-center">
                  <button
                    type="button"
                    disabled={inboxQuery.isFetchingNextPage}
                    onClick={() => void inboxQuery.fetchNextPage()}
                    className="petdesk-pill motion-press border border-[var(--color-border)] bg-white px-5 py-2 text-xs font-bold text-[var(--color-text)] hover:border-[var(--color-primary)] disabled:opacity-60 cursor-pointer"
                  >
                    {inboxQuery.isFetchingNextPage
                      ? t('common.loading')
                      : t('notifications.loadOlder')}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  )
}
