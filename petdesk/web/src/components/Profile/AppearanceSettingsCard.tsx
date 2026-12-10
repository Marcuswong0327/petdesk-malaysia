import { Monitor, Moon, Sun, type LucideIcon } from 'lucide-react'
import { PaletteColorIcon } from '../Icons/PetColorIcons'
import { useTheme } from '../../contexts/ThemeContext'
import type { ThemePreference } from '../../lib/theme'

interface ThemeOption {
  value: ThemePreference
  label: string
  icon: LucideIcon
}

const THEME_OPTIONS: ThemeOption[] = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
]

export function AppearanceSettingsCard() {
  const { preference, resolvedTheme, setPreference } = useTheme()

  const statusText =
    preference === 'system'
      ? `Follows your device (${resolvedTheme === 'dark' ? 'Dark' : 'Light'})`
      : preference === 'dark'
        ? 'Cozy dark theme active'
        : 'Warm light theme active'

  return (
    <section className="petdesk-card mt-4 p-5">
      <div className="flex items-center gap-2.5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--color-primary-soft)]">
          <PaletteColorIcon className="h-6 w-6" />
        </span>
        <div className="min-w-0">
          <h2 className="font-heading text-base font-extrabold text-[var(--color-text)]">
            Appearance
          </h2>
          <p className="text-xs text-[var(--color-text-muted)]">{statusText}</p>
        </div>
      </div>

      <div
        role="radiogroup"
        aria-label="Appearance theme"
        className="mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-[var(--color-cream-soft)] p-1.5"
      >
        {THEME_OPTIONS.map((option) => {
          const Icon = option.icon
          const isActive = preference === option.value
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={isActive}
              onClick={() => setPreference(option.value)}
              className={`motion-press flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-bold transition cursor-pointer ${
                isActive
                  ? 'bg-[var(--color-primary)] text-white shadow-xs'
                  : 'text-[var(--color-text-soft)] hover:text-[var(--color-text)]'
              }`}
            >
              <Icon
                key={isActive ? `${option.value}-active` : option.value}
                className={`h-4 w-4 shrink-0 ${isActive ? 'motion-pop' : ''}`}
              />
              <span>{option.label}</span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
