import { useState, type FormEvent } from 'react'
import {
  AlertCircle,
  Camera,
  ChevronDown,
  Globe,
  ImagePlus,
  Loader2,
  Lock,
  Plus,
  PlusCircle,
  RotateCw,
  Share2,
  Sparkles,
  Users,
  X,
} from 'lucide-react'
import { BirthdayCakeColorIcon } from '../Icons/PetColorIcons'
import { PetEmptyStateEmoji } from '../Icons/PetEmoji'
import { useInfiniteQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query'
import { api, type GalleryResponse, type PetItem } from '../../lib/api'
import {
  defaultDateForMonthKey,
  formatGalleryDate,
  formatShortMonthYear,
  groupGalleryPhotosByMonth,
  toLocalDateInputValue,
} from '../../lib/galleryUtils'
import { useQuickAction } from '../../contexts/QuickActionContext'
import { useLanguage } from '../../contexts/LanguageContext'
import { useUploadQueue } from '../../contexts/UploadQueueContext'
import { useToast } from '../../contexts/ToastContext'
import { getLocalizedSpeciesLabel } from '../../i18n'
import { PlusUpgradeButton } from '../Billing/PlusUpgradeButton'
import {
  patchGalleryCache,
  restoreQueryCaches,
  snapshotQueryCaches,
} from '../../lib/optimisticCache'
import { GalleryUploadSheet } from './GalleryUploadSheet'
import { GalleryLightbox } from './GalleryLightbox'
import { GalleryShareSheet } from './GalleryShareSheet'
import { PetAvatar } from '../Pets/PetAvatar'
import { PetAvatarEditorSheet } from '../Pets/PetAvatarEditorSheet'
import { PetDropdownItem } from '../Pets/PetDropdownItem'
import { PetFamilySheet } from '../Pets/PetFamilySheet'
import { hasCustomPetAvatar } from '../../lib/mochiAvatar'

interface BirthdayPopoverProps {
  petId: string
  initialBirthdate: string | null
  onClose: () => void
}

function BirthdayPopover({ petId, initialBirthdate, onClose }: BirthdayPopoverProps) {
  const queryClient = useQueryClient()
  const { t } = useLanguage()
  const { showToast } = useToast()
  const [birthdate, setBirthdate] = useState(initialBirthdate ?? '')
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const saveBirthdate = (value: string | null) => {
    const snapshot = snapshotQueryCaches(queryClient, [['pets'], ['gallery', petId]])

    queryClient.setQueryData<{ items: PetItem[] }>(['pets'], (old) =>
      old
        ? {
            items: old.items.map((p) => (p.id === petId ? { ...p, birthdate: value } : p)),
          }
        : old,
    )
    patchGalleryCache(queryClient, petId, (old: InfiniteData<GalleryResponse>) => ({
      ...old,
      pages: old.pages.map((page) => ({
        ...page,
        pet: { ...page.pet, birthdate: value },
      })),
    }))
    onClose()

    void api
      .updatePet(petId, { birthdate: value })
      .then(({ pet }) => {
        queryClient.setQueryData<{ items: PetItem[] }>(['pets'], (old) =>
          old
            ? { items: old.items.map((p) => (p.id === pet.id ? pet : p)) }
            : old,
        )
        patchGalleryCache(queryClient, petId, (old) => ({
          ...old,
          pages: old.pages.map((page) => ({
            ...page,
            pet: { ...page.pet, birthdate: pet.birthdate },
          })),
        }))
      })
      .catch((err) => {
        restoreQueryCaches(queryClient, snapshot)
        showToast(err instanceof Error ? err.message : t('gallery.birthdayUpdateFailed'))
      })
  }

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setErrorMsg(null)
    saveBirthdate(birthdate.trim() || null)
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="motion-dropdown-enter absolute left-0 top-10 z-30 w-64 rounded-2xl border border-[var(--color-divider)] bg-white p-3.5 shadow-xl"
    >
      <div className="flex items-center justify-between">
        <p className="font-heading text-xs font-bold text-[var(--color-text)]">
          {t('gallery.birthdayTitle')}
        </p>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('gallery.closeBirthdayAria')}
          className="rounded-full p-1 text-[var(--color-text-muted)] hover:bg-[var(--color-bg)] cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <input
        type="date"
        max={toLocalDateInputValue(new Date())}
        value={birthdate}
        onChange={(e) => setBirthdate(e.target.value)}
        className="mt-2.5 w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 text-xs font-semibold text-[var(--color-text)] focus:border-[var(--color-primary)] focus:bg-white focus:outline-none"
      />

      {errorMsg && <p className="mt-1.5 text-[11px] font-semibold text-red-600">{errorMsg}</p>}

      <div className="mt-3 flex items-center justify-between gap-2">
        {initialBirthdate ? (
          <button
            type="button"
            onClick={() => saveBirthdate(null)}
            className="text-[11px] font-semibold text-[var(--color-text-muted)] hover:text-red-500 cursor-pointer"
          >
            {t('gallery.clear')}
          </button>
        ) : (
          <span />
        )}
        <button
          type="submit"
          className="motion-press petdesk-pill inline-flex items-center gap-1 bg-[var(--color-primary)] px-4 py-1.5 text-xs font-bold text-white hover:bg-[var(--color-primary-hover)] disabled:opacity-60 cursor-pointer"
        >
          {t('common.save')}
        </button>
      </div>
    </form>
  )
}

