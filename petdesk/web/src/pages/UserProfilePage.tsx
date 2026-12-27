import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  Globe,
  Images,
  Loader2,
  MessageCircle,
  Share2,
  UserCheck,
  UserPlus,
} from 'lucide-react'
import { useInfiniteQuery, useMutation, useQuery } from '@tanstack/react-query'
import { useAuth } from '../contexts/AuthContext'
import { useLanguage } from '../contexts/LanguageContext'
import { useToast } from '../contexts/ToastContext'
import { api } from '../lib/api'
import { getLocalizedSpeciesLabel } from '../i18n'
import { formatShortMonthYear } from '../lib/galleryUtils'
import { hasCustomPetAvatar } from '../lib/mochiAvatar'
import { useOptimisticSocialMutations } from '../hooks/useOptimisticSocialMutations'
import { AppShell } from '../components/Layout/AppShell'
import { Avatar } from '../components/Common/Avatar'
import { PostCard } from '../components/Feed/PostCard'
import { BirthdayCakeColorIcon, PostNoteColorIcon } from '../components/Icons/PetColorIcons'
import { PetAvatar } from '../components/Pets/PetAvatar'
import { buildPublicGalleryUrl } from '../components/Gallery/GalleryShareSheet'
import { PublicGalleryTimeline } from '../components/Gallery/PublicGalleryTimeline'

