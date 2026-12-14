import { useState } from 'react'
import { Link } from 'react-router-dom'
import { BellPlus, Flame, Gift, PenSquare, Plus, Sparkles } from 'lucide-react'
import type { PetItem, UserProfile } from '../../lib/api'
import { getGreeting } from '../../lib/time'
import { hasCustomPetAvatar, type MochiAvatarConfig } from '../../lib/mochiAvatar'
import { getLocalizedSpeciesLabel } from '../../i18n'
import { useLanguage } from '../../contexts/LanguageContext'
import { useQuickAction } from '../../contexts/QuickActionContext'
import { Avatar } from '../Common/Avatar'
import { MochiAvatarSvg, PetAvatar } from '../Pets/PetAvatar'
import { PetAvatarEditorSheet } from '../Pets/PetAvatarEditorSheet'

const PROMPT_SAMPLE_MOCHI: MochiAvatarConfig = {
  ears: 'cat',
  coat: 'oyen',
  pattern: 'tabby',
  face: 'happy',
  accessory: 'bell',
  bg: 'tangerine',
}

interface DashboardCardProps {
  user: UserProfile
  onOpenCompose: () => void
  onOpenReminder: () => void
}

export function DashboardCard({ user, onOpenCompose, onOpenReminder }: DashboardCardProps) {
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

  const firstName = user.displayName.split(/\s+/)[0] || user.displayName
  const greeting = getGreeting(language)
  const points = user.pointsBalance ?? 0
  const streak = user.currentStreak ?? 0
  const hasAnyCreatedAvatar = pets.some((pet) => hasCustomPetAvatar(pet.avatarUrl))

  const openCreatePet = () => {
    setEditorState({ open: true, pet: null, section: 'details' })
  }

  const openStylePet = (pet: PetItem) => {
    setEditorState({ open: true, pet, section: 'avatar' })
  }

  return (
    <section className="petdesk-card p-5">
      <div className="flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-3.5 min-w-0">
          <Avatar name={user.displayName} src={user.avatarUrl} size="lg" />
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
              {greeting}
            </p>
            <h2 className="truncate font-heading text-xl font-bold text-[var(--color-text)]">
              {t('dashboard.hey')} <span className="text-[var(--color-primary)]">{firstName}</span>
            </h2>
          </div>
        </div>

        <Link
          to="/rewards"
          aria-label={t('dashboard.openRewardsAria')}
          className="petdesk-pill motion-press inline-flex shrink-0 items-center gap-1.5 border border-orange-200 bg-gradient-to-r from-[#FFF6EB] to-[#FFEDD8] px-2.5 py-1.5 text-[11px] font-extrabold text-[var(--color-primary)] shadow-2xs hover:border-[var(--color-primary)] dark:border-orange-500/35 dark:from-[#33241B] dark:to-[#2B1F18]"
        >
          <Gift className="h-3.5 w-3.5 shrink-0" />
          <span>{t('common.ptsValue', { count: points })}</span>
          <span className="text-orange-300 dark:text-orange-500/50">·</span>
          <Flame className="h-3.5 w-3.5 shrink-0 text-amber-500 dark:text-amber-400" />
          <span>{t('dashboard.streakDaysShort', { count: streak })}</span>
        </Link>
      </div>

      {/* Pet Profile Avatars under User Profile */}
      {!petsLoading && (
        <div className="mt-3.5">
          {pets.length === 0 ? (
            <button
              type="button"
              onClick={openCreatePet}
              className="motion-press flex w-full items-center justify-between gap-3 rounded-2xl border border-dashed border-[var(--color-border)] bg-[var(--color-cream-soft)] px-3.5 py-2.5 text-left hover:border-[var(--color-primary)] cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="h-13 w-13 shrink-0 drop-shadow-[0_2px_4px_rgba(59,47,47,0.14)]">
                  <MochiAvatarSvg config={PROMPT_SAMPLE_MOCHI} />
                </span>
                <div className="min-w-0">
                  <p className="font-heading text-xs font-extrabold text-[var(--color-text)]">
                    {t('dashboard.createPetAvatarTitle')}
                  </p>
                  <p className="truncate text-[11px] text-[var(--color-text-muted)]">
                    {t('dashboard.createPetAvatarBody')}
                  </p>
                </div>
              </div>
              <span className="petdesk-pill inline-flex shrink-0 items-center gap-1 bg-[var(--color-primary)] px-3 py-1.5 text-[11px] font-bold text-white shadow-2xs">
                <Sparkles className="h-3 w-3" />
                {t('common.create')}
              </span>
            </button>
          ) : !hasAnyCreatedAvatar ? (
            <button
              type="button"
              onClick={() => openStylePet(pets[0])}
              className="motion-press flex w-full items-center justify-between gap-3 rounded-2xl border border-dashed border-[var(--color-border)] bg-[var(--color-cream-soft)] px-3.5 py-2.5 text-left hover:border-[var(--color-primary)] cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="h-13 w-13 shrink-0 drop-shadow-[0_2px_4px_rgba(59,47,47,0.14)]">
                  <MochiAvatarSvg config={PROMPT_SAMPLE_MOCHI} />
                </span>
                <div className="min-w-0">
                  <p className="font-heading text-xs font-extrabold text-[var(--color-text)]">
                    {t('dashboard.createNamedPetAvatarTitle', { name: pets[0].name })}
                  </p>
                  <p className="truncate text-[11px] text-[var(--color-text-muted)]">
                    {t('dashboard.createNamedPetAvatarBody')}
                  </p>
                </div>
              </div>
              <span className="petdesk-pill inline-flex shrink-0 items-center gap-1 bg-[var(--color-primary)] px-3 py-1.5 text-[11px] font-bold text-white shadow-2xs">
                <Sparkles className="h-3 w-3" />
                {t('common.create')}
              </span>
            </button>
          ) : (
            <div className="flex items-center gap-2.5 overflow-x-auto pb-0.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {pets.map((pet) => {
                const hasCustom = hasCustomPetAvatar(pet.avatarUrl)
                return (
                  <button
                    key={pet.id}
                    type="button"
                    onClick={() => openStylePet(pet)}
                    className="motion-press inline-flex shrink-0 items-center gap-2.5 rounded-2xl border border-[var(--color-divider)] bg-[var(--color-cream-soft)] py-1.5 pl-1.5 pr-3 text-left hover:border-[var(--color-primary)] cursor-pointer"
                  >
                    <span className="relative shrink-0">
                      <PetAvatar pet={pet} size="md" shape="squircle" fallback="emoji" ring={hasCustom} />
                      {!hasCustom && (
                        <span
                          aria-hidden="true"
                          className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[var(--color-primary)] text-white ring-2 ring-[var(--color-cream-soft)]"
                        >
                          <Sparkles className="h-2.5 w-2.5" />
                        </span>
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="max-w-[96px] truncate font-heading text-xs font-extrabold text-[var(--color-text)]">
                        {pet.name}
                      </p>
                      <p className="text-[10px] font-semibold text-[var(--color-text-muted)]">
                        {hasCustom
                          ? getLocalizedSpeciesLabel(language, pet.species)
                          : t('dashboard.createAvatar')}
                      </p>
                    </div>
                  </button>
                )
              })}

              <button
                type="button"
                onClick={openCreatePet}
                aria-label={t('dashboard.addAnotherPetAria')}
                className="motion-press inline-flex h-[60px] shrink-0 items-center gap-1 rounded-2xl border border-dashed border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-xs font-bold text-[var(--color-text-soft)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)] cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>{t('common.add')}</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Compact Personal Stats */}
      <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-[var(--color-cream-soft)] p-3 text-center">
        <Link
          to="/profile"
          className="rounded-xl py-1 transition hover:bg-white/75"
        >
          <p className="font-heading text-lg font-bold text-[var(--color-primary)]">
            {user.postsCount}
          </p>
          <p className="text-xs font-semibold text-[var(--color-text-soft)]">
            {t('profile.stats.posts')}
          </p>
        </Link>
        <Link
          to="/profile?tab=saved"
          className="rounded-xl py-1 transition hover:bg-white/75"
        >
          <p className="font-heading text-lg font-bold text-[var(--color-accent-dark)]">
            {user.savedCount ?? 0}
          </p>
          <p className="text-xs font-semibold text-[var(--color-text-soft)]">
            {t('profile.stats.saved')}
          </p>
        </Link>
        <Link
          to="/feed?tab=following"
          className="rounded-xl py-1 transition hover:bg-white/75"
        >
          <p className="font-heading text-lg font-bold text-[var(--color-secondary-hover)]">
            {user.followingCount}
          </p>
          <p className="text-xs font-semibold text-[var(--color-text-soft)]">
            {t('profile.stats.following')}
          </p>
        </Link>
      </div>

      {/* Quick Actions */}
      <div className="mt-4 flex flex-wrap gap-2.5">
        <button
          type="button"
          onClick={onOpenCompose}
          className="motion-press petdesk-pill flex flex-1 items-center justify-center gap-2 bg-[var(--color-primary)] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[var(--color-primary-hover)] cursor-pointer"
        >
          <PenSquare className="h-4 w-4" />
          {t('dashboard.newPost')}
        </button>
        <button
          type="button"
          onClick={onOpenReminder}
          className="motion-press petdesk-pill flex flex-1 items-center justify-center gap-2 border-2 border-[var(--color-secondary)] bg-white px-4 py-2.5 text-sm font-semibold text-[var(--color-text)] transition hover:bg-[var(--color-secondary-soft)] cursor-pointer"
        >
          <BellPlus className="h-4 w-4 text-[var(--color-secondary-hover)]" />
          {t('dashboard.createReminders')}
        </button>
      </div>

      <PetAvatarEditorSheet
        open={editorState.open}
        pet={editorState.pet}
        initialSection={editorState.section}
        onClose={() => setEditorState((prev) => ({ ...prev, open: false }))}
        onSaved={(savedPet) => setSelectedPetId(savedPet.id)}
      />
    </section>
  )
}
