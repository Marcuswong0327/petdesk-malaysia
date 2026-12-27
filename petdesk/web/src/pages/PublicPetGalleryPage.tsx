import { Link, useParams } from 'react-router-dom'
import { AlertCircle, Globe, Loader2, PawPrint, Share2 } from 'lucide-react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { api } from '../lib/api'
import { useAuth } from '../contexts/AuthContext'
import { useLanguage } from '../contexts/LanguageContext'
import { useToast } from '../contexts/ToastContext'
import { getLocalizedSpeciesLabel } from '../i18n'
import { formatShortMonthYear } from '../lib/galleryUtils'
import { hasCustomPetAvatar } from '../lib/mochiAvatar'
import { Avatar } from '../components/Common/Avatar'
import { PetAvatar } from '../components/Pets/PetAvatar'
import { BirthdayCakeColorIcon } from '../components/Icons/PetColorIcons'
import { buildPublicGalleryUrl } from '../components/Gallery/GalleryShareSheet'
import { PublicGalleryTimeline } from '../components/Gallery/PublicGalleryTimeline'

export function PublicPetGalleryPage() {
  const { petId = '' } = useParams<{ petId: string }>()
  const { isAuthenticated } = useAuth()
  const { language, t } = useLanguage()
  const { showToast } = useToast()

  // Shares the exact same React Query cache key as PublicGalleryTimeline so no duplicate fetch happens
  const galleryQuery = useInfiniteQuery({
    queryKey: ['public-gallery', petId],
    queryFn: ({ pageParam }) =>
      api.getPublicGallery({
        petId,
        cursor: pageParam ?? undefined,
        limit: 60,
      }),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    enabled: Boolean(petId.trim()),
    retry: false,
    staleTime: 60_000,
  })

  const firstPage = galleryQuery.data?.pages[0]
  const pet = firstPage?.pet
  const owner = firstPage?.owner
  const totalPhotos = firstPage?.totalPhotos ?? 0

  const handleShare = async () => {
    if (!pet) return
    const url = buildPublicGalleryUrl(pet.id)
    const text = t('gallery.sharePublicMessage', { name: pet.name, link: url })
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: t('gallery.sharePublicTitle', { name: pet.name }),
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
    <div className="min-h-dvh bg-[var(--color-bg)] px-3 py-4 sm:px-6 sm:py-6">
      {/* Standalone Public Header */}
      <div className="mx-auto mb-4 flex max-w-3xl flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--color-divider)] bg-[var(--color-surface)] px-4 py-3 shadow-2xs">
        <Link to={isAuthenticated ? '/feed' : '/login'} className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--color-primary)] text-white">
            <PawPrint className="h-4 w-4" />
          </span>
          <div>
            <p className="font-heading text-sm font-extrabold text-[var(--color-text)]">
              PetDesk
            </p>
            <p className="text-[10px] font-semibold text-[var(--color-text-muted)]">
              {t('nav.growthGallery')}
            </p>
          </div>
        </Link>

        <div className="flex items-center gap-2">
          {pet && (
            <button
              type="button"
              onClick={() => void handleShare()}
              className="motion-press petdesk-pill inline-flex items-center gap-1.5 border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 text-xs font-bold text-[var(--color-text)] hover:border-[var(--color-primary)] cursor-pointer"
            >
              <Share2 className="h-3.5 w-3.5" />
              {t('gallery.sharePublicLink')}
            </button>
          )}

          <Link
            to={isAuthenticated ? '/feed' : '/login'}
            className="motion-press petdesk-pill bg-[var(--color-primary)] px-3.5 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-[var(--color-primary-hover)]"
          >
            {isAuthenticated ? t('gallery.publicOpenApp') : t('gallery.publicSignIn')}
          </Link>
        </div>
      </div>

      <main className="mx-auto max-w-3xl">
        {galleryQuery.isLoading ? (
          <div className="flex flex-col items-center justify-center py-20">
            <Loader2 className="h-7 w-7 animate-spin text-[var(--color-primary)]" />
          </div>
        ) : galleryQuery.isError || !pet || !owner ? (
          <div className="mx-auto mt-10 max-w-md rounded-3xl border border-[var(--color-divider)] bg-[var(--color-surface)] p-7 text-center shadow-xs">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300">
              <AlertCircle className="h-6 w-6" />
            </div>
            <h1 className="mt-3 font-heading text-lg font-extrabold text-[var(--color-text)]">
              {t('gallery.publicUnavailableTitle')}
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-text-muted)]">
              {t('gallery.publicUnavailableBody')}
            </p>
            <Link
              to={isAuthenticated ? '/feed' : '/login'}
              className="motion-press petdesk-pill mt-5 inline-flex items-center gap-1.5 bg-[var(--color-primary)] px-5 py-2 text-xs font-bold text-white hover:bg-[var(--color-primary-hover)]"
            >
              {isAuthenticated ? t('gallery.publicOpenApp') : t('gallery.publicSignIn')}
            </Link>
          </div>
        ) : (
          <>
            {/* Pet Hero Banner */}
            <section className="mb-4 overflow-hidden rounded-3xl border border-[var(--color-divider)] bg-[var(--color-surface)] shadow-xs">
              <div className="bg-[var(--color-accent)] px-4 py-4 sm:px-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3.5">
                    <PetAvatar
                      pet={pet}
                      size="lg"
                      shape="squircle"
                      fallback="emoji"
                      ring={hasCustomPetAvatar(pet.avatarUrl)}
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h1 className="truncate font-heading text-xl font-extrabold text-[var(--color-text)]">
                          {pet.name}
                        </h1>
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-bold text-white dark:bg-emerald-500">
                          <Globe className="h-3 w-3" />
                          {t('gallery.visibilityBadgePublic')}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs font-semibold text-[var(--color-text-soft)]">
                        <span className="rounded-full bg-[var(--color-surface)] px-2 py-0.5 text-[11px] font-bold text-[var(--color-text)]">
                          {getLocalizedSpeciesLabel(language, pet.species)}
                        </span>
                        {pet.breed && <span>{pet.breed}</span>}
                        {pet.birthdate && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-surface)] px-2 py-0.5 text-[11px] font-bold text-[var(--color-text)]">
                            <BirthdayCakeColorIcon className="h-3.5 w-3.5 shrink-0" />
                            {t('pets.born', { date: formatShortMonthYear(pet.birthdate, language) })}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-[var(--color-surface)] px-3 py-1 text-xs font-bold text-[var(--color-text)] shadow-2xs">
                      {totalPhotos === 1
                        ? t('gallery.publicPhotoCountSingle')
                        : t('gallery.publicPhotoCount', { count: totalPhotos })}
                    </span>
                    {isAuthenticated ? (
                      <Link
                        to={`/users/${encodeURIComponent(owner.id)}`}
                        className="motion-press inline-flex items-center gap-1.5 rounded-full bg-[var(--color-surface)] py-1 pl-1.5 pr-3 text-xs font-bold text-[var(--color-text)] shadow-2xs hover:text-[var(--color-primary)]"
                      >
                        <Avatar name={owner.displayName} src={owner.avatarUrl} size="sm" />
                        <span>{t('gallery.publicOwnerBy', { name: owner.displayName })}</span>
                      </Link>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-surface)] py-1 pl-1.5 pr-3 text-xs font-bold text-[var(--color-text)] shadow-2xs">
                        <Avatar name={owner.displayName} src={owner.avatarUrl} size="sm" />
                        <span>{t('gallery.publicOwnerBy', { name: owner.displayName })}</span>
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </section>

            {/* Reverse-Chronological Timeline */}
            <PublicGalleryTimeline
              petId={pet.id}
              fallbackPetName={pet.name}
              fallbackBirthdate={pet.birthdate}
            />
          </>
        )}
      </main>
    </div>
  )
}