export function UserProfilePage() {
  const { userId = '' } = useParams()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { user: currentUser } = useAuth()
  const { language, t } = useLanguage()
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

  const profile = profileQuery.data?.user
  const publicGalleryPets = profile?.publicGalleryPets ?? []
  const hasPublicGallery = publicGalleryPets.length > 0
  const requestedTab = searchParams.get('tab')
  const activeTab: 'posts' | 'gallery' =
    requestedTab === 'gallery' && hasPublicGallery ? 'gallery' : 'posts'

  const requestedPetId = searchParams.get('petId')
  const activePublicPet =
    publicGalleryPets.find((p) => p.id === requestedPetId) ?? publicGalleryPets[0] ?? null

  const postsQuery = useInfiniteQuery({
    queryKey: ['user-posts', userId],
    queryFn: ({ pageParam }) => api.getUserPosts(userId, pageParam ?? undefined),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    enabled: Boolean(userId) && !isOwnProfile && activeTab === 'posts',
  })

  if (isOwnProfile) {
    return <Navigate to="/profile" replace />
  }

  const posts = postsQuery.data?.pages.flatMap((page) => page.items) ?? []

  const handleSharePetGallery = async (petId: string, petName: string) => {
    const url = buildPublicGalleryUrl(petId)
    const text = t('gallery.sharePublicMessage', { name: petName, link: url })
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: t('gallery.sharePublicTitle', { name: petName }),
          text,
          url,
        })
        return
      } catch {
        // Fall through to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(url)
      showToast({ message: t('gallery.publicLinkCopied'), tone: 'success' })
    } catch {
      showToast({ message: url, tone: 'info' })
    }
  }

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

          {hasPublicGallery ? (
            <div className="my-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setSearchParams({})}
                className={`motion-press petdesk-pill inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold transition sm:px-5 sm:text-sm cursor-pointer ${
                  activeTab === 'posts'
                    ? 'bg-[var(--color-secondary)] text-white'
                    : 'border-2 border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-soft)]'
                }`}
              >
                <PostNoteColorIcon className="h-4 w-4 shrink-0 sm:h-4.5 sm:w-4.5" />
                {t('userProfile.tabs.posts')}
              </button>
              <button
                type="button"
                onClick={() =>
                  setSearchParams(
                    activePublicPet
                      ? { tab: 'gallery', petId: activePublicPet.id }
                      : { tab: 'gallery' },
                  )
                }
                className={`motion-press petdesk-pill inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold transition sm:px-5 sm:text-sm cursor-pointer ${
                  activeTab === 'gallery'
                    ? 'bg-[var(--color-secondary)] text-white'
                    : 'border-2 border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-soft)]'
                }`}
              >
                <Images className="h-4 w-4 shrink-0 sm:h-4.5 sm:w-4.5" />
                {t('userProfile.tabs.gallery')}
                {publicGalleryPets.length > 1 && (
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[10px] font-extrabold ${
                      activeTab === 'gallery'
                        ? 'bg-white/20 text-white'
                        : 'bg-[var(--color-cream-soft)] text-[var(--color-text-soft)]'
                    }`}
                  >
                    {publicGalleryPets.length}
                  </span>
                )}
              </button>
            </div>
          ) : (
            <h3 className="my-4 font-heading text-sm font-bold uppercase tracking-wide text-[var(--color-text-muted)]">
              {t('userProfile.postsHeading', { name: profile.displayName })}
            </h3>
          )}

          {activeTab === 'gallery' && activePublicPet ? (
            <div key="user-gallery-tab" className="motion-page-enter space-y-4">
              {/* Public Pet Selector & Header */}
              <section className="overflow-hidden rounded-3xl border border-[var(--color-divider)] bg-[var(--color-surface)] shadow-xs">
                <div className="bg-[var(--color-accent)] px-4 py-3.5 sm:px-5">
                  {publicGalleryPets.length > 1 && (
                    <div className="mb-3 flex flex-wrap items-center gap-2">
                      {publicGalleryPets.map((pet) => {
                        const selected = pet.id === activePublicPet.id
                        return (
                          <button
                            key={pet.id}
                            type="button"
                            onClick={() => setSearchParams({ tab: 'gallery', petId: pet.id })}
                            className={`motion-press petdesk-pill inline-flex items-center gap-2 py-1 pl-1.5 pr-3 text-xs font-bold shadow-xs cursor-pointer ${
                              selected
                                ? 'bg-[var(--color-primary)] text-white'
                                : 'bg-[var(--color-surface)] text-[var(--color-text)] hover:opacity-95'
                            }`}
                          >
                            <PetAvatar
                              pet={pet}
                              size="xs"
                              shape="rounded"
                              fallback="emoji"
                              ring={hasCustomPetAvatar(pet.avatarUrl)}
                            />
                            <span>{pet.name}</span>
                            <span
                              className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                                selected
                                  ? 'bg-white/20 text-white'
                                  : 'bg-[var(--color-cream-soft)] text-[var(--color-text-soft)]'
                              }`}
                            >
                              {pet.photoCount}
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <PetAvatar
                        pet={activePublicPet}
                        size="md"
                        shape="squircle"
                        fallback="emoji"
                        ring={hasCustomPetAvatar(activePublicPet.avatarUrl)}
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="truncate font-heading text-base font-extrabold text-[var(--color-text)]">
                            {activePublicPet.name}
                          </h3>
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white dark:bg-emerald-500">
                            <Globe className="h-2.5 w-2.5" />
                            {t('gallery.visibilityPublic')}
                          </span>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-[var(--color-text-soft)]">
                          <span className="rounded-full bg-[var(--color-surface)] px-2 py-0.5 text-[10px] font-bold text-[var(--color-text)]">
                            {getLocalizedSpeciesLabel(language, activePublicPet.species)}
                          </span>
                          {activePublicPet.breed && <span>{activePublicPet.breed}</span>}
                          {activePublicPet.birthdate && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-surface)] px-2 py-0.5 text-[10px] font-bold text-[var(--color-text)]">
                              <BirthdayCakeColorIcon className="h-3 w-3 shrink-0" />
                              {t('pets.born', {
                                date: formatShortMonthYear(activePublicPet.birthdate, language),
                              })}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        void handleSharePetGallery(activePublicPet.id, activePublicPet.name)
                      }
                      className="motion-press petdesk-pill inline-flex items-center gap-1.5 bg-[var(--color-surface)] px-3 py-1.5 text-xs font-bold text-[var(--color-text)] shadow-xs hover:text-[var(--color-primary)] cursor-pointer"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      {t('gallery.sharePublicLink')}
                    </button>
                  </div>
                </div>
              </section>

              <PublicGalleryTimeline
                petId={activePublicPet.id}
                fallbackPetName={activePublicPet.name}
                fallbackBirthdate={activePublicPet.birthdate}
              />
            </div>
          ) : postsQuery.isLoading ? (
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
