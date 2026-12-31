import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Bell, Loader2, MessageSquarePlus, Search, Sparkles, X } from 'lucide-react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { useAuth } from '../contexts/AuthContext'
import { useLanguage } from '../contexts/LanguageContext'
import { useQuickAction } from '../contexts/QuickActionContext'
import { useNotifications } from '../contexts/NotificationContext'
import { useFeedback } from '../contexts/FeedbackContext'
import { api } from '../lib/api'
import { shouldAutoPollFeed } from '../lib/pullToRefresh'
import { useOptimisticSocialMutations } from '../hooks/useOptimisticSocialMutations'
import { AppShell } from '../components/Layout/AppShell'
import { DashboardCard } from '../components/Feed/DashboardCard'
import { NewYear2027Banner } from '../components/Feed/NewYear2027Banner'
import { StarterQuestsBanner } from '../components/Feed/StarterQuestsBanner'
import { ReferralCodeNudge } from '../components/Feed/ReferralCodeNudge'
import { PostCard } from '../components/Feed/PostCard'
import { CreatePostModal } from '../components/Post/CreatePostModal'
import { PetEmptyStateEmoji } from '../components/Icons/PetEmoji'

export function FeedPage() {
  const { user } = useAuth()
  const { t } = useLanguage()
  const { openSheet } = useQuickAction()
  const { unreadCount, openDrawer } = useNotifications()
  const { openFeedback } = useFeedback()
  const { toggleLike, toggleStar, deletePost } = useOptimisticSocialMutations()
  const [searchParams, setSearchParams] = useSearchParams()
  const tab: 'all' | 'following' = searchParams.get('tab') === 'following' ? 'following' : 'all'
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchInput, setSearchInput] = useState('')
  const [submittedQuery, setSubmittedQuery] = useState('')
  const [composeOpen, setComposeOpen] = useState(false)
  const composeFromUrl = searchParams.get('compose') === '1'
  const isComposeOpen = composeOpen || composeFromUrl

  const handleCloseCompose = () => {
    setComposeOpen(false)
    if (composeFromUrl) {
      const next = new URLSearchParams(searchParams)
      next.delete('compose')
      setSearchParams(next, { replace: true })
    }
  }

  const setTab = (nextTab: 'all' | 'following') => {
    if (nextTab === 'following') {
      setSearchParams({ tab: 'following' })
    } else {
      setSearchParams({})
    }
  }

  const feedQuery = useInfiniteQuery({
    queryKey: ['feed', tab, submittedQuery],
    queryFn: ({ pageParam }) =>
      api.getFeed({
        tab,
        q: submittedQuery || undefined,
        cursor: pageParam ?? undefined,
        limit: 20,
      }),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    refetchOnMount: tab === 'following' ? 'always' : true,
    refetchInterval: (query) => {
      const pages = query.state.data?.pages ?? []
      const hasOptimisticItems = pages.some((page) =>
        page.items.some((item) => Boolean(item._optimistic)),
      )
      return shouldAutoPollFeed({
        pageCount: pages.length,
        hasOptimisticItems,
        isSearchActive: Boolean(submittedQuery),
      })
        ? 20_000
        : false
    },
  })

  const posts = feedQuery.data?.pages.flatMap((page) => page.items) ?? []

  const handleSearchSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setSubmittedQuery(searchInput.trim())
  }

  return (
    <AppShell>
      {/* Top Bar */}
      <header className="sticky top-0 z-20 -mx-3 mb-4 flex items-center justify-between gap-2 bg-[var(--color-bg)]/95 px-3 py-2.5 backdrop-blur sm:-mx-6 sm:px-6">
        <button
          type="button"
          onClick={() => {
            setSearchOpen((prev) => !prev)
            if (searchOpen) {
              setSearchInput('')
              setSubmittedQuery('')
            }
          }}
          aria-label={t('feed.toggleSearchAria')}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-[var(--color-text)] shadow-xs transition hover:text-[var(--color-primary)] cursor-pointer"
        >
          {searchOpen ? <X className="h-5 w-5" /> : <Search className="h-5 w-5" />}
        </button>

        <div className="flex min-w-0 items-center gap-1.5">
          <h1 className="truncate font-heading text-lg font-extrabold text-[var(--color-text)]">
            {t('nav.community')}
          </h1>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-300/80 bg-amber-100/80 px-2 py-0.5 text-[10px] font-extrabold text-amber-900 dark:border-amber-500/35 dark:bg-amber-500/20 dark:text-amber-300">
            <Sparkles className="motion-ny-twinkle h-2.5 w-2.5" />
            {t('newYear2027.badge')}
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={openFeedback}
            aria-label={t('feedback.openAria')}
            title={t('feedback.title')}
            className="motion-press flex h-9 w-9 items-center justify-center rounded-full bg-white text-[var(--color-text)] shadow-xs transition hover:text-[var(--color-primary)] sm:h-10 sm:w-10 cursor-pointer"
          >
            <MessageSquarePlus className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={openDrawer}
            aria-label={t('feed.openNotificationsAria')}
            className="motion-press relative flex h-9 w-9 items-center justify-center rounded-full bg-[var(--color-primary)] text-white shadow-xs transition hover:bg-[var(--color-primary-hover)] sm:h-10 sm:w-10 cursor-pointer"
          >
            <Bell className="h-5 w-5" />
            {unreadCount > 0 && (
              <span className="motion-pop absolute -right-0.5 -top-0.5 flex min-h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-extrabold text-white ring-2 ring-[var(--color-bg)]">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>
        </div>
      </header>

      {searchOpen && (
        <form onSubmit={handleSearchSubmit} className="mb-4 flex gap-2">
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder={t('feed.searchPlaceholder')}
            className="petdesk-pill flex-1 border border-[var(--color-border)] bg-white px-4 py-2.5 text-sm focus:border-[var(--color-primary)] focus:outline-none"
          />
          <button
            type="submit"
            className="petdesk-pill bg-[var(--color-primary)] px-5 py-2.5 text-sm font-semibold text-white cursor-pointer"
          >
            {t('common.search')}
          </button>
        </form>
      )}

      {/* Festive Happy New Year 2027 Banner */}
      {user && <NewYear2027Banner onOpenCompose={() => setComposeOpen(true)} />}

      {/* Compact Personal Dashboard Card */}
      {user && (
        <div className="mb-4">
          <DashboardCard
            user={user}
            onOpenCompose={() => setComposeOpen(true)}
            onOpenReminder={() => openSheet({ initialView: 'reminder-category' })}
          />
        </div>
      )}

      {/* Visible Starter Quests & Rewards Guidance Banner */}
      {user && <StarterQuestsBanner />}

      {/* Compact 1-line referral code prompt for unlinked accounts */}
      {user && !user.referredById && <ReferralCodeNudge key={user.id} userId={user.id} />}

      {/* Feed Filter Pills (Brand Mint Teal #66C5BD active pill) */}
      <div className="mb-4 flex items-center gap-2.5">
        <button
          type="button"
          onClick={() => setTab('all')}
          className={`petdesk-pill px-5 py-2 text-sm font-bold transition cursor-pointer ${
            tab === 'all'
              ? 'bg-[var(--color-secondary)] text-white shadow-xs'
              : 'border-2 border-[var(--color-border)] bg-white text-[var(--color-text-soft)] hover:border-[var(--color-primary)]'
          }`}
        >
          {t('feed.allPosts')}
        </button>
        <button
          type="button"
          onClick={() => setTab('following')}
          className={`petdesk-pill px-5 py-2 text-sm font-bold transition cursor-pointer ${
            tab === 'following'
              ? 'bg-[var(--color-secondary)] text-white shadow-xs'
              : 'border-2 border-[var(--color-border)] bg-white text-[var(--color-text-soft)] hover:border-[var(--color-primary)]'
          }`}
        >
          {t('feed.following')}
        </button>
        {submittedQuery && (
          <button
            type="button"
            onClick={() => {
              setSearchInput('')
              setSubmittedQuery('')
            }}
            className="ml-auto text-xs font-semibold text-[var(--color-primary)] hover:underline cursor-pointer"
          >
            {t('feed.clearSearch', { query: submittedQuery })}
          </button>
        )}
      </div>

      {/* Feed List */}
      {feedQuery.isLoading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-[var(--color-primary)]" />
        </div>
      ) : feedQuery.isError ? (
        <div className="petdesk-card p-6 text-center">
          <p className="text-sm font-semibold text-red-500">
            {feedQuery.error instanceof Error ? feedQuery.error.message : t('feed.loadError')}
          </p>
        </div>
      ) : posts.length === 0 ? (
        <div className="petdesk-card flex flex-col items-center p-8 text-center">
          <PetEmptyStateEmoji kind="feed" className="mb-3 h-16 w-16" />
          <p className="font-heading text-base font-bold text-[var(--color-text)]">
            {tab === 'following' ? t('feed.emptyFollowingTitle') : t('feed.emptyAllTitle')}
          </p>
          <p className="mt-1 text-sm text-[var(--color-text-muted)]">
            {tab === 'following' ? t('feed.emptyFollowingBody') : t('feed.emptyAllBody')}
          </p>
          <button
            type="button"
            onClick={() => setComposeOpen(true)}
            className="motion-press petdesk-pill mt-4 bg-[var(--color-primary)] px-6 py-2.5 text-sm font-bold text-white cursor-pointer"
          >
            {t('feed.createFirstPost')}
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              currentUserId={user?.id ?? ''}
              onToggleLike={toggleLike}
              onToggleStar={toggleStar}
              onDelete={(id) => deletePost(id)}
            />
          ))}

          {feedQuery.hasNextPage && (
            <div className="pt-2 text-center">
              <button
                type="button"
                disabled={feedQuery.isFetchingNextPage}
                onClick={() => void feedQuery.fetchNextPage()}
                className="petdesk-pill border-2 border-[var(--color-border)] bg-white px-6 py-2 text-sm font-semibold text-[var(--color-text)] transition hover:border-[var(--color-primary)] disabled:opacity-60 cursor-pointer"
              >
                {feedQuery.isFetchingNextPage ? t('common.loading') : t('feed.loadMorePosts')}
              </button>
            </div>
          )}
        </div>
      )}

      <CreatePostModal open={isComposeOpen} onClose={handleCloseCompose} />
    </AppShell>
  )
}
