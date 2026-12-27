import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Loader2, MessageCircle, UserCheck, UserPlus } from 'lucide-react'
import { useInfiniteQuery, useMutation, useQuery } from '@tanstack/react-query'
import { useAuth } from '../contexts/AuthContext'
import { useLanguage } from '../contexts/LanguageContext'
import { useToast } from '../contexts/ToastContext'
import { api } from '../lib/api'
import { useOptimisticSocialMutations } from '../hooks/useOptimisticSocialMutations'
import { AppShell } from '../components/Layout/AppShell'
import { Avatar } from '../components/Common/Avatar'
import { PostCard } from '../components/Feed/PostCard'

export function UserProfilePage() {
  const { userId = '' } = useParams()
  const navigate = useNavigate()
  const { user: currentUser } = useAuth()
  const { t } = useLanguage()
  const { showToast } = useToast()
  const { toggleFollow, toggleLike, toggleStar } = useOptimisticSocialMutations()

  const startMessageMutation = useMutation({
    mutationFn: () => api.startDirectConversation(userId),
    onSuccess: ({ conversation }) => {
      navigate(`/messages/${encodeURIComponent(conversation.id)}`)
    },
    onError: (err) => {
      showToast(err instanceof Error ? err.message : t('messages.startFailed'))
    },
  })

  const isOwnProfile = Boolean(currentUser && userId === currentUser.id)

  const profileQuery = useQuery({
    queryKey: ['user-profile', userId],
    queryFn: () => api.getUserProfile(userId),
    enabled: Boolean(userId) && !isOwnProfile,
    staleTime: 0,
    refetchOnMount: 'always',
  })

  const postsQuery = useInfiniteQuery({
    queryKey: ['user-posts', userId],
    queryFn: ({ pageParam }) => api.getUserPosts(userId, pageParam ?? undefined),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    enabled: Boolean(userId) && !isOwnProfile,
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
          aria-label={t('common.back')}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-[var(--color-text)] shadow-xs transition hover:text-[var(--color-primary)] cursor-pointer"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <h1 className="truncate font-heading text-lg font-extrabold text-[var(--color-text)]">
          {profile?.displayName ?? t('nav.profileShort')}
        </h1>
      </header>

      {profileQuery.isLoading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-[var(--color-primary)]" />
        </div>
      ) : !profile ? (
        <div className="petdesk-card p-8 text-center">
          <p className="font-heading text-base font-bold text-[var(--color-text)]">
            {t('userProfile.notFound')}
          </p>
          <button
            type="button"
            onClick={() => navigate('/feed')}
            className="petdesk-pill mt-4 bg-[var(--color-primary)] px-5 py-2 text-sm font-bold text-white cursor-pointer"
          >
            {t('userProfile.backToCommunity')}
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

              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  disabled={startMessageMutation.isPending}
                  onClick={() => startMessageMutation.mutate()}
                  className="motion-press petdesk-pill inline-flex shrink-0 items-center gap-1.5 border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-2 text-xs font-bold text-[var(--color-text)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)] disabled:opacity-60 cursor-pointer"
                >
                  {startMessageMutation.isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <MessageCircle className="h-3.5 w-3.5" />
                  )}
                  {t('messages.messageButton')}
                </button>

                <button
                  type="button"
                  onClick={() => toggleFollow(userId, profile.isFollowing)}
                  className={`motion-press petdesk-pill inline-flex shrink-0 items-center gap-1.5 px-4 py-2 text-xs font-bold transition cursor-pointer ${
                    profile.isFollowing
                      ? 'border border-[var(--color-border)] bg-white text-[var(--color-text-soft)] hover:border-red-300 hover:text-red-500'
                      : 'bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-hover)]'
                  }`}
                >
                  {profile.isFollowing ? (
                    <>
                      <UserCheck className="h-3.5 w-3.5" />
                      {t('userProfile.following')}
                    </>
                  ) : (
                    <>
                      <UserPlus className="h-3.5 w-3.5" />
                      {t('userProfile.follow')}
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-3 gap-2 rounded-2xl bg-[var(--color-cream-soft)] p-3 text-center">
              <div className="py-0.5">
                <p className="font-heading text-base font-bold text-[var(--color-text)]">
                  {profile.followingCount}
                </p>
                <p className="text-[11px] font-semibold leading-tight text-[var(--color-text-soft)]">
                  {t('profile.stats.following')}
                </p>
              </div>
              <div className="py-0.5">
                <p className="font-heading text-base font-bold text-[var(--color-secondary-hover)]">
                  {profile.followersCount}
                </p>
                <p className="text-[11px] font-semibold leading-tight text-[var(--color-text-soft)]">
                  {t('profile.stats.followers')}
                </p>
              </div>
              <div className="py-0.5">
                <p className="font-heading text-base font-bold text-[var(--color-primary)]">
                  {profile.likesAndCollectionsCount ?? 0}
                </p>
                <p className="text-[11px] font-semibold leading-tight text-[var(--color-text-soft)]">
                  {t('profile.stats.likesAndCollections')}
                </p>
              </div>
            </div>
          </section>

          <h3 className="my-4 font-heading text-sm font-bold uppercase tracking-wide text-[var(--color-text-muted)]">
            {t('userProfile.postsHeading', { name: profile.displayName })}
          </h3>

          {postsQuery.isLoading ? (
            <div className="flex justify-center py-10">
              <Loader2 className="h-6 w-6 animate-spin text-[var(--color-primary)]" />
            </div>
          ) : posts.length === 0 ? (
            <div className="petdesk-card p-8 text-center">
              <p className="font-heading text-sm font-bold text-[var(--color-text)]">
                {t('userProfile.noPosts')}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {posts.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  currentUserId={currentUser?.id ?? ''}
                  onToggleLike={toggleLike}
                  onToggleStar={toggleStar}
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
                    {postsQuery.isFetchingNextPage
                      ? t('common.loading')
                      : t('userProfile.loadMorePosts')}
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