interface GallerySectionProps {
  className?: string
  headingTag?: 'h1' | 'h2'
}

export function GallerySection({ className = '', headingTag = 'h2' }: GallerySectionProps) {
  const { language, t } = useLanguage()
  const { pets, petsLoading, petQuota, selectedPet, selectedPetId, setSelectedPetId } = useQuickAction()
  const { retryUpload, dismissUpload } = useUploadQueue()
  const { showToast } = useToast()

  const [petMenuOpen, setPetMenuOpen] = useState(false)
  const [birthdayMenuOpen, setBirthdayMenuOpen] = useState(false)
  const [addPetOpen, setAddPetOpen] = useState(false)
  const [editingPet, setEditingPet] = useState<PetItem | null>(null)
  const [familySheetOpen, setFamilySheetOpen] = useState(false)
  const [shareSheetOpen, setShareSheetOpen] = useState(false)
  const [uploadSheetOpen, setUploadSheetOpen] = useState(false)
  const [uploadSessionKey, setUploadSessionKey] = useState(0)
  const [uploadInitialDate, setUploadInitialDate] = useState(() =>
    toLocalDateInputValue(new Date()),
  )
  const [lightboxPhotoId, setLightboxPhotoId] = useState<string | null>(null)
  const [plusBannerMonth, setPlusBannerMonth] = useState<string | null>(null)

  const galleryQuery = useInfiniteQuery({
    queryKey: ['gallery', selectedPetId],
    queryFn: ({ pageParam }) =>
      api.getGallery({
        petId: selectedPetId!,
        cursor: pageParam ?? undefined,
        limit: 60,
      }),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    enabled: Boolean(selectedPetId),
  })

  const firstPage = galleryQuery.data?.pages[0]
  const allPhotos = galleryQuery.data?.pages.flatMap((p) => p.photos) ?? []
  const countsByMonth = firstPage?.countsByMonth ?? {}
  const quota = firstPage?.quota ?? {
    freeLimit: 3,
    plusLimit: 20,
    effectiveLimit: 3,
    plan: 'FREE',
  }
  const activeBirthdate = firstPage?.pet.birthdate ?? selectedPet?.birthdate ?? null
  const isGalleryPublic = Boolean(
    firstPage?.pet.isGalleryPublic ?? selectedPet?.isGalleryPublic ?? false,
  )
  const monthGroups = groupGalleryPhotosByMonth(allPhotos, activeBirthdate, language)

  const openUploadForDate = (dateStr: string) => {
    setPetMenuOpen(false)
    setBirthdayMenuOpen(false)
    setUploadInitialDate(dateStr)
    setUploadSessionKey((k) => k + 1)
    setUploadSheetOpen(true)
  }

  const Heading = headingTag

  return (
    <div className={className}>
      {/* Top Warm Marigold Gallery Header */}
      <section className="overflow-visible rounded-3xl border border-[var(--color-divider)] bg-white shadow-xs">
        <div className="rounded-3xl bg-[var(--color-accent)] px-4 pb-4 pt-4 sm:px-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <Heading className="font-heading text-xl font-extrabold text-[var(--color-text)]">
                {t('nav.growthGallery')}
              </Heading>
              <p className="text-xs font-medium text-[var(--color-text-soft)]">
                {isGalleryPublic
                  ? t('gallery.subtitlePublic', { limit: quota.freeLimit })
                  : t('gallery.subtitle', { limit: quota.freeLimit })}
              </p>
            </div>

            {selectedPet && (
              <button
                type="button"
                onClick={() => openUploadForDate(toLocalDateInputValue(new Date()))}
                className="motion-press petdesk-pill inline-flex items-center gap-1.5 bg-[var(--color-primary)] px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-[var(--color-primary-hover)] cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                {t('gallery.addPhotos')}
              </button>
            )}
          </div>

          {/* Pet Switcher + Optional Birthday Pill */}
          {selectedPet && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setPetMenuOpen((prev) => !prev)
                    setBirthdayMenuOpen(false)
                  }}
                  className={`motion-press petdesk-pill inline-flex items-center bg-white text-xs font-bold text-[var(--color-text)] shadow-xs hover:bg-[var(--color-cream-soft)] cursor-pointer ${
                    hasCustomPetAvatar(selectedPet.avatarUrl)
                      ? 'gap-2 py-1 pl-1.5 pr-3.5'
                      : 'gap-2 px-3.5 py-1.5'
                  }`}
                >
                  <PetAvatar
                    pet={selectedPet}
                    size={hasCustomPetAvatar(selectedPet.avatarUrl) ? 'sm' : 'xs'}
                    shape="rounded"
                    fallback="emoji"
                    ring={hasCustomPetAvatar(selectedPet.avatarUrl)}
                  />
                  <span>{selectedPet.name}</span>
                  <span className="rounded-full bg-[var(--color-cream-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--color-text-soft)]">
                    {getLocalizedSpeciesLabel(language, selectedPet.species)}
                  </span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 text-[var(--color-text-muted)] transition-transform duration-200 ${
                      petMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {petMenuOpen && (
                  <div
                    data-no-pull-refresh
                    className="motion-dropdown-enter absolute left-0 top-11 z-40 max-h-[min(60dvh,22rem)] w-72 max-w-[calc(100vw-3.5rem)] space-y-1 overflow-y-auto overscroll-contain rounded-2xl border border-[var(--color-divider)] bg-[var(--color-surface)] p-2 shadow-xl"
                  >
                    <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-[var(--color-text-muted)]">
                      {t('pets.switchPet')}
                    </p>
                    {pets.map((pet) => (
                      <PetDropdownItem
                        key={pet.id}
                        pet={pet}
                        active={pet.id === selectedPetId}
                        showSharedBadge
                        onSelect={() => {
                          setSelectedPetId(pet.id)
                          setPetMenuOpen(false)
                          setPlusBannerMonth(null)
                        }}
                        onEdit={() => {
                          setPetMenuOpen(false)
                          setBirthdayMenuOpen(false)
                          setEditingPet(pet)
                        }}
                      />
                    ))}
                    <div className="my-1 border-t border-[var(--color-divider)]" />
                    <button
                      type="button"
                      onClick={() => {
                        setPetMenuOpen(false)
                        if (!petQuota.canAddMore) {
                          showToast({
                            message: t('pets.plusLimitBody', {
                              free: petQuota.freeLimit,
                              plus: petQuota.plusLimit,
                            }),
                            tone: 'info',
                          })
                          return
                        }
                        setAddPetOpen(true)
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-bold text-[var(--color-primary)] hover:bg-[var(--color-primary-soft)] cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        {petQuota.canAddMore ? (
                          <PlusCircle className="h-4 w-4" />
                        ) : (
                          <Lock className="h-4 w-4 text-amber-600 dark:text-amber-300" />
                        )}
                        <span>{t('pets.addNewPet')}</span>
                      </span>
                      <span className="rounded-full bg-[var(--color-cream-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--color-text-muted)]">
                        {petQuota.ownedCount}/{petQuota.effectiveLimit}
                      </span>
                    </button>
                  </div>
                )}
              </div>

              {/* Owner-only Birthday Pill */}
              {(selectedPet.accessRole ?? 'OWNER') === 'OWNER' && (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setBirthdayMenuOpen((prev) => !prev)
                      setPetMenuOpen(false)
                    }}
                    className="motion-press petdesk-pill inline-flex items-center gap-1.5 bg-[var(--color-surface)] px-3 py-1.5 text-xs font-bold text-[var(--color-text)] shadow-xs hover:opacity-95 cursor-pointer"
                  >
                    <BirthdayCakeColorIcon className="h-4 w-4 shrink-0" />
                    <span>
                      {activeBirthdate
                        ? t('pets.born', { date: formatShortMonthYear(activeBirthdate, language) })
                        : t('gallery.setBirthday')}
                    </span>
                  </button>

                  {birthdayMenuOpen && (
                    <BirthdayPopover
                      key={`${selectedPet.id}-${activeBirthdate ?? 'none'}`}
                      petId={selectedPet.id}
                      initialBirthdate={activeBirthdate}
                      onClose={() => setBirthdayMenuOpen(false)}
                    />
                  )}
                </div>
              )}

              {/* Gallery Visibility / Public Sharing Pill */}
              <button
                type="button"
                onClick={() => {
                  setPetMenuOpen(false)
                  setBirthdayMenuOpen(false)
                  setShareSheetOpen(true)
                }}
                aria-label={t('gallery.visibilityButtonAria', { name: selectedPet.name })}
                className={`motion-press petdesk-pill inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold shadow-xs cursor-pointer ${
                  isGalleryPublic
                    ? 'bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-600'
                    : 'bg-[var(--color-surface)] text-[var(--color-text)] hover:text-[var(--color-primary)]'
                }`}
              >
                {isGalleryPublic ? (
                  <>
                    <Globe className="h-3.5 w-3.5" />
                    <span>{t('gallery.visibilityPublic')}</span>
                    <Share2 className="h-3 w-3 opacity-85" />
                  </>
                ) : (
                  <>
                    <Lock className="h-3.5 w-3.5 text-[var(--color-text-muted)]" />
                    <span>{t('gallery.visibilityPrivate')}</span>
                  </>
                )}
              </button>

              {/* Family Sharing Pill */}
              <button
                type="button"
                onClick={() => {
                  setPetMenuOpen(false)
                  setBirthdayMenuOpen(false)
                  setFamilySheetOpen(true)
                }}
                className="motion-press petdesk-pill inline-flex items-center gap-1.5 bg-[var(--color-surface)] px-3 py-1.5 text-xs font-bold text-[var(--color-text)] shadow-xs hover:text-[var(--color-secondary-hover)] cursor-pointer"
              >
                <Users className="h-3.5 w-3.5 text-[var(--color-secondary-hover)]" />
                <span>
                  {selectedPet.accessRole === 'CAREGIVER' && selectedPet.owner
                    ? t('family.sharedBy', { name: selectedPet.owner.displayName })
                    : t('family.buttonLabel')}
                </span>
                {(selectedPet.memberCount ?? 0) > 0 && selectedPet.accessRole !== 'CAREGIVER' && (
                  <span className="rounded-full bg-[var(--color-secondary-soft)] px-1.5 text-[10px] font-extrabold text-[var(--color-secondary-hover)]">
                    {(selectedPet.memberCount ?? 0) + 1}
                  </span>
                )}
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Main Gallery Content */}
      <div className="mt-4">
        {petsLoading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-6 w-6 animate-spin text-[var(--color-primary)]" />
          </div>
        ) : !selectedPet ? (
          /* Zero Pets Empty State */
          <div className="petdesk-card flex flex-col items-center justify-center px-6 py-12 text-center">
            <PetEmptyStateEmoji kind="no-pets" className="h-16 w-16" />
            <h3 className="mt-4 font-heading text-lg font-bold text-[var(--color-text)]">
              {t('gallery.noPetsTitle')}
            </h3>
            <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-[var(--color-text-muted)]">
              {t('gallery.noPetsBody')}
            </p>
            <button
              type="button"
              onClick={() => setAddPetOpen(true)}
              className="motion-press petdesk-pill mt-5 inline-flex items-center gap-2 bg-[var(--color-primary)] px-6 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[var(--color-primary-hover)] cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              {t('gallery.addFirstPet')}
            </button>
          </div>
        ) : galleryQuery.isLoading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-6 w-6 animate-spin text-[var(--color-primary)]" />
          </div>
        ) : monthGroups.length === 0 ? (
          /* Empty Gallery for Selected Pet */
          <div className="petdesk-card flex flex-col items-center justify-center px-6 py-12 text-center">
            <PetEmptyStateEmoji kind="gallery" className="h-16 w-16" />
            <h3 className="mt-4 font-heading text-lg font-bold text-[var(--color-text)]">
              {t('gallery.emptyTitle', { name: selectedPet.name })}
            </h3>
            <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-[var(--color-text-muted)]">
              {t('gallery.emptyBody', { name: selectedPet.name })}
            </p>
            <button
              type="button"
              onClick={() => openUploadForDate(toLocalDateInputValue(new Date()))}
              className="motion-press petdesk-pill mt-5 inline-flex items-center gap-2 bg-[var(--color-primary)] px-6 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[var(--color-primary-hover)] cursor-pointer"
            >
              <Camera className="h-4 w-4" />
              {t('gallery.uploadFirstPhoto')}
            </button>
          </div>
        ) : (
          /* Reverse-Chronological Monthly Timeline */
          <div key={selectedPet.id} className="motion-page-enter space-y-5">
            {monthGroups.map((group) => {
              const monthTotal = countsByMonth[group.monthKey] ?? group.photos.length
              const isAtLimit = monthTotal >= quota.effectiveLimit
              const isFreePlan = quota.effectiveLimit <= quota.freeLimit

              return (
                <section key={group.monthKey} className="petdesk-card p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-full bg-[var(--color-primary)]" />
                      <h3 className="font-heading text-base font-bold text-[var(--color-text)]">
                        {group.heading}
                      </h3>
                      {group.ageBadge && (
                        <span className="rounded-full bg-[var(--color-secondary-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--color-secondary-hover)]">
                          {group.ageBadge}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-[var(--color-cream-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--color-text-soft)]">
                        {isFreePlan
                          ? t('gallery.monthQuotaFree', {
                              used: monthTotal,
                              limit: quota.effectiveLimit,
                            })
                          : t('gallery.monthQuotaPhotos', {
                              used: monthTotal,
                              limit: quota.effectiveLimit,
                            })}
                      </span>

                      {!isAtLimit && (
                        <button
                          type="button"
                          onClick={() => openUploadForDate(defaultDateForMonthKey(group.monthKey))}
                          aria-label={t('gallery.addPhotoToMonthAria', { month: group.heading })}
                          className="motion-press flex h-7 w-7 items-center justify-center rounded-full bg-[var(--color-primary-soft)] text-[var(--color-primary)] hover:bg-[var(--color-primary)] hover:text-white cursor-pointer"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* 3-Column Square Photo Grid */}
                  <div className="mt-3.5 grid grid-cols-3 gap-2.5">
                    {group.photos.map((photo) => {
                      const opt = photo._optimistic
                      if (opt?.status === 'failed') {
                        return (
                          <div
                            key={photo.id}
                            className="relative aspect-square overflow-hidden rounded-2xl border border-red-300 bg-[var(--color-cream-soft)]"
                          >
                            <img
                              src={photo.url}
                              alt={photo.caption || `${selectedPet.name} upload failed`}
                              className="h-full w-full object-cover opacity-55"
                            />
                            <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-black/50 p-2 text-center">
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-red-200">
                                <AlertCircle className="h-3.5 w-3.5" />
                                {t('post.failed')}
                              </span>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => retryUpload(opt.tempId)}
                                  className="motion-press petdesk-pill inline-flex items-center gap-1 bg-white px-2 py-0.5 text-[10px] font-bold text-[var(--color-text)] cursor-pointer"
                                >
                                  <RotateCw className="h-2.5 w-2.5" />
                                  {t('common.retry')}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => dismissUpload(opt.tempId)}
                                  aria-label={t('post.dismissFailedUploadAria')}
                                  className="motion-press rounded-full bg-black/50 p-1 text-white cursor-pointer"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </div>
                            </div>
                          </div>
                        )
                      }

                      const isUploading = opt?.status === 'uploading'
                      return (
                        <button
                          key={photo.id}
                          type="button"
                          disabled={isUploading}
                          onClick={() => {
                            if (!opt) setLightboxPhotoId(photo.id)
                          }}
                          className="motion-press group relative aspect-square overflow-hidden rounded-2xl border border-[var(--color-divider)] bg-[var(--color-cream-soft)] text-left disabled:cursor-default cursor-pointer"
                        >
                          <img
                            src={photo.url}
                            alt={photo.caption || `${selectedPet.name} in ${group.heading}`}
                            loading="lazy"
                            className={`h-full w-full object-cover transition duration-300 ${
                              isUploading ? 'opacity-80' : 'group-hover:scale-[1.03]'
                            }`}
                          />
                          {isUploading && (
                            <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded-full bg-black/65 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur-xs">
                              <Loader2 className="h-2.5 w-2.5 animate-spin" />
                              {t('post.uploading')}
                            </span>
                          )}
                          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/65 via-black/20 to-transparent px-2 pb-1.5 pt-5">
                            <p className="truncate text-[10px] font-semibold text-white/95">
                              {photo.caption || formatGalleryDate(photo.takenAt, language)}
                            </p>
                          </div>
                        </button>
                      )
                    })}

                    {!isAtLimit ? (
                      <button
                        type="button"
                        onClick={() => openUploadForDate(defaultDateForMonthKey(group.monthKey))}
                        className="motion-press flex aspect-square flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-[var(--color-border)] bg-[var(--color-cream-soft)]/70 text-[var(--color-primary)] hover:border-[var(--color-primary)] hover:bg-white cursor-pointer"
                      >
                        <ImagePlus className="h-5 w-5" />
                        <span className="text-[11px] font-bold">{t('common.add')}</span>
                      </button>
                    ) : (
                      isFreePlan && (
                        <button
                          type="button"
                          onClick={() =>
                            setPlusBannerMonth((prev) =>
                              prev === group.monthKey ? null : group.monthKey,
                            )
                          }
                          aria-label={t('gallery.unlockPlusAria')}
                          className="motion-press flex aspect-square flex-col items-center justify-center gap-1 rounded-2xl border border-[var(--color-divider)] bg-[var(--color-cream-soft)] text-[var(--color-accent-dark)] hover:border-[var(--color-accent-dark)] cursor-pointer"
                        >
                          <Lock className="h-5 w-5" />
                          <span className="text-[11px] font-bold">{t('quickAction.plusLabel')}</span>
                        </button>
                      )
                    )}
                  </div>

                  {plusBannerMonth === group.monthKey && (
                    <div className="motion-modal-enter mt-3 flex items-start justify-between gap-2 rounded-xl bg-[var(--color-accent-soft)] p-3 text-xs text-[var(--color-text)]">
                      <div className="flex items-start gap-2">
                        <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-accent-dark)]" />
                        <div>
                          <p className="font-heading font-bold">{t('gallery.plusAlbumsTitle')}</p>
                          <p className="mt-0.5 text-[11px] text-[var(--color-text-soft)]">
                            {t('gallery.plusAlbumsMonthBody', {
                              month: group.heading,
                              freeLimit: quota.freeLimit,
                              plusLimit: quota.plusLimit,
                            })}
                          </p>
                          <PlusUpgradeButton />
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPlusBannerMonth(null)}
                        aria-label={t('quickAction.dismissUpgradeAria')}
                        className="text-[var(--color-text-muted)] cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </section>
              )
            })}

            {galleryQuery.hasNextPage && (
              <div className="pt-2 text-center">
                <button
                  type="button"
                  disabled={galleryQuery.isFetchingNextPage}
                  onClick={() => void galleryQuery.fetchNextPage()}
                  className="motion-press petdesk-pill border border-[var(--color-border)] bg-white px-6 py-2 text-xs font-bold text-[var(--color-text)] hover:border-[var(--color-primary)] cursor-pointer"
                >
                  {galleryQuery.isFetchingNextPage
                    ? t('common.loading')
                    : t('gallery.loadOlderMonths')}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Upload Sheet */}
      {selectedPet && (
        <GalleryUploadSheet
          open={uploadSheetOpen}
          sessionKey={uploadSessionKey}
          petId={selectedPet.id}
          petName={selectedPet.name}
          initialDate={uploadInitialDate}
          countsByMonth={countsByMonth}
          quota={quota}
          onClose={() => setUploadSheetOpen(false)}
        />
      )}

      {/* Full-Screen Swipeable Lightbox */}
      {selectedPet && (
        <GalleryLightbox
          photos={allPhotos}
          activePhotoId={lightboxPhotoId}
          petId={selectedPet.id}
          petName={selectedPet.name}
          petBirthdate={activeBirthdate}
          onSelectPhotoId={(id) => setLightboxPhotoId(id)}
          onClose={() => setLightboxPhotoId(null)}
        />
      )}

      {/* Add New Pet with Mochi Studio */}
      <PetAvatarEditorSheet
        open={addPetOpen}
        pet={null}
        initialSection="details"
        onClose={() => setAddPetOpen(false)}
        onSaved={(newPet) => setSelectedPetId(newPet.id)}
      />

      {/* Edit Pet Mochi Avatar & Details */}
      <PetAvatarEditorSheet
        open={Boolean(editingPet)}
        pet={editingPet}
        initialSection="avatar"
        onClose={() => setEditingPet(null)}
      />

      {/* Family Sharing Sheet */}
      {selectedPet && (
        <PetFamilySheet
          open={familySheetOpen}
          pet={selectedPet}
          onClose={() => setFamilySheetOpen(false)}
          onLeftPet={(leftPetId) => {
            const remaining = pets.find((p) => p.id !== leftPetId)
            setSelectedPetId(remaining?.id ?? null)
          }}
        />
      )}

      {/* Gallery Public/Private Sharing Sheet */}
      {selectedPet && (
        <GalleryShareSheet
          open={shareSheetOpen}
          pet={selectedPet}
          isPublic={isGalleryPublic}
          onClose={() => setShareSheetOpen(false)}
        />
      )}
    </div>
  )
}
