import { useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import {
  AlertCircle,
  Camera,
  Check,
  ChevronDown,
  ImagePlus,
  Loader2,
  Lock,
  Plus,
  PlusCircle,
  RotateCw,
  Sparkles,
  X,
} from 'lucide-react'
import { BirthdayCakeColorIcon } from '../components/Icons/PetColorIcons'
import { PetEmptyStateEmoji, PetSpeciesEmoji } from '../components/Icons/PetEmoji'
import { useInfiniteQuery, useMutation, useQueryClient, type InfiniteData } from '@tanstack/react-query'
import { api, type GalleryResponse, type PetItem } from '../lib/api'
import {
  defaultDateForMonthKey,
  formatGalleryDate,
  formatShortMonthYear,
  groupGalleryPhotosByMonth,
  toLocalDateInputValue,
} from '../lib/galleryUtils'
import { useQuickAction } from '../contexts/QuickActionContext'
import { useUploadQueue } from '../contexts/UploadQueueContext'
import { useToast } from '../contexts/ToastContext'
import {
  patchGalleryCache,
  restoreQueryCaches,
  snapshotQueryCaches,
} from '../lib/optimisticCache'
import { useBodyScrollLock } from '../hooks/useBodyScrollLock'
import { AppShell } from '../components/Layout/AppShell'
import { GalleryUploadSheet } from '../components/Gallery/GalleryUploadSheet'
import { GalleryLightbox } from '../components/Gallery/GalleryLightbox'

interface BirthdayPopoverProps {
  petId: string
  initialBirthdate: string | null
  onClose: () => void
}

function BirthdayPopover({ petId, initialBirthdate, onClose }: BirthdayPopoverProps) {
  const queryClient = useQueryClient()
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
        showToast(err instanceof Error ? err.message : 'Could not update birthday — reverted.')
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
          Pet Birthday / Adoption Date
        </p>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close birthday editor"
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
            Clear
          </button>
        ) : (
          <span />
        )}
        <button
          type="submit"
          className="motion-press petdesk-pill inline-flex items-center gap-1 bg-[var(--color-primary)] px-4 py-1.5 text-xs font-bold text-white hover:bg-[var(--color-primary-hover)] disabled:opacity-60 cursor-pointer"
        >
          Save
        </button>
      </div>
    </form>
  )
}

interface AddPetSheetProps {
  open: boolean
  onClose: () => void
  onCreated: (petId: string) => void
}

