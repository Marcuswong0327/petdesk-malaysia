import { useEffect, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { Globe, Loader2, Lock, Sparkles, X } from 'lucide-react'
import { useMutation, useQueryClient, type InfiniteData } from '@tanstack/react-query'
import { api, type GalleryResponse, type PetItem } from '../../lib/api'
import {
  defaultEarsForSpecies,
  defaultMochiForPet,
  hasCustomPetAvatar,
  resolveMochiConfig,
  serializeMochiAvatar,
  type MochiAvatarConfig,
} from '../../lib/mochiAvatar'
import { toLocalDateInputValue } from '../../lib/galleryUtils'
import {
  patchGalleryCache,
  restoreQueryCaches,
  snapshotQueryCaches,
} from '../../lib/optimisticCache'
import { blurActiveFormControl, useBodyScrollLock } from '../../hooks/useBodyScrollLock'
import { useSheetSwipeToDismiss } from '../../hooks/useSheetSwipeToDismiss'
import { useLanguage } from '../../contexts/LanguageContext'
import { useToast } from '../../contexts/ToastContext'
import { getLocalizedSpeciesLabel } from '../../i18n'
import { PetSpeciesEmoji } from '../Icons/PetEmoji'
import { MochiAvatarBuilder } from './MochiAvatarBuilder'

type PetSpecies = 'Dog' | 'Cat' | 'Rabbit' | 'Bird' | 'Other'
const SPECIES_OPTIONS: readonly PetSpecies[] = ['Dog', 'Cat', 'Rabbit', 'Bird', 'Other']

function normalizeSpecies(species?: string | null): PetSpecies {
  const found = SPECIES_OPTIONS.find((s) => s.toLowerCase() === (species ?? '').toLowerCase())
  return found ?? 'Dog'
}

export interface PetAvatarEditorSheetProps {
  open: boolean
  pet?: PetItem | null
  initialSection?: 'avatar' | 'details'
  onClose: () => void
  onSaved?: (pet: PetItem) => void
}

interface InnerProps {
  pet?: PetItem | null
  initialSection: 'avatar' | 'details'
  onClose: () => void
  onSaved?: (pet: PetItem) => void
}

function PetAvatarEditorSheetInner({ pet, initialSection, onClose, onSaved }: InnerProps) {
  const isEditing = Boolean(pet)
  const queryClient = useQueryClient()
  const { language, t } = useLanguage()
  const { showToast } = useToast()

  const [section, setSection] = useState<'avatar' | 'details'>(
    isEditing ? initialSection : 'details',
  )
  const [name, setName] = useState(pet?.name ?? '')
  const [species, setSpecies] = useState<PetSpecies>(normalizeSpecies(pet?.species))
  const [breed, setBreed] = useState(pet?.breed ?? '')
  const [birthdate, setBirthdate] = useState(pet?.birthdate ?? '')
  const [isGalleryPublic, setIsGalleryPublic] = useState(Boolean(pet?.isGalleryPublic))
  const [mochiConfig, setMochiConfig] = useState<MochiAvatarConfig>(() =>
    pet ? resolveMochiConfig(pet) : defaultMochiForPet({ name: '', species: 'Dog' }),
  )
  const [avatarTouched, setAvatarTouched] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [closing, setClosing] = useState(false)

  useBodyScrollLock(true)

  const { backdropRef, sheetRef } = useSheetSwipeToDismiss({
    open: true,
    onDismiss: onClose,
    disabled: closing,
  })

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setClosing(true)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const requestClose = () => {
    blurActiveFormControl()
    setClosing(true)
  }

  const handleSpeciesChange = (nextSpecies: PetSpecies) => {
    setSpecies(nextSpecies)
    setMochiConfig((prev) => ({
      ...prev,
      ears: defaultEarsForSpecies(nextSpecies),
    }))
  }

  const shouldPersistAvatar =
    !isEditing || hasCustomPetAvatar(pet?.avatarUrl) || avatarTouched || section === 'avatar'

  const saveMutation = useMutation({
    mutationFn: async () => {
      const nextAvatarUrl = shouldPersistAvatar ? serializeMochiAvatar(mochiConfig) : undefined
      const trimmedName = name.trim()
      if (!trimmedName) {
        throw new Error(t('pets.nameRequired'))
      }

      if (pet) {
        const res = await api.updatePet(pet.id, {
          name: trimmedName,
          species,
          breed: breed.trim() || null,
          birthdate: birthdate.trim() || null,
          isGalleryPublic,
          ...(nextAvatarUrl !== undefined ? { avatarUrl: nextAvatarUrl } : {}),
        })
        return res.pet
      }

      const res = await api.createPet({
        name: trimmedName,
        species,
        breed: breed.trim() || null,
        birthdate: birthdate.trim() || null,
        avatarUrl: serializeMochiAvatar(mochiConfig),
        isGalleryPublic,
      })
      return res.pet
    },
    onMutate: () => {
      if (!pet) return undefined
      const optimisticAvatarUrl = shouldPersistAvatar
        ? serializeMochiAvatar(mochiConfig)
        : pet.avatarUrl
      const snapshot = snapshotQueryCaches(queryClient, [['pets'], ['gallery', pet.id]])
      const optimisticPet: PetItem = {
        ...pet,
        name: name.trim() || pet.name,
        species,
        breed: breed.trim() || null,
        birthdate: birthdate.trim() || null,
        avatarUrl: optimisticAvatarUrl,
        isGalleryPublic,
      }

      queryClient.setQueryData<{ items: PetItem[] }>(['pets'], (old) =>
        old
          ? { ...old, items: old.items.map((p) => (p.id === pet.id ? optimisticPet : p)) }
          : old,
      )
      patchGalleryCache(queryClient, pet.id, (old: InfiniteData<GalleryResponse>) => ({
        ...old,
        pages: old.pages.map((page) => ({
          ...page,
          pet: {
            ...page.pet,
            name: optimisticPet.name,
            species: optimisticPet.species,
            breed: optimisticPet.breed,
            birthdate: optimisticPet.birthdate,
            avatarUrl: optimisticPet.avatarUrl,
            isGalleryPublic: optimisticPet.isGalleryPublic,
          },
        })),
      }))
      return { snapshot }
    },
    onSuccess: (savedPet) => {
      queryClient.setQueryData<{ items: PetItem[] }>(['pets'], (old) => {
        if (!old) return { items: [savedPet] }
        const exists = old.items.some((p) => p.id === savedPet.id)
        return exists
          ? { ...old, items: old.items.map((p) => (p.id === savedPet.id ? savedPet : p)) }
          : { ...old, items: [...old.items, savedPet] }
      })
      if (pet) {
        patchGalleryCache(queryClient, savedPet.id, (old: InfiniteData<GalleryResponse>) => ({
          ...old,
          pages: old.pages.map((page) => ({
            ...page,
            pet: {
              ...page.pet,
              name: savedPet.name,
              species: savedPet.species,
              breed: savedPet.breed,
              birthdate: savedPet.birthdate,
              avatarUrl: savedPet.avatarUrl,
              isGalleryPublic: savedPet.isGalleryPublic,
            },
          })),
        }))
        void queryClient.invalidateQueries({ queryKey: ['calendar'] })
        void queryClient.invalidateQueries({ queryKey: ['public-gallery', savedPet.id] })
      }
      showToast({
        message: !pet
          ? t('pets.welcomePetToast', { name: savedPet.name })
          : section === 'details' && !avatarTouched
            ? t('pets.petUpdatedToast', { name: savedPet.name })
            : t('pets.mochiUpdatedToast', { name: savedPet.name }),
        tone: 'success',
      })
      onSaved?.(savedPet)
      setClosing(true)
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.snapshot) {
        restoreQueryCaches(queryClient, ctx.snapshot)
      }
      setErrorMsg(err instanceof Error ? err.message : t('pets.saveFailed'))
    },
  })

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setErrorMsg(null)
    if (!name.trim()) {
      setSection('details')
      setErrorMsg(t('pets.nameFirstError'))
      return
    }
    saveMutation.mutate()
  }

  return createPortal(
    <div
      ref={backdropRef}
      role="dialog"
      aria-modal="true"
      aria-label={isEditing ? t('pets.customizeAria', { name: pet?.name ?? '' }) : t('pets.buildMochiPet')}
      className={`fixed inset-0 z-50 flex items-end justify-center overscroll-contain bg-black/50 pt-[max(0.75rem,env(safe-area-inset-top))] sm:items-center sm:p-4 ${
        closing ? 'motion-backdrop-exit' : 'motion-backdrop-enter'
      }`}
      onClick={requestClose}
    >
      <div
        ref={sheetRef}
        className={`flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-[var(--color-surface)] shadow-2xl sm:rounded-3xl ${
          closing ? 'motion-sheet-exit' : 'motion-sheet-enter'
        }`}
        onAnimationEnd={(e) => {
          if (closing && e.target === e.currentTarget) {
            onClose()
          }
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          data-sheet-drag-handle
          className="shrink-0 touch-none select-none bg-[var(--color-accent)] px-5 pb-3.5 pt-3"
        >
          <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-[var(--color-text)]/20 sm:hidden" />
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--color-primary)] text-white shadow-2xs">
                <Sparkles className="h-3.5 w-3.5" />
              </span>
              <h2 className="font-heading text-base font-extrabold text-[var(--color-text)]">
                {!isEditing
                  ? t('pets.addNewPet')
                  : section === 'details'
                    ? t('pets.editPetTitle', { name: pet?.name ?? '' })
                    : t('pets.studioTitle', { name: pet?.name ?? '' })}
              </h2>
            </div>
            <button
              type="button"
              onClick={requestClose}
              aria-label={t('pets.closeStudioAria')}
              className="motion-press flex h-8 w-8 items-center justify-center rounded-full bg-[var(--color-surface)] text-[var(--color-text)] shadow-2xs cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Mode Toggle: Mochi Avatar vs Pet Details */}
          <div className="mt-3 grid grid-cols-2 gap-1.5 rounded-full bg-[var(--color-surface)] p-1">
            <button
              type="button"
              onClick={() => setSection('avatar')}
              className={`motion-press petdesk-pill py-1.5 text-xs font-bold cursor-pointer ${
                section === 'avatar'
                  ? 'bg-[var(--color-primary)] text-white shadow-xs'
                  : 'text-[var(--color-text-soft)]'
              }`}
            >
              {t('pets.tabMochiAvatar')}
            </button>
            <button
              type="button"
              onClick={() => setSection('details')}
              className={`motion-press petdesk-pill py-1.5 text-xs font-bold cursor-pointer ${
                section === 'details'
                  ? 'bg-[var(--color-secondary)] text-white shadow-xs'
                  : 'text-[var(--color-text-soft)]'
              }`}
            >
              {t('pets.tabPetDetails')}
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <form
          id="pet-mochi-editor-form"
          onSubmit={handleSubmit}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4"
        >
          {errorMsg && (
            <div className="motion-modal-enter mb-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-600 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          {section === 'avatar' ? (
            <div key="avatar" className="motion-step-forward">
              <MochiAvatarBuilder
                value={mochiConfig}
                onChange={(next) => {
                  setMochiConfig(next)
                  setAvatarTouched(true)
                }}
                petName={name || pet?.name}
                species={species}
              />
            </div>
          ) : (
            <div key="details" className="motion-step-back space-y-4">
              <div>
                <label className="block text-xs font-bold text-[var(--color-text-soft)]">
                  {t('pets.nameLabel')}
                </label>
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t('pets.namePlaceholder')}
                  className="petdesk-pill mt-1.5 w-full border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-2.5 text-sm text-[var(--color-text)] focus:border-[var(--color-primary)] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[var(--color-text-soft)]">
                  {t('pets.speciesLabel')}
                </label>
                <div className="mt-2 flex flex-wrap gap-2">
                  {SPECIES_OPTIONS.map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => handleSpeciesChange(sp)}
                      className={`motion-press petdesk-pill inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold cursor-pointer ${
                        species === sp
                          ? 'bg-[var(--color-secondary)] text-white'
                          : 'border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-soft)]'
                      }`}
                    >
                      <PetSpeciesEmoji species={sp} className="h-4 w-4" />
                      <span>{getLocalizedSpeciesLabel(language, sp)}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[var(--color-text-soft)]">
                  {t('pets.breedLabel')}
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={breed}
                  onChange={(e) => setBreed(e.target.value)}
                  placeholder={t('pets.breedPlaceholder')}
                  className="petdesk-pill mt-1.5 w-full border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-2.5 text-sm text-[var(--color-text)] focus:border-[var(--color-primary)] focus:outline-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-bold text-[var(--color-text-soft)]">
                    {t('pets.birthdateLabel')}
                  </label>
                  {birthdate && (
                    <button
                      type="button"
                      onClick={() => setBirthdate('')}
                      className="motion-press text-[11px] font-semibold text-[var(--color-text-muted)] hover:text-red-500 cursor-pointer"
                    >
                      {t('gallery.clear')}
                    </button>
                  )}
                </div>
                <input
                  type="date"
                  max={toLocalDateInputValue(new Date())}
                  value={birthdate}
                  onChange={(e) => setBirthdate(e.target.value)}
                  className="petdesk-pill mt-1.5 block w-full min-w-0 max-w-full border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-2.5 text-sm text-[var(--color-text)] focus:border-[var(--color-primary)] focus:outline-none"
                />
              </div>

              <div className="rounded-2xl border border-[var(--color-divider)] bg-[var(--color-cream-soft)] p-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <span
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                        isGalleryPublic
                          ? 'bg-emerald-600 text-white dark:bg-emerald-500'
                          : 'bg-[var(--color-surface)] text-[var(--color-text-muted)]'
                      }`}
                    >
                      {isGalleryPublic ? (
                        <Globe className="h-4 w-4" />
                      ) : (
                        <Lock className="h-4 w-4" />
                      )}
                    </span>
                    <div>
                      <p className="font-heading text-xs font-extrabold text-[var(--color-text)]">
                        {t('gallery.petSettingTitle')}
                      </p>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--color-text-muted)]">
                        {t('gallery.petSettingBody')}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isGalleryPublic}
                    aria-label={t('gallery.petSettingTitle')}
                    onClick={() => setIsGalleryPublic((prev) => !prev)}
                    className={`motion-press relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                      isGalleryPublic
                        ? 'bg-emerald-600 dark:bg-emerald-500'
                        : 'bg-[var(--color-border)]'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 transform rounded-full bg-[#ffffff] shadow-xs transition-transform ${
                        isGalleryPublic ? 'translate-x-5.5' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                </div>
              </div>

              {!isEditing && (
                <button
                  type="button"
                  onClick={() => setSection('avatar')}
                  className="motion-press flex w-full items-center justify-between rounded-2xl border border-[var(--color-border)] bg-[var(--color-cream-soft)] px-4 py-3 text-left cursor-pointer hover:border-[var(--color-primary)]"
                >
                  <div>
                    <p className="font-heading text-xs font-bold text-[var(--color-text)]">
                      {t('pets.customizeMochiCardTitle')}
                    </p>
                    <p className="text-[11px] text-[var(--color-text-muted)]">
                      {t('pets.customizeMochiCardBody')}
                    </p>
                  </div>
                  <Sparkles className="h-4 w-4 shrink-0 text-[var(--color-primary)]" />
                </button>
              )}
            </div>
          )}
        </form>

        {/* Sticky Footer */}
        <div className="shrink-0 border-t border-[var(--color-divider)] bg-[var(--color-surface)] px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3.5 sm:pb-4">
          <button
            type="submit"
            form="pet-mochi-editor-form"
            disabled={saveMutation.isPending}
            className="motion-press petdesk-pill flex w-full items-center justify-center gap-2 bg-[var(--color-primary)] py-3 text-sm font-bold text-white shadow-sm hover:bg-[var(--color-primary-hover)] disabled:opacity-60 cursor-pointer"
          >
            {saveMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            {!isEditing
              ? t('pets.addPet')
              : section === 'details'
                ? t('common.saveChanges')
                : t('pets.saveMochiAvatar')}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

export function PetAvatarEditorSheet({
  open,
  pet,
  initialSection = 'avatar',
  onClose,
  onSaved,
}: PetAvatarEditorSheetProps) {
  if (!open) return null

  return (
    <PetAvatarEditorSheetInner
      key={`${pet?.id ?? 'new'}-${initialSection}`}
      pet={pet}
      initialSection={initialSection}
      onClose={onClose}
      onSaved={onSaved}
    />
  )
}
