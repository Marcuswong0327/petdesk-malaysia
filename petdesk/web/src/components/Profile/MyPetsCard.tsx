import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Globe, KeyRound, Lock, Pencil, Plus, Sparkles, Stethoscope, Users, Wallet, X } from 'lucide-react'
import { useQuickAction } from '../../contexts/QuickActionContext'
import { useLanguage } from '../../contexts/LanguageContext'
import type { PetItem } from '../../lib/api'
import { formatShortMonthYear } from '../../lib/galleryUtils'
import { getLocalizedSpeciesLabel } from '../../i18n'
import { hasCustomPetAvatar, type MochiAvatarConfig } from '../../lib/mochiAvatar'
import { consumeVetSummarySheetReopen } from '../../lib/navigation'
import { MochiAvatarSvg, PetAvatar } from '../Pets/PetAvatar'
import { PetAvatarEditorSheet } from '../Pets/PetAvatarEditorSheet'
import { PetFamilySheet } from '../Pets/PetFamilySheet'
import { VetSummarySheet } from '../Pets/VetSummarySheet'
import { PlusUpgradeButton } from '../Billing/PlusUpgradeButton'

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

interface MyPetsCardProps {
  className?: string
}

export function MyPetsCard({ className = 'mt-4' }: MyPetsCardProps = {}) {
  const navigate = useNavigate()
  const { language, t } = useLanguage()
  const { pets, petsLoading, petQuota, setSelectedPetId } = useQuickAction()
  const [editorState, setEditorState] = useState<{
    open: boolean
    pet: PetItem | null
    section: 'avatar' | 'details'
  }>({
    open: false,
    pet: null,
    section: 'avatar',
  })
  const [familyPet, setFamilyPet] = useState<PetItem | null>(null)
  const [vetSummaryPetId, setVetSummaryPetId] = useState<string | null>(() =>
    consumeVetSummarySheetReopen(),
  )
  const vetSummaryPet = pets.find((p) => p.id === vetSummaryPetId) ?? null
  const [joinOpen, setJoinOpen] = useState(false)
  const [joinCode, setJoinCode] = useState('')
  const [petPlusBannerOpen, setPetPlusBannerOpen] = useState(false)

  const openCreatePet = () => {
    if (!petQuota.canAddMore) {
      setPetPlusBannerOpen(true)
      return
    }
    setPetPlusBannerOpen(false)
    setEditorState({ open: true, pet: null, section: 'details' })
  }

  const openCustomizePet = (pet: PetItem) => {
    setEditorState({ open: true, pet, section: 'avatar' })
  }

  const openEditPet = (pet: PetItem) => {
    setEditorState({ open: true, pet, section: 'details' })
  }

  const handleJoinCodeSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const clean = joinCode.trim().replace(/[^a-zA-Z0-9]/g, '').toUpperCase()
    if (!clean) return
    setJoinOpen(false)
    setJoinCode('')
    navigate(`/join-pet/${encodeURIComponent(clean)}`)
  }

  return (
    <section className={`petdesk-card p-5 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-heading text-base font-extrabold text-[var(--color-text)]">
              {t('pets.title')}
            </h2>
            <span className="rounded-full bg-[var(--color-cream-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--color-text-soft)]">
              {t('pets.quotaBadge', {
                used: petQuota.ownedCount,
                limit: petQuota.effectiveLimit,
              })}
            </span>
          </div>
          <p className="text-xs text-[var(--color-text-muted)]">
            {t('pets.subtitle')}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setJoinOpen((prev) => !prev)}
            className="motion-press petdesk-pill inline-flex items-center gap-1.5 border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 text-xs font-bold text-[var(--color-text)] hover:border-[var(--color-primary)] cursor-pointer"
          >
            <KeyRound className="h-3.5 w-3.5 text-[var(--color-secondary-hover)]" />
            {t('family.joinWithCode')}
          </button>

          <button
            type="button"
            onClick={openCreatePet}
            className={`motion-press petdesk-pill inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold shadow-xs cursor-pointer ${
              petQuota.canAddMore
                ? 'bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-hover)]'
                : 'border border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-200'
            }`}
          >
            {petQuota.canAddMore ? (
              <Plus className="h-3.5 w-3.5" />
            ) : (
              <Lock className="h-3.5 w-3.5" />
            )}
            {t('pets.addPet')}
          </button>
        </div>
      </div>

      {petPlusBannerOpen && !petQuota.canAddMore && (
        <div className="mt-3 flex items-start justify-between gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 dark:border-amber-500/30 dark:bg-amber-500/15">
          <div className="flex items-start gap-2.5">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" />
            <div className="text-xs">
              <p className="font-heading font-extrabold text-amber-900 dark:text-amber-200">
                {t('pets.plusLimitTitle')}
              </p>
              <p className="mt-0.5 leading-relaxed text-amber-800 dark:text-amber-200/90">
                {t('pets.plusLimitBody', {
                  free: petQuota.freeLimit,
                  plus: petQuota.plusLimit,
                })}
              </p>
              <PlusUpgradeButton />
            </div>
          </div>
          <button
            type="button"
            onClick={() => setPetPlusBannerOpen(false)}
            aria-label={t('common.close')}
            className="rounded-full p-1 text-amber-700 hover:bg-amber-100 dark:text-amber-300 dark:hover:bg-amber-500/20 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {joinOpen && (
        <form
          onSubmit={handleJoinCodeSubmit}
          className="mt-3 flex items-center gap-2 rounded-2xl border border-[var(--color-divider)] bg-[var(--color-cream-soft)] p-2.5"
        >
          <input
            type="text"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value)}
            placeholder={t('family.enterCodePlaceholder')}
            maxLength={16}
            className="petdesk-pill min-w-0 flex-1 border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-1.5 font-mono text-xs uppercase text-[var(--color-text)] placeholder:font-sans placeholder:normal-case placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-primary)] focus:outline-none"
          />
          <button
            type="submit"
            disabled={!joinCode.trim()}
            className="motion-press petdesk-pill shrink-0 bg-[var(--color-secondary)] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[var(--color-secondary-hover)] disabled:opacity-50 cursor-pointer"
          >
            {t('family.continue')}
          </button>
        </form>
      )}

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
            const isOwner = (pet.accessRole ?? 'OWNER') === 'OWNER'
            const coParentCount = pet.memberCount ?? 0
            return (
              <div
                key={pet.id}
                className="flex flex-col justify-between gap-2.5 rounded-2xl border border-[var(--color-divider)] bg-[var(--color-cream-soft)] p-3"
              >
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => (isOwner ? openCustomizePet(pet) : setFamilyPet(pet))}
                    aria-label={isOwner ? t('pets.customizeAria', { name: pet.name }) : t('family.manageAria', { name: pet.name })}
                    className="motion-press shrink-0 rounded-2xl cursor-pointer"
                  >
                    <PetAvatar pet={pet} size="lg" shape="squircle" fallback="emoji" ring={hasCustom} />
                  </button>

                  <button
                    type="button"
                    onClick={() => (isOwner ? openEditPet(pet) : setFamilyPet(pet))}
                    aria-label={isOwner ? t('pets.editAria', { name: pet.name }) : t('family.manageAria', { name: pet.name })}
                    className="motion-press group flex min-w-0 flex-1 items-center justify-between gap-2 text-left cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-heading text-sm font-extrabold text-[var(--color-text)] group-hover:text-[var(--color-primary)]">
                        {pet.name}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full bg-[var(--color-surface)] px-2 py-0.5 text-[10px] font-bold text-[var(--color-text-soft)]">
                          {getLocalizedSpeciesLabel(language, pet.species)}
                        </span>
                        {pet.isGalleryPublic && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                            <Globe className="h-2.5 w-2.5" />
                            {t('gallery.visibilityBadgePublic')}
                          </span>
                        )}
                        {!isOwner && pet.owner && (
                          <span className="rounded-full bg-[var(--color-secondary-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--color-secondary-hover)]">
                            {t('family.sharedBy', { name: pet.owner.displayName })}
                          </span>
                        )}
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

                    {isOwner && (
                      <span
                        aria-hidden="true"
                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-muted)] shadow-2xs transition-colors group-hover:border-[var(--color-primary)] group-hover:text-[var(--color-primary)]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </span>
                    )}
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-start gap-1.5 border-t border-[var(--color-divider)]/70 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedPetId(pet.id)
                      navigate('/vault')
                    }}
                    aria-label={t('vault.openAria', { name: pet.name })}
                    className="motion-press petdesk-pill inline-flex items-center gap-1 border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1 text-[11px] font-bold text-[var(--color-text)] shadow-2xs hover:border-amber-500 hover:text-amber-700 dark:hover:text-amber-300 cursor-pointer"
                  >
                    <Wallet className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                    <span>{t('vault.buttonLabel')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setVetSummaryPetId(pet.id)}
                    aria-label={t('vet.openAria', { name: pet.name })}
                    className="motion-press petdesk-pill inline-flex items-center gap-1 border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1 text-[11px] font-bold text-[var(--color-text)] shadow-2xs hover:border-teal-500 hover:text-teal-700 dark:hover:text-teal-300 cursor-pointer"
                  >
                    <Stethoscope className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                    <span>{t('vet.buttonLabel')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setFamilyPet(pet)}
                    aria-label={t('family.manageAria', { name: pet.name })}
                    className="motion-press petdesk-pill inline-flex items-center gap-1 border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1 text-[11px] font-bold text-[var(--color-text)] shadow-2xs hover:border-[var(--color-secondary)] hover:text-[var(--color-secondary-hover)] cursor-pointer"
                  >
                    <Users className="h-3.5 w-3.5 text-[var(--color-secondary-hover)]" />
                    <span>{t('family.buttonLabel')}</span>
                    {coParentCount > 0 && (
                      <span className="rounded-full bg-[var(--color-secondary-soft)] px-1.5 text-[10px] font-extrabold text-[var(--color-secondary-hover)]">
                        {coParentCount + 1}
                      </span>
                    )}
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

      <PetFamilySheet
        open={Boolean(familyPet)}
        pet={familyPet}
        onClose={() => setFamilyPet(null)}
        onLeftPet={(leftPetId) => {
          const remaining = pets.find((p) => p.id !== leftPetId)
          setSelectedPetId(remaining?.id ?? null)
        }}
      />

      <VetSummarySheet
        open={Boolean(vetSummaryPet)}
        pet={vetSummaryPet}
        onClose={() => setVetSummaryPetId(null)}
      />
    </section>
  )
}
