import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Camera,
  ChevronRight,
  Edit3,
  Flame,
  Gift,
  Images,
  Inbox,
  Loader2,
  LogOut,
  Megaphone,
  MessageSquarePlus,
  PawPrint,
  Pencil,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { PostNoteColorIcon, StarCollectionIcon } from '../components/Icons/PetColorIcons'
import { PetEmptyStateEmoji } from '../components/Icons/PetEmoji'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../contexts/AuthContext'
import { useLanguage } from '../contexts/LanguageContext'
import { useFeedback } from '../contexts/FeedbackContext'
import { useQuickAction } from '../contexts/QuickActionContext'
import { useToast } from '../contexts/ToastContext'
import { useAdminFeedbackUnreadCount } from '../hooks/useAdminFeedbackUnreadCount'
import { useAdminPlusPendingCount } from '../hooks/useAdminPlusPendingCount'
import { api, uploadPhotoFile } from '../lib/api'
import { preloadImageUrl } from '../lib/imageCompression'
import {
  patchAuthMe,
  restoreQueryCaches,
  snapshotQueryCaches,
  type QuerySnapshot,
} from '../lib/optimisticCache'
import { useOptimisticSocialMutations } from '../hooks/useOptimisticSocialMutations'
import { AppShell } from '../components/Layout/AppShell'
import { Avatar } from '../components/Common/Avatar'
import { PostCard } from '../components/Feed/PostCard'
import { NotificationSettingsCard } from '../components/Notifications/NotificationSettingsCard'
import { AppearanceSettingsCard } from '../components/Profile/AppearanceSettingsCard'
import { LanguageSettingsCard } from '../components/Profile/LanguageSettingsCard'
import { GallerySection } from '../components/Gallery/GallerySection'

