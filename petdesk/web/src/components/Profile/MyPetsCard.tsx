import { useState } from 'react'
import { Palette, Pencil, Plus, Sparkles } from 'lucide-react'
import { useQuickAction } from '../../contexts/QuickActionContext'
import { useLanguage } from '../../contexts/LanguageContext'
import type { PetItem } from '../../lib/api'
import { formatShortMonthYear } from '../../lib/galleryUtils'
import { getLocalizedSpeciesLabel } from '../../i18n'
import { hasCustomPetAvatar, type MochiAvatarConfig } from '../../lib/mochiAvatar'
import { MochiAvatarSvg, PetAvatar } from '../Pets/PetAvatar'
import { PetAvatarEditorSheet } from '../Pets/PetAvatarEditorSheet'

const SHOWCASE_MOCHIS: ReadonlyArray<{ id: string; config: MochiAvatarConfig }> = [
  {
    id: 'oyen',
    config: {
      ears: 'cat',
      coat: 'oyen',
      pattern: 'tabby',
      face: 'happy',
      accessory: 'bell',
      bg: 'cream',
    },
  },
  {
    id: 'shiba',
    config: {
      ears: 'shiba',
      coat: 'caramel',
      pattern: 'shiba',
      face: 'blep',
      accessory: 'bandana',
      bg: 'mint',
    },
  },
  {
    id: 'bunny',
    config: {
      ears: 'bunny',
      coat: 'mochi',
      pattern: 'solid',
      face: 'joy',
      accessory: 'flower',
      bg: 'blush',
    },
  },
  {
    id: 'bird',
    config: {
      ears: 'bird',
      coat: 'matcha',
      pattern: 'solid',
      face: 'sparkle',
      accessory: 'star',
      bg: 'sunny',
    },
  },
]

export function MyPetsCard() {
  const { language, t } = useLanguage()
  const { pets, petsLoading, setSelectedPetId } = useQuickAction()
  const [editorState, setEditorState] = useState<{
    open: boolean
    pet: PetItem | null
    section: 'avatar' | 'details'
  }>({
    open: false,
    pet: null,
    section: 'avatar',
  })

  const openCreatePet = () => {
    setEditorState({ open: true, pet: null, section: 'details' })
  }

  const openCustomizePet = (pet: PetItem) => {
    setEditorState({ open: true, pet, section: 'avatar' })
  }

  const openEditPet = (pet: PetItem) => {
    setEditorState({ open: true, pet, section: 'details' })
  }

  return (
    <section className="petdesk-card mt-4 p-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-heading text-base font-extrabold text-[var(--color-text)]">
            {t('pets.title')}
          </h2>
          <p className="text-xs text-[var(--color-text-muted)]">
            {t('pets.subtitle')}
          </p>
        </div>

        <button
          type="button"
          onClick={openCreatePet}
          className="motion-press petdesk-pill inline-flex items-center gap-1.5 bg-[var(--color-primary)] px-3.5 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-[var(--color-primary-hover)] cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          {t('pets.addPet')}
        </button>
      </div>

      {petsLoading ? (
        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="h-20 animate-pulse rounded-2xl bg-[var(--color-cream-soft)]"
            />
          ))}
        </div>
      ) : pets.length === 0 ? (
        <div className="mt-4 flex flex-col items-center rounded-2xl border border-dashed border-[var(--color-border)] bg-[var(--color-cream-soft)] px-4 py-6 text-center">
          <div className="flex items-center -space-x-1">
            {SHOWCASE_MOCHIS.map((sample) => (
              <span
                key={sample.id}
                className="h-14 w-14 drop-shadow-[0_3px_5px_rgba(59,47,47,0.15)]"
              >
                <MochiAvatarSvg config={sample.config} />
              </span>
            ))}
          </div>
          <p className="mt-3 font-heading text-sm font-bold text-[var(--color-text)]">
            {t('pets.emptyTitle')}
          </p>
          <p className="mt-1 max-w-xs text-xs text-[var(--color-text-muted)]">
            {t('pets.emptyBody')}
          </p>
          <button
            type="button"
            onClick={openCreatePet}
            className="motion-press petdesk-pill mt-3.5 inline-flex items-center gap-1.5 bg-[var(--color-primary)] px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-[var(--color-primary-hover)] cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {t('pets.buildMochiPet')}
          </button>
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {pets.map((pet) => {
            const hasCustom = hasCustomPetAvatar(pet.avatarUrl)
            return (
              <div
                key={pet.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--color-divider)] bg-[var(--color-cream-soft)] p-3"
              >
                <button
                  type="button"
                  onClick={() => openEditPet(pet)}
                  className="motion-press flex min-w-0 flex-1 items-center gap-3 text-left cursor-pointer"
                >
                  <PetAvatar pet={pet} size="lg" shape="squircle" fallback="emoji" ring={hasCustom} />
                  <div className="min-w-0">
                    <p className="truncate font-heading text-sm font-extrabold text-[var(--color-text)]">
                      {pet.name}
                    </p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-[var(--color-surface)] px-2 py-0.5 text-[10px] font-bold text-[var(--color-text-soft)]">
                        {getLocalizedSpeciesLabel(language, pet.species)}
                      </span>
                      {pet.breed && (
                        <span className="truncate text-[11px] font-medium text-[var(--color-text-muted)]">
                          {pet.breed}
                        </span>
                      )}
                    </div>
                    {pet.birthdate && (
                      <p className="mt-0.5 text-[10px] font-semibold text-[var(--color-text-muted)]">
                        {t('pets.born', { date: formatShortMonthYear(pet.birthdate, language) })}
                      </p>
                    )}
                  </div>
                </button>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEditPet(pet)}
                    aria-label={t('pets.editAria', { name: pet.name })}
                    className="motion-press petdesk-pill inline-flex items-center gap-1 border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--color-text)] shadow-2xs hover:border-[var(--color-primary)] hover:text-[var(--color-primary)] cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5 text-[var(--color-text-soft)]" />
                    {t('common.edit')}
                  </button>

                  <button
                    type="button"
                    onClick={() => openCustomizePet(pet)}
                    aria-label={t('pets.customizeAria', { name: pet.name })}
                    className="motion-press petdesk-pill inline-flex items-center gap-1 border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--color-text)] shadow-2xs hover:border-[var(--color-primary)] hover:text-[var(--color-primary)] cursor-pointer"
                  >
                    <Palette className="h-3.5 w-3.5 text-[var(--color-primary)]" />
                    {hasCustom ? t('pets.style') : t('common.create')}
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <PetAvatarEditorSheet
        open={editorState.open}
        pet={editorState.pet}
        initialSection={editorState.section}
        onClose={() => setEditorState((prev) => ({ ...prev, open: false }))}
        onSaved={(savedPet) => {
          setSelectedPetId(savedPet.id)
        }}
      />
    </section>
  )
}
