import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Loader2, UserCheck, UserPlus } from 'lucide-react'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../contexts/AuthContext'
import { api, type PostItem } from '../lib/api'
import { AppShell } from '../components/Layout/AppShell'
import { Avatar } from '../components/Common/Avatar'
import { PostCard } from '../components/Feed/PostCard'

export function UserProfilePage() {
  const { userId = '' } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { user: currentUser } = useAuth()

  const isOwnProfile = Boolean(currentUser && userId === currentUser.id)

  const profileQuery = useQuery({
    queryKey: ['user-profile', userId],
    queryFn: () => api.getUserProfile(userId),
    enabled: Boolean(userId) && !isOwnProfile,
  })

  const postsQuery = useInfiniteQuery({
    queryKey: ['user-posts', userId],
    queryFn: ({ pageParam }) => api.getUserPosts(userId, pageParam ?? undefined),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    enabled: Boolean(userId) && !isOwnProfile,
  })

  const followMutation = useMutation({
    mutationFn: (isFollowing: boolean) =>
      isFollowing ? api.unfollowUser(userId) : api.followUser(userId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['user-profile', userId] }),
        queryClient.invalidateQueries({ queryKey: ['user-posts', userId] }),
        queryClient.invalidateQueries({ queryKey: ['feed'] }),
        queryClient.invalidateQueries({ queryKey: ['auth', 'me'] }),
      ])
    },
  })

  const likeMutation = useMutation({
    mutationFn: (post: PostItem) =>
      post.isLiked ? api.unlikePost(post.id) : api.likePost(post.id),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['user-posts', userId] }),
        queryClient.invalidateQueries({ queryKey: ['feed'] }),
      ])
    },
  })

  const starMutation = useMutation({
    mutationFn: (post: PostItem) =>
      post.isStarred ? api.unstarPost(post.id) : api.starPost(post.id),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['user-posts', userId] }),
        queryClient.invalidateQueries({ queryKey: ['feed'] }),
        queryClient.invalidateQueries({ queryKey: ['auth', 'me'] }),
        queryClient.invalidateQueries({ queryKey: ['my-stars'] }),
      ])
    },
  })

  if (isOwnProfile) {
    return <Navigate to="/profile" replace />
  }

  const profile = profileQuery.data?.user
  const posts = postsQuery.data?.pages.flatMap((page) => page.items) ?? []

  return (
    <AppShell>
      {/* Top Bar */}
      <header className="sticky top-0 z-20 -mx-3 mb-4 flex items-center gap-3 bg-[var(--color-bg)]/95 px-3 py-2.5 backdrop-blur sm:-mx-6 sm:px-6">
        <button
          type="button"
          onClick={() => navigate(-1)}
          aria-label="Go back"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-[var(--color-text)] shadow-xs transition hover:text-[var(--color-primary)] cursor-pointer"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <h1 className="truncate font-heading text-lg font-extrabold text-[var(--color-text)]">
          {profile?.displayName ?? 'Profile'}
        </h1>
      </header>

      {profileQuery.isLoading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-[var(--color-primary)]" />
        </div>
      ) : !profile ? (
        <div className="petdesk-card p-8 text-center">
          <p className="font-heading text-base font-bold text-[var(--color-text)]">
            User not found
          </p>
          <button
            type="button"
            onClick={() => navigate('/feed')}
            className="petdesk-pill mt-4 bg-[var(--color-primary)] px-5 py-2 text-sm font-bold text-white cursor-pointer"
          >
            Back to Community
          </button>
        </div>
      ) : (
        <>
          <section className="petdesk-card p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-center gap-4 min-w-0">
                <Avatar name={profile.displayName} src={profile.avatarUrl} size="lg" />
                <div className="min-w-0">
                  <h2 className="truncate font-heading text-xl font-extrabold text-[var(--color-text)]">
                    {profile.displayName}
                  </h2>
                  {profile.bio && (
                    <p className="mt-1 text-sm text-[var(--color-text-soft)]">{profile.bio}</p>
                  )}
                </div>
              </div>

              <button
                type="button"
                disabled={followMutation.isPending}
                onClick={() => followMutation.mutate(profile.isFollowing)}
                className={`petdesk-pill inline-flex shrink-0 items-center gap-1.5 px-4 py-2 text-xs font-bold transition cursor-pointer ${
                  profile.isFollowing
                    ? 'border border-[var(--color-border)] bg-white text-[var(--color-text-soft)] hover:border-red-300 hover:text-red-500'
                    : 'bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-hover)]'
                }`}
              >
                {profile.isFollowing ? (
                  <>
                    <UserCheck className="h-3.5 w-3.5" />
                    Following
                  </>
                ) : (
                  <>
                    <UserPlus className="h-3.5 w-3.5" />
                    Follow
                  </>
                )}
              </button>
            </div>

            <div className="mt-5 grid grid-cols-3 gap-2 rounded-2xl bg-[var(--color-cream-soft)] p-3 text-center">
              <div>
                <p className="font-heading text-base font-bold text-[var(--color-primary)]">
                  {profile.postsCount}
                </p>
                <p className="text-[11px] font-semibold text-[var(--color-text-soft)]">Posts</p>
              </div>
              <div>
                <p className="font-heading text-base font-bold text-[var(--color-secondary-hover)]">
                  {profile.followersCount}
                </p>
                <p className="text-[11px] font-semibold text-[var(--color-text-soft)]">Followers</p>
              </div>
              <div>
                <p className="font-heading text-base font-bold text-[var(--color-text)]">
                  {profile.followingCount}
                </p>
                <p className="text-[11px] font-semibold text-[var(--color-text-soft)]">Following</p>
              </div>
            </div>
          </section>

          <h3 className="my-4 font-heading text-sm font-bold uppercase tracking-wide text-[var(--color-text-muted)]">
            Posts by {profile.displayName}
          </h3>

          {postsQuery.isLoading ? (
            <div className="flex justify-center py-10">
              <Loader2 className="h-6 w-6 animate-spin text-[var(--color-primary)]" />
            </div>
          ) : posts.length === 0 ? (
            <div className="petdesk-card p-8 text-center">
              <p className="font-heading text-sm font-bold text-[var(--color-text)]">
                No posts yet
              </p>
              <p className="mt-1 text-xs text-[var(--color-text-muted)]">
                {profile.displayName} hasn&apos;t shared any community posts yet.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {posts.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  currentUserId={currentUser?.id ?? ''}
                  onToggleLike={(p) => likeMutation.mutate(p)}
                  onToggleStar={(p) => starMutation.mutate(p)}
                />
              ))}

              {postsQuery.hasNextPage && (
                <div className="pt-2 text-center">
                  <button
                    type="button"
                    disabled={postsQuery.isFetchingNextPage}
                    onClick={() => void postsQuery.fetchNextPage()}
                    className="petdesk-pill border-2 border-[var(--color-border)] bg-white px-6 py-2 text-sm font-semibold text-[var(--color-text)] transition hover:border-[var(--color-primary)] disabled:opacity-60 cursor-pointer"
                  >
                    {postsQuery.isFetchingNextPage ? 'Loading...' : 'Load more posts'}
                  </button>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </AppShell>
  )
}