export function ProfilePage() {
  const { user, signOut } = useAuth()
  const { intlLocale, t } = useLanguage()
  const { openFeedback } = useFeedback()
  const { pets } = useQuickAction()
  const adminFeedbackUnreadCount = useAdminFeedbackUnreadCount()
  const adminPlusPendingCount = useAdminPlusPendingCount()
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const { toggleLike, toggleStar, deletePost } = useOptimisticSocialMutations()
  const [searchParams, setSearchParams] = useSearchParams()
  const rawTab = searchParams.get('tab')
  const activeTab: 'posts' | 'saved' | 'gallery' =
    rawTab === 'saved' ? 'saved' : rawTab === 'gallery' ? 'gallery' : 'posts'

  const [editing, setEditing] = useState(false)
  const [displayName, setDisplayName] = useState(user?.displayName ?? '')
  const [bio, setBio] = useState(user?.bio ?? '')
  const [avatarUploading, setAvatarUploading] = useState(false)
  const [avatarPreviewUrl, setAvatarPreviewUrl] = useState<string | null>(null)
  const avatarInputRef = useRef<HTMLInputElement | null>(null)

  // Keep own profile stats (Following, Followers, Likes & Collections, Rewards) synced on every visit
  useQuery({
    queryKey: ['profile', 'me', user?.id ?? null],
    queryFn: async () => {
      const res = await api.getMe()
      patchAuthMe(queryClient, () => res.user)
      return res.user
    },
    enabled: Boolean(user?.id),
    staleTime: 0,
    refetchOnMount: 'always',
  })

  const myPostsQuery = useInfiniteQuery({
    queryKey: ['my-posts'],
    queryFn: ({ pageParam }) => api.getMyPosts(pageParam ?? undefined),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    enabled: activeTab === 'posts',
  })

  const myStarsQuery = useInfiniteQuery({
    queryKey: ['my-stars'],
    queryFn: ({ pageParam }) => api.getMyStars(pageParam ?? undefined),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    enabled: activeTab === 'saved',
  })

  const updateProfileMutation = useMutation<
    { user: NonNullable<typeof user> },
    Error,
    { displayName?: string; bio: string | null },
    { snapshot: QuerySnapshot }
  >({
    mutationFn: (payload) => api.patchMe(payload),
    onMutate: async (payload) => {
      await Promise.all([
        queryClient.cancelQueries({ queryKey: ['auth', 'me'] }),
        queryClient.cancelQueries({ queryKey: ['profile', 'me'] }),
      ])
      const snapshot = snapshotQueryCaches(queryClient, [['auth', 'me']])
      patchAuthMe(queryClient, (me) => ({
        ...me,
        ...(payload.displayName ? { displayName: payload.displayName } : {}),
        bio: payload.bio,
      }))
      setEditing(false)
      return { snapshot }
    },
    onSuccess: ({ user: updatedUser }) => {
      patchAuthMe(queryClient, () => updatedUser)
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.snapshot) {
        restoreQueryCaches(queryClient, ctx.snapshot)
      }
      showToast(err instanceof Error ? err.message : t('profile.updateFailed'))
    },
  })

  const currentQuery = activeTab === 'saved' ? myStarsQuery : myPostsQuery
  const items = currentQuery.data?.pages.flatMap((p) => p.items) ?? []

  const handleSaveProfile = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    updateProfileMutation.mutate({
      displayName: displayName.trim() || undefined,
      bio: bio.trim() || null,
    })
  }

  const handleOpenAvatarPicker = () => {
    if (avatarUploading) return
    avatarInputRef.current?.click()
  }

  const handleAvatarFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || avatarUploading) return

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      showToast(t('profile.avatarTypeError'))
      return
    }
    if (file.size > 10 * 1024 * 1024) {
      showToast(t('profile.avatarSizeError'))
      return
    }

    const previewUrl = URL.createObjectURL(file)
    setAvatarPreviewUrl(previewUrl)
    setAvatarUploading(true)

    try {
      const uploaded = await uploadPhotoFile(file, 'avatars', { maxEdge: 512, quality: 0.85 })
      const { user: updatedUser } = await api.patchMe({ avatarUrl: uploaded.url })
      if (updatedUser.avatarUrl) {
        await preloadImageUrl(updatedUser.avatarUrl)
      }
      patchAuthMe(queryClient, () => updatedUser)
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ['profile', 'me'] }),
        queryClient.invalidateQueries({ queryKey: ['my-posts'] }),
        queryClient.invalidateQueries({ queryKey: ['my-stars'] }),
        queryClient.invalidateQueries({ queryKey: ['feed'] }),
        queryClient.invalidateQueries({ queryKey: ['pet-family'] }),
      ])
      showToast({ message: t('profile.avatarUpdated'), tone: 'success' })
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('profile.avatarUpdateFailed'))
    } finally {
      setAvatarUploading(false)
      setAvatarPreviewUrl(null)
      URL.revokeObjectURL(previewUrl)
    }
  }

  const handleRemoveAvatar = async () => {
    if (avatarUploading) return
    setAvatarUploading(true)
    try {
      const { user: updatedUser } = await api.patchMe({ avatarUrl: null })
      patchAuthMe(queryClient, () => updatedUser)
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ['profile', 'me'] }),
        queryClient.invalidateQueries({ queryKey: ['my-posts'] }),
        queryClient.invalidateQueries({ queryKey: ['my-stars'] }),
        queryClient.invalidateQueries({ queryKey: ['feed'] }),
        queryClient.invalidateQueries({ queryKey: ['pet-family'] }),
      ])
      showToast({ message: t('profile.avatarRemoved'), tone: 'success' })
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('profile.avatarUpdateFailed'))
    } finally {
      setAvatarUploading(false)
    }
  }

  return (
    <AppShell>
      {/* Profile Header Card */}
      {user && (
        <section className="petdesk-card p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="relative shrink-0">
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => void handleAvatarFileChange(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={avatarUploading}
                  onClick={handleOpenAvatarPicker}
                  aria-label={t('profile.changeAvatarAria')}
                  className="motion-press group relative block rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-surface)] disabled:cursor-wait cursor-pointer"
                >
                  <Avatar
                    name={user.displayName}
                    src={avatarPreviewUrl ?? user.avatarUrl}
                    size="lg"
                  />
                  {avatarUploading && (
                    <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/45">
                      <Loader2 className="h-5 w-5 animate-spin text-white" />
                    </span>
                  )}
                  <span
                    aria-hidden="true"
                    className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-[var(--color-surface)] bg-[var(--color-primary)] text-white shadow-sm transition group-hover:bg-[var(--color-primary-hover)]"
                  >
                    <Pencil className="h-3 w-3" />
                  </span>
                </button>
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <h1 className="font-heading text-xl font-extrabold text-[var(--color-text)]">
                    {user.displayName}
                  </h1>
                  {(user.plan === 'PLUS' || user.plan === 'PRO') && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-[#F5842B] to-[#E56817] px-2 py-0.5 text-[10px] font-extrabold text-white shadow-2xs">
                      <Sparkles className="h-2.5 w-2.5" />
                      Plus
                    </span>
                  )}
                </div>
                {user.email && (
                  <p className="text-xs text-[var(--color-text-muted)]">{user.email}</p>
                )}
                {user.bio && (
                  <p className="mt-1.5 text-sm text-[var(--color-text-soft)]">{user.bio}</p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {user.isAdmin && (
                <>
                  <Link
                    to="/admin/broadcasts"
                    className="petdesk-pill motion-press inline-flex items-center gap-1.5 bg-[var(--color-primary)] px-3.5 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-[var(--color-primary-hover)]"
                  >
                    <Megaphone className="h-3.5 w-3.5" />
                    Broadcast Studio
                  </Link>
                  <Link
                    to="/admin/referrals"
                    className="petdesk-pill motion-press inline-flex items-center gap-1.5 bg-[var(--color-secondary)] px-3.5 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-[var(--color-secondary-hover)]"
                  >
                    <Gift className="h-3.5 w-3.5" />
                    Referrals
                  </Link>
                  <Link
                    to="/admin/rewards"
                    className="petdesk-pill motion-press inline-flex items-center gap-1.5 bg-amber-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-amber-700"
                  >
                    <Gift className="h-3.5 w-3.5" />
                    Rewards Admin
                  </Link>
                  <Link
                    to="/admin/plus"
                    className="petdesk-pill motion-press inline-flex items-center gap-1.5 bg-gradient-to-r from-[#F5842B] to-[#E56817] px-3.5 py-1.5 text-xs font-bold text-[#ffffff] shadow-xs hover:brightness-105"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Plus Admin
                    {adminPlusPendingCount > 0 && (
                      <span className="rounded-full bg-[#ffffff] px-1.5 py-0.2 text-[10px] font-extrabold text-[#E56817]">
                        {adminPlusPendingCount > 99 ? '99+' : adminPlusPendingCount}
                      </span>
                    )}
                  </Link>
                  <Link
                    to="/admin/feedback"
                    className="petdesk-pill motion-press inline-flex items-center gap-1.5 bg-teal-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-teal-700"
                  >
                    <Inbox className="h-3.5 w-3.5" />
                    Feedback
                    {adminFeedbackUnreadCount > 0 && (
                      <span className="rounded-full bg-[#ffffff] px-1.5 py-0.2 text-[10px] font-extrabold text-teal-700">
                        {adminFeedbackUnreadCount > 99 ? '99+' : adminFeedbackUnreadCount}
                      </span>
                    )}
                  </Link>
                </>
              )}
              <button
                type="button"
                onClick={() => {
                  setDisplayName(user.displayName)
                  setBio(user.bio ?? '')
                  setEditing((prev) => !prev)
                }}
                className="petdesk-pill motion-press inline-flex items-center gap-1.5 border border-[var(--color-border)] bg-white px-3.5 py-1.5 text-xs font-bold text-[var(--color-text)] hover:border-[var(--color-primary)] cursor-pointer"
              >
                <Edit3 className="h-3.5 w-3.5" />
                {t('profile.edit')}
              </button>
              <button
                type="button"
                onClick={() => void signOut()}
                className="petdesk-pill motion-press inline-flex items-center gap-1.5 border border-red-200 bg-red-50 px-3.5 py-1.5 text-xs font-bold text-red-600 hover:bg-red-100 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                {t('profile.signOut')}
              </button>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-3 gap-2 rounded-2xl bg-[var(--color-cream-soft)] p-3 text-center">
            <Link
              to="/feed?tab=following"
              className="motion-press rounded-xl py-0.5 transition hover:bg-[var(--color-surface)]"
            >
              <p className="font-heading text-base font-bold text-[var(--color-text)]">
                {user.followingCount}
              </p>
              <p className="text-[11px] font-semibold leading-tight text-[var(--color-text-soft)]">
                {t('profile.stats.following')}
              </p>
            </Link>
            <div className="py-0.5">
              <p className="font-heading text-base font-bold text-[var(--color-secondary-hover)]">
                {user.followersCount}
              </p>
              <p className="text-[11px] font-semibold leading-tight text-[var(--color-text-soft)]">
                {t('profile.stats.followers')}
              </p>
            </div>
            <div className="py-0.5">
              <p className="font-heading text-base font-bold text-[var(--color-primary)]">
                {user.likesAndCollectionsCount ?? 0}
              </p>
              <p className="text-[11px] font-semibold leading-tight text-[var(--color-text-soft)]">
                {t('profile.stats.likesAndCollections')}
              </p>
            </div>
          </div>

          {editing && (
            <form onSubmit={handleSaveProfile} className="mt-4 space-y-3 border-t border-[var(--color-divider)] pt-4">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={avatarUploading}
                  onClick={handleOpenAvatarPicker}
                  className="motion-press petdesk-pill inline-flex items-center gap-1.5 border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 text-xs font-bold text-[var(--color-text)] hover:border-[var(--color-primary)] disabled:opacity-60 cursor-pointer"
                >
                  <Camera className="h-3.5 w-3.5 text-[var(--color-primary)]" />
                  {t('profile.changePhoto')}
                </button>
                {user.avatarUrl && (
                  <button
                    type="button"
                    disabled={avatarUploading}
                    onClick={() => void handleRemoveAvatar()}
                    className="motion-press petdesk-pill inline-flex items-center gap-1.5 border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-600 hover:bg-red-100 disabled:opacity-60 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300 dark:hover:bg-red-500/25 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {t('profile.removePhoto')}
                  </button>
                )}
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--color-text-soft)]">
                  {t('profile.displayName')}
                </label>
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="petdesk-pill w-full border border-[var(--color-border)] px-4 py-2 text-sm focus:border-[var(--color-primary)] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--color-text-soft)]">
                  {t('profile.bio')}
                </label>
                <textarea
                  rows={2}
                  maxLength={240}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder={t('profile.bioPlaceholder')}
                  className="w-full rounded-2xl border border-[var(--color-border)] p-3 text-sm focus:border-[var(--color-primary)] focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="petdesk-pill px-4 py-2 text-xs font-bold text-[var(--color-text-muted)] cursor-pointer"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={updateProfileMutation.isPending}
                  className="petdesk-pill bg-[var(--color-primary)] px-5 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  {updateProfileMutation.isPending ? t('common.saving') : t('common.saveChanges')}
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      {/* Quick Navigation: My Pets & Rewards */}
      {user && (
        <div className="mt-4 grid grid-cols-2 gap-3">
          <Link
            to="/my-pets"
            className="petdesk-card motion-press group flex flex-col justify-between gap-3 p-4 text-left transition hover:border-[var(--color-secondary)]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#66C5BD] to-[#2AA89E] text-white shadow-xs">
                <PawPrint className="h-5 w-5" />
              </span>
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--color-cream-soft)] text-[var(--color-text-muted)] transition group-hover:text-[var(--color-secondary-hover)]">
                <ChevronRight className="h-4 w-4" />
              </span>
            </div>
            <div className="min-w-0">
              <p className="font-heading text-base font-extrabold text-[var(--color-text)]">
                {t('nav.myPets')}
              </p>
              {pets.length > 0 && (
                <p className="mt-0.5 truncate text-xs font-medium text-[var(--color-text-muted)]">
                  {t('profile.quickNav.myPetsCount', { count: pets.length })}
                </p>
              )}
            </div>
          </Link>

          <Link
            to="/rewards"
            className="petdesk-card motion-press group flex flex-col justify-between gap-3 p-4 text-left transition hover:border-[var(--color-primary)]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#FFA84C] to-[#F26B21] text-white shadow-xs">
                <Gift className="h-5 w-5" />
              </span>
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--color-cream-soft)] text-[var(--color-text-muted)] transition group-hover:text-[var(--color-primary)]">
                <ChevronRight className="h-4 w-4" />
              </span>
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <p className="font-heading text-base font-extrabold text-[var(--color-text)]">
                  {t('nav.rewards')}
                </p>
                {(user.currentStreak ?? 0) > 0 && (
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                    <Flame className="h-2.5 w-2.5 text-amber-600 dark:text-amber-400" />
                    {user.currentStreak}d
                  </span>
                )}
              </div>
              {(user.pointsBalance ?? 0) > 0 && (
                <p className="mt-0.5 truncate text-xs font-medium text-[var(--color-text-muted)]">
                  {t('common.ptsValue', {
                    count: (user.pointsBalance ?? 0).toLocaleString(intlLocale),
                  })}
                </p>
              )}
            </div>
          </Link>

          <Link
            to="/plus"
            className="petdesk-card motion-press group col-span-2 flex items-center justify-between gap-3 border-amber-200/80 bg-gradient-to-r from-[#FFF8EE] to-[#FFF0DB] p-4 text-left transition hover:border-[var(--color-primary)] dark:border-amber-500/25 dark:from-[#2A2016] dark:to-[#221A12]"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#F5842B] to-[#E56817] text-white shadow-xs">
                <Sparkles className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="font-heading text-base font-extrabold text-[var(--color-text)]">
                    {t('plus.profileCardTitle')}
                  </p>
                  {user.plan === 'PLUS' || user.plan === 'PRO' ? (
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                      {t('plus.activeTitle')}
                    </span>
                  ) : (
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                      {t('plus.saveBadge')}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 truncate text-xs font-medium text-[var(--color-text-soft)]">
                  {user.plan === 'PLUS' || user.plan === 'PRO'
                    ? user.planExpiresAt
                      ? t('plus.profileCardActive', {
                          date: new Intl.DateTimeFormat(intlLocale, {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          }).format(new Date(user.planExpiresAt)),
                        })
                      : t('plus.profileCardLifetime')
                    : t('plus.profileCardSubtitle')}
                </p>
              </div>
            </div>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--color-surface)] text-[var(--color-text-muted)] shadow-2xs transition group-hover:text-[var(--color-primary)]">
              <ChevronRight className="h-4 w-4" />
            </span>
          </Link>
        </div>
      )}

      {/* My Posts / Saves / Gallery Tabs */}
      <div className="my-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setSearchParams({})}
          className={`motion-press petdesk-pill inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold transition sm:px-5 sm:text-sm cursor-pointer ${
            activeTab === 'posts'
              ? 'bg-[var(--color-secondary)] text-white'
              : 'border-2 border-[var(--color-border)] bg-white text-[var(--color-text-soft)]'
          }`}
        >
          <PostNoteColorIcon className="h-4 w-4 shrink-0 sm:h-4.5 sm:w-4.5" />
          {t('profile.tabs.myPosts')}
        </button>
        <button
          type="button"
          onClick={() => setSearchParams({ tab: 'gallery' })}
          className={`motion-press petdesk-pill inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold transition sm:px-5 sm:text-sm cursor-pointer ${
            activeTab === 'gallery'
              ? 'bg-[var(--color-secondary)] text-white'
              : 'border-2 border-[var(--color-border)] bg-white text-[var(--color-text-soft)]'
          }`}
        >
          <Images className="h-4 w-4 shrink-0 sm:h-4.5 sm:w-4.5" />
          {t('nav.growthGallery')}
        </button>
        <button
          type="button"
          onClick={() => setSearchParams({ tab: 'saved' })}
          className={`motion-press petdesk-pill inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold transition sm:px-5 sm:text-sm cursor-pointer ${
            activeTab === 'saved'
              ? 'bg-[var(--color-secondary)] text-white'
              : 'border-2 border-[var(--color-border)] bg-white text-[var(--color-text-soft)]'
          }`}
        >
          <StarCollectionIcon className="h-4 w-4 shrink-0 sm:h-4.5 sm:w-4.5" />
          {t('profile.tabs.savedCollections')}
        </button>
      </div>

      {activeTab === 'gallery' ? (
        <div key="gallery-tab" className="motion-page-enter">
          <GallerySection />
        </div>
      ) : currentQuery.isLoading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-[var(--color-primary)]" />
        </div>
      ) : items.length === 0 ? (
        <div className="petdesk-card flex flex-col items-center p-8 text-center">
          <PetEmptyStateEmoji kind={activeTab === 'saved' ? 'saved' : 'posts'} className="mb-3 h-14 w-14" />
          <p className="font-heading text-sm font-bold text-[var(--color-text)]">
            {activeTab === 'saved'
              ? t('profile.empty.savedTitle')
              : t('profile.empty.postsTitle')}
          </p>
          <p className="mt-1 text-xs text-[var(--color-text-muted)]">
            {activeTab === 'saved'
              ? t('profile.empty.savedBody')
              : t('profile.empty.postsBody')}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              currentUserId={user?.id ?? ''}
              onToggleLike={toggleLike}
              onToggleStar={toggleStar}
              onDelete={activeTab === 'posts' ? (id) => deletePost(id) : undefined}
            />
          ))}
        </div>
      )}

      {user && activeTab === 'posts' && (
        <>
          {/* Compact App Feedback Entry */}
          <button
            type="button"
            onClick={openFeedback}
            className="petdesk-card motion-press mt-4 flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left hover:border-[var(--color-primary)] cursor-pointer"
          >
            <span className="flex min-w-0 items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
                <MessageSquarePlus className="h-4.5 w-4.5" />
              </span>
              <span className="min-w-0 font-heading text-sm font-extrabold text-[var(--color-text)]">
                {t('feedback.title')}
              </span>
            </span>
            <ChevronRight className="h-4.5 w-4.5 shrink-0 text-[var(--color-text-muted)]" />
          </button>

          {/* Appearance (Light / Dark / System) */}
          <AppearanceSettingsCard />

          {/* Language (English / 中文 / Bahasa Melayu) */}
          <LanguageSettingsCard />

          {/* Notification Preferences & Home Screen Setup */}
          <NotificationSettingsCard />
        </>
      )}
    </AppShell>
  )
}