function AddPetSheet({ open, onClose, onCreated }: AddPetSheetProps) {
  const queryClient = useQueryClient()
  const [name, setName] = useState('')
  const [species, setSpecies] = useState<'Dog' | 'Cat' | 'Rabbit' | 'Bird' | 'Other'>('Dog')
  const [breed, setBreed] = useState('')
  const [birthdate, setBirthdate] = useState('')
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [closing, setClosing] = useState(false)

  const createMutation = useMutation({
    mutationFn: () =>
      api.createPet({
        name: name.trim(),
        species,
        breed: breed.trim() || null,
        birthdate: birthdate.trim() || null,
      }),
    onSuccess: (res) => {
      queryClient.setQueryData<{ items: PetItem[] }>(['pets'], (old) =>
        old ? { items: [...old.items, res.pet] } : { items: [res.pet] },
      )
      setName('')
      setBreed('')
      setBirthdate('')
      setErrorMsg(null)
      onCreated(res.pet.id)
      setClosing(true)
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : 'Could not add pet')
    },
  })

  useBodyScrollLock(open)

  if (!open) return null

  const requestClose = () => setClosing(true)

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Add New Pet"
      className={`fixed inset-0 z-50 flex items-end justify-center overscroll-contain bg-black/50 pt-[max(0.75rem,env(safe-area-inset-top))] sm:items-center sm:p-4 ${
        closing ? 'motion-backdrop-exit' : 'motion-backdrop-enter'
      }`}
      onClick={requestClose}
    >
      <div
        className={`flex max-h-full w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:max-h-[90dvh] sm:rounded-3xl ${
          closing ? 'motion-sheet-exit' : 'motion-sheet-enter'
        }`}
        onAnimationEnd={(e) => {
          if (closing && e.target === e.currentTarget) {
            setClosing(false)
            onClose()
          }
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 bg-[var(--color-accent)] px-5 py-3.5">
          <div className="flex items-center justify-between">
            <h2 className="font-heading text-base font-bold text-[var(--color-text)]">
              Add New Pet
            </h2>
            <button
              type="button"
              onClick={requestClose}
              aria-label="Close add pet modal"
              className="motion-press flex h-8 w-8 items-center justify-center rounded-full bg-white/75 text-[var(--color-text)] hover:bg-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <form
          onSubmit={(e: FormEvent<HTMLFormElement>) => {
            e.preventDefault()
            setErrorMsg(null)
            createMutation.mutate()
          }}
          className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 pt-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:p-5"
        >
          {errorMsg && (
            <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-600">
              {errorMsg}
            </p>
          )}

          <div>
            <label className="block text-xs font-bold text-[var(--color-text-soft)]">Pet Name</label>
            <input
              type="text"
              required
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Mochi, Chocolate, Oyen"
              className="petdesk-pill mt-1.5 w-full border border-[var(--color-border)] px-4 py-2.5 text-sm focus:border-[var(--color-primary)] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[var(--color-text-soft)]">Species</label>
            <div className="mt-2 flex flex-wrap gap-2">
              {(['Dog', 'Cat', 'Rabbit', 'Bird', 'Other'] as const).map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => setSpecies(sp)}
                  className={`motion-press petdesk-pill inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold cursor-pointer ${
                    species === sp
                      ? 'bg-[var(--color-secondary)] text-white'
                      : 'border border-[var(--color-border)] bg-white text-[var(--color-text-soft)]'
                  }`}
                >
                  <PetSpeciesEmoji species={sp} className="h-4 w-4" />
                  <span>{sp}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[var(--color-text-soft)]">
              Breed (optional)
            </label>
            <input
              type="text"
              maxLength={80}
              value={breed}
              onChange={(e) => setBreed(e.target.value)}
              placeholder="e.g., Toy Poodle, British Shorthair"
              className="petdesk-pill mt-1.5 w-full border border-[var(--color-border)] px-4 py-2.5 text-sm focus:border-[var(--color-primary)] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[var(--color-text-soft)]">
              Birthday / Adoption Date (optional)
            </label>
            <input
              type="date"
              max={toLocalDateInputValue(new Date())}
              value={birthdate}
              onChange={(e) => setBirthdate(e.target.value)}
              className="petdesk-pill mt-1.5 block w-full min-w-0 max-w-full border border-[var(--color-border)] px-4 py-2.5 text-sm focus:border-[var(--color-primary)] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={createMutation.isPending}
            className="motion-press petdesk-pill flex w-full items-center justify-center gap-2 bg-[var(--color-primary)] py-3 text-sm font-bold text-white shadow-sm hover:bg-[var(--color-primary-hover)] disabled:opacity-60 cursor-pointer"
          >
            {createMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            Add Pet
          </button>
        </form>
      </div>
    </div>,
    document.body
  )
}

export function GalleryPage() {
  const { pets, petsLoading, selectedPet, selectedPetId, setSelectedPetId } = useQuickAction()
  const { retryUpload, dismissUpload } = useUploadQueue()

  const [petMenuOpen, setPetMenuOpen] = useState(false)
  const [birthdayMenuOpen, setBirthdayMenuOpen] = useState(false)
  const [addPetOpen, setAddPetOpen] = useState(false)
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
  const monthGroups = groupGalleryPhotosByMonth(allPhotos, activeBirthdate)

  const openUploadForDate = (dateStr: string) => {
    setPetMenuOpen(false)
    setBirthdayMenuOpen(false)
    setUploadInitialDate(dateStr)
    setUploadSessionKey((k) => k + 1)
    setUploadSheetOpen(true)
  }

  return (
    <AppShell>
      {/* Top Warm Marigold Gallery Header */}
      <section className="overflow-visible rounded-3xl border border-[var(--color-divider)] bg-white shadow-xs">
        <div className="rounded-3xl bg-[var(--color-accent)] px-4 pb-4 pt-4 sm:px-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h1 className="font-heading text-xl font-extrabold text-[var(--color-text)]">
                Growth Gallery
              </h1>
              <p className="text-xs font-medium text-[var(--color-text-soft)]">
                Private monthly memories · {quota.freeLimit} free photos/month per pet
              </p>
            </div>

            {selectedPet && (
              <button
                type="button"
                onClick={() => openUploadForDate(toLocalDateInputValue(new Date()))}
                className="motion-press petdesk-pill inline-flex items-center gap-1.5 bg-[var(--color-primary)] px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-[var(--color-primary-hover)] cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                Add Photos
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
                  className="motion-press petdesk-pill inline-flex items-center gap-2 bg-white px-3.5 py-1.5 text-xs font-bold text-[var(--color-text)] shadow-xs hover:bg-[var(--color-cream-soft)] cursor-pointer"
                >
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--color-cream-soft)]">
                    <PetSpeciesEmoji species={selectedPet.species} className="h-4 w-4" />
                  </span>
                  <span>{selectedPet.name}</span>
                  <span className="rounded-full bg-[var(--color-cream-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--color-text-soft)]">
                    {selectedPet.species}
                  </span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 text-[var(--color-text-muted)] transition-transform duration-200 ${
                      petMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {petMenuOpen && (
                  <div className="motion-dropdown-enter absolute left-0 top-10 z-30 w-56 rounded-2xl border border-[var(--color-divider)] bg-white p-1.5 shadow-xl">
                    <p className="px-3 py-1 text-[10px] font-bold uppercase tracking-wide text-[var(--color-text-muted)]">
                      Switch Pet
                    </p>
                    {pets.map((pet) => {
                      const active = pet.id === selectedPetId
                      return (
                        <button
                          key={pet.id}
                          type="button"
                          onClick={() => {
                            setSelectedPetId(pet.id)
                            setPetMenuOpen(false)
                            setPlusBannerMonth(null)
                          }}
                          className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-semibold cursor-pointer ${
                            active
                              ? 'bg-[var(--color-primary-soft)] text-[var(--color-primary)]'
                              : 'text-[var(--color-text)] hover:bg-[var(--color-cream-soft)]'
                          }`}
                        >
                          <span className="flex items-center gap-2 truncate">
                            <PetSpeciesEmoji species={pet.species} className="h-4 w-4 shrink-0" />
                            <span className="truncate">
                              {pet.name}{' '}
                              <span className="text-[11px] font-normal text-[var(--color-text-muted)]">
                                · {pet.species}
                              </span>
                            </span>
                          </span>
                          {active && <Check className="h-3.5 w-3.5 shrink-0" />}
                        </button>
                      )
                    })}
                    <div className="my-1 border-t border-[var(--color-divider)]" />
                    <button
                      type="button"
                      onClick={() => {
                        setPetMenuOpen(false)
                        setAddPetOpen(true)
                      }}
                      className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold text-[var(--color-primary)] hover:bg-[var(--color-primary-soft)] cursor-pointer"
                    >
                      <PlusCircle className="h-4 w-4" />
                      Add New Pet
                    </button>
                  </div>
                )}
              </div>

              {/* Birthday Pill + Inline Editor Popover */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setBirthdayMenuOpen((prev) => !prev)
                    setPetMenuOpen(false)
                  }}
                  className="motion-press petdesk-pill inline-flex items-center gap-1.5 bg-white/85 px-3 py-1.5 text-xs font-bold text-[var(--color-text)] shadow-xs hover:bg-white cursor-pointer"
                >
                  <BirthdayCakeColorIcon className="h-4 w-4 shrink-0" />
                  <span>
                    {activeBirthdate
                      ? `Born ${formatShortMonthYear(activeBirthdate)}`
                      : 'Set birthday'}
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
            </div>
          )}
        </div>
      </section>

      {/* Main Gallery Content */}
      <div className="mt-5">
        {petsLoading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-6 w-6 animate-spin text-[var(--color-primary)]" />
          </div>
        ) : !selectedPet ? (
          /* Zero Pets Empty State */
          <div className="petdesk-card flex flex-col items-center justify-center px-6 py-12 text-center">
            <PetEmptyStateEmoji kind="no-pets" className="h-16 w-16" />
            <h2 className="mt-4 font-heading text-lg font-bold text-[var(--color-text)]">
              Add your pet to start their Growth Gallery
            </h2>
            <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-[var(--color-text-muted)]">
              Save up to 3 free photos per month for each pet, backfill past memories, and watch
              them grow month by month.
            </p>
            <button
              type="button"
              onClick={() => setAddPetOpen(true)}
              className="motion-press petdesk-pill mt-5 inline-flex items-center gap-2 bg-[var(--color-primary)] px-6 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[var(--color-primary-hover)] cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Add Your First Pet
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
            <h2 className="mt-4 font-heading text-lg font-bold text-[var(--color-text)]">
              No growth photos for {selectedPet.name} yet
            </h2>
            <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-[var(--color-text-muted)]">
              Capture {selectedPet.name}&apos;s journey month by month. You can upload photos for
              this month or pick past dates to backfill earlier milestones.
            </p>
            <button
              type="button"
              onClick={() => openUploadForDate(toLocalDateInputValue(new Date()))}
              className="motion-press petdesk-pill mt-5 inline-flex items-center gap-2 bg-[var(--color-primary)] px-6 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[var(--color-primary-hover)] cursor-pointer"
            >
              <Camera className="h-4 w-4" />
              Upload First Photo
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
                      <h2 className="font-heading text-base font-bold text-[var(--color-text)]">
                        {group.heading}
                      </h2>
                      {group.ageBadge && (
                        <span className="rounded-full bg-[var(--color-secondary-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--color-secondary-hover)]">
                          {group.ageBadge}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-[var(--color-cream-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--color-text-soft)]">
                        {monthTotal}/{quota.effectiveLimit} {isFreePlan ? 'free' : 'photos'}
                      </span>

                      {!isAtLimit && (
                        <button
                          type="button"
                          onClick={() => openUploadForDate(defaultDateForMonthKey(group.monthKey))}
                          aria-label={`Add photo to ${group.heading}`}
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
                                Failed
                              </span>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => retryUpload(opt.tempId)}
                                  className="motion-press petdesk-pill inline-flex items-center gap-1 bg-white px-2 py-0.5 text-[10px] font-bold text-[var(--color-text)] cursor-pointer"
                                >
                                  <RotateCw className="h-2.5 w-2.5" />
                                  Retry
                                </button>
                                <button
                                  type="button"
                                  onClick={() => dismissUpload(opt.tempId)}
                                  aria-label="Dismiss failed upload"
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
                              Uploading
                            </span>
                          )}
                          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/65 via-black/20 to-transparent px-2 pb-1.5 pt-5">
                            <p className="truncate text-[10px] font-semibold text-white/95">
                              {photo.caption || formatGalleryDate(photo.takenAt)}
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
                        <span className="text-[11px] font-bold">Add</span>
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
                          aria-label="Unlock more monthly photos with PetDesk Plus"
                          className="motion-press flex aspect-square flex-col items-center justify-center gap-1 rounded-2xl border border-[var(--color-divider)] bg-[var(--color-cream-soft)] text-[var(--color-accent-dark)] hover:border-[var(--color-accent-dark)] cursor-pointer"
                        >
                          <Lock className="h-5 w-5" />
                          <span className="text-[11px] font-bold">Plus</span>
                        </button>
                      )
                    )}
                  </div>

                  {plusBannerMonth === group.monthKey && (
                    <div className="motion-modal-enter mt-3 flex items-start justify-between gap-2 rounded-xl bg-[var(--color-accent-soft)] p-3 text-xs text-[var(--color-text)]">
                      <div className="flex items-start gap-2">
                        <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-accent-dark)]" />
                        <div>
                          <p className="font-heading font-bold">PetDesk Plus — Monthly Albums</p>
                          <p className="mt-0.5 text-[11px] text-[var(--color-text-soft)]">
                            {group.heading} reached the {quota.freeLimit} free photos/month limit.
                            Delete a photo to swap it, or unlock up to {quota.plusLimit}{' '}
                            photos/month with PetDesk Plus!
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPlusBannerMonth(null)}
                        aria-label="Dismiss upgrade message"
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
                  {galleryQuery.isFetchingNextPage ? 'Loading...' : 'Load older months'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Upload Sheet (only accessible from Gallery page) */}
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

      {/* Add Pet Sheet (for zero-pet or "+ Add New Pet" inside Gallery) */}
      <AddPetSheet
        open={addPetOpen}
        onClose={() => setAddPetOpen(false)}
        onCreated={(newPetId) => setSelectedPetId(newPetId)}
      />
    </AppShell>
  )
}
