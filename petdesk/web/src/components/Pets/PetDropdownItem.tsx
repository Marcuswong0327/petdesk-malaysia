import { Check, Pencil } from 'lucide-react'
import type { PetItem } from '../../lib/api'
import { hasCustomPetAvatar } from '../../lib/mochiAvatar'
import { getLocalizedSpeciesLabel } from '../../i18n'
import { useLanguage } from '../../contexts/LanguageContext'
import { PetAvatar } from './PetAvatar'

export interface PetDropdownItemProps {
  pet: PetItem
  active: boolean
  avatarSize?: 'sm' | 'md'
  showSharedBadge?: boolean
  onSelect: () => void
  onEdit?: () => void
}

export function PetDropdownItem({
  pet,
  active,
  avatarSize = 'md',
  showSharedBadge = false,
  onSelect,
  onEdit,
}: PetDropdownItemProps) {
  const { language, t } = useLanguage()
  const hasCustom = hasCustomPetAvatar(pet.avatarUrl)
  const isOwner = (pet.accessRole ?? 'OWNER') === 'OWNER'
  const isShared =
    showSharedBadge && (pet.accessRole === 'CAREGIVER' || (pet.memberCount ?? 0) > 0)

  return (
    <div
      className={`flex w-full items-center gap-1.5 rounded-xl p-1 pr-2 transition-colors ${
        active
          ? 'bg-[var(--color-primary-soft)] text-[var(--color-primary)]'
          : 'text-[var(--color-text)] hover:bg-[var(--color-cream-soft)]'
      }`}
    >
      <button
        type="button"
        onClick={onSelect}
        className="motion-press flex min-w-0 flex-1 items-center justify-between gap-2 rounded-lg px-1.5 py-1 text-left text-xs font-semibold cursor-pointer"
      >
        <span className={`flex min-w-0 items-center ${avatarSize === 'md' ? 'gap-3' : 'gap-2.5'}`}>
          <PetAvatar
            pet={pet}
            size={avatarSize}
            shape="squircle"
            fallback="emoji"
            ring={hasCustom}
          />
          <span className="min-w-0">
            <span
              className={`block truncate font-extrabold ${
                avatarSize === 'md' ? 'text-[13px]' : 'text-xs'
              }`}
            >
              {pet.name}
            </span>
            <span
              className={`flex items-center gap-1.5 font-medium text-[var(--color-text-muted)] ${
                avatarSize === 'md' ? 'text-[11px]' : 'text-[10px]'
              }`}
            >
              <span>{getLocalizedSpeciesLabel(language, pet.species)}</span>
              {isShared && (
                <span className="rounded-full bg-[var(--color-secondary-soft)] px-1.5 py-0.2 text-[9px] font-bold text-[var(--color-secondary-hover)]">
                  {t('family.sharedBadge')}
                </span>
              )}
            </span>
          </span>
        </span>
        {active && <Check className="h-4 w-4 shrink-0" />}
      </button>

      {onEdit && isOwner && (
        <button
          type="button"
          onClick={onEdit}
          aria-label={t('pets.editAria', { name: pet.name })}
          title={t('pets.editPetTitle', { name: pet.name })}
          className={`motion-press flex h-7 w-7 shrink-0 items-center justify-center rounded-full border shadow-2xs transition-colors cursor-pointer ${
            active
              ? 'border-[var(--color-primary)]/35 bg-[var(--color-surface)] text-[var(--color-primary)] hover:border-[var(--color-primary)]'
              : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-muted)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]'
          }`}
        >
          <Pencil className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  )
}
