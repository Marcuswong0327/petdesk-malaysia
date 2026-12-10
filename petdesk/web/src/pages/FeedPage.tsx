import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Bell, Loader2, PenSquare, Search, X } from 'lucide-react'
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../contexts/AuthContext'
import { useQuickAction } from '../contexts/QuickActionContext'
import { useNotifications } from '../contexts/NotificationContext'
import { api, type PostItem } from '../lib/api'
import { AppShell } from '../components/Layout/AppShell'
import { DashboardCard } from '../components/Feed/DashboardCard'
import { PostCard } from '../components/Feed/PostCard'
import { CreatePostModal } from '../components/Post/CreatePostModal'
import { PetEmptyStateEmoji } from '../components/Icons/PetEmoji'

export function FeedPage() {
  const { user } = useAuth()
  const { openSheet } = useQuickAction()
  const { unreadCount, openDrawer } = useNotifications()
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()
  const tab: 'all' | 'following' = searchParams.get('tab') === 'following' ? 'following' : 'all'
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchInput, setSearchInput] = useState('')
  const [submittedQuery, setSubmittedQuery] = useState('')
  const [composeOpen, setComposeOpen] = useState(false)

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
  })

  const likeMutation = useMutation({
    mutationFn: (post: PostItem) =>
      post.isLiked ? api.unlikePost(post.id) : api.likePost(post.id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['feed'] })
    },
  })

  const starMutation = useMutation({
    mutationFn: (post: PostItem) =>
      post.isStarred ? api.unstarPost(post.id) : api.starPost(post.id),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['feed'] }),
        queryClient.invalidateQueries({ queryKey: ['auth', 'me'] }),
        queryClient.invalidateQueries({ queryKey: ['my-stars'] }),
      ])
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (postId: string) => api.deletePost(postId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['feed'] }),
        queryClient.invalidateQueries({ queryKey: ['auth', 'me'] }),
      ])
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
          aria-label="Toggle search"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-[var(--color-text)] shadow-xs transition hover:text-[var(--color-primary)] cursor-pointer"
        >
          {searchOpen ? <X className="h-5 w-5" /> : <Search className="h-5 w-5" />}
        </button>

        <h1 className="font-heading text-lg font-extrabold text-[var(--color-text)]">
          Community
        </h1>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={openDrawer}
            aria-label="Open notifications"
            className="motion-press relative flex h-10 w-10 items-center justify-center rounded-full bg-white text-[var(--color-text)] shadow-xs transition hover:text-[var(--color-primary)] cursor-pointer"
          >
            <Bell className="h-5 w-5" />
            {unreadCount > 0 && (
              <span className="motion-pop absolute -right-0.5 -top-0.5 flex min-h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[var(--color-primary)] px-1 text-[10px] font-extrabold text-white ring-2 ring-[var(--color-bg)]">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setComposeOpen(true)}
            aria-label="Create post"
            className="motion-press flex h-10 w-10 items-center justify-center rounded-full bg-[var(--color-primary)] text-white shadow-xs transition hover:bg-[var(--color-primary-hover)] cursor-pointer"
          >
            <PenSquare className="h-5 w-5" />
          </button>
        </div>
      </header>

      {searchOpen && (
        <form onSubmit={handleSearchSubmit} className="mb-4 flex gap-2">
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search pet questions, tips, or posts..."
            className="petdesk-pill flex-1 border border-[var(--color-border)] bg-white px-4 py-2.5 text-sm focus:border-[var(--color-primary)] focus:outline-none"
          />
          <button
            type="submit"
            className="petdesk-pill bg-[var(--color-primary)] px-5 py-2.5 text-sm font-semibold text-white cursor-pointer"
          >
            Search
          </button>
        </form>
      )}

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
          All Posts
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
          Following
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
            Clear &ldquo;{submittedQuery}&rdquo;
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
            {feedQuery.error instanceof Error ? feedQuery.error.message : 'Could not load feed'}
          </p>
        </div>
      ) : posts.length === 0 ? (
        <div className="petdesk-card flex flex-col items-center p-8 text-center">
          <PetEmptyStateEmoji kind="feed" className="mb-3 h-16 w-16" />
          <p className="font-heading text-base font-bold text-[var(--color-text)]">
            {tab === 'following' ? 'No posts from people you follow yet' : 'No community posts yet'}
          </p>
          <p className="mt-1 text-sm text-[var(--color-text-muted)]">
            {tab === 'following'
              ? 'Open any post in All Posts and tap Follow to see their updates here.'
              : 'Be the first to share a photo or ask a pet care question!'}
          </p>
          <button
            type="button"
            onClick={() => setComposeOpen(true)}
            className="motion-press petdesk-pill mt-4 bg-[var(--color-primary)] px-6 py-2.5 text-sm font-bold text-white cursor-pointer"
          >
            Create First Post
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              currentUserId={user?.id ?? ''}
              onToggleLike={(p) => likeMutation.mutate(p)}
              onToggleStar={(p) => starMutation.mutate(p)}
              onDelete={(id) => deleteMutation.mutate(id)}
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
                {feedQuery.isFetchingNextPage ? 'Loading...' : 'Load more posts'}
              </button>
            </div>
          )}
        </div>
      )}

      <CreatePostModal open={composeOpen} onClose={() => setComposeOpen(false)} />
    </AppShell>
  )
}
