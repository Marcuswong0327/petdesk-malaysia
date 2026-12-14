import { Check } from 'lucide-react'
import { GlobeColorIcon } from '../Icons/PetColorIcons'
import { useLanguage } from '../../contexts/LanguageContext'
import { usePreferenceSync } from '../../hooks/usePreferenceSync'
import { LANGUAGE_OPTIONS } from '../../lib/i18n'

export function LanguageSettingsCard() {
  const { language, t } = useLanguage()
  const { selectLanguage } = usePreferenceSync()

  const statusText =
    language === 'zh'
      ? t('settings.language.statusZh')
      : language === 'ms'
        ? t('settings.language.statusMs')
        : t('settings.language.statusEn')

  return (
    <section className="petdesk-card mt-4 p-5">
      <div className="flex items-center gap-2.5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--color-secondary-soft)]">
          <GlobeColorIcon className="h-6 w-6" />
        </span>
        <div className="min-w-0">
          <h2 className="font-heading text-base font-extrabold text-[var(--color-text)]">
            {t('settings.language.title')}
          </h2>
          <p className="text-xs text-[var(--color-text-muted)]">{statusText}</p>
        </div>
      </div>

      <div
        role="radiogroup"
        aria-label={t('settings.language.aria')}
        className="mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-[var(--color-cream-soft)] p-1.5"
      >
        {LANGUAGE_OPTIONS.map((option) => {
          const isActive = language === option.value
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={isActive}
              onClick={() => selectLanguage(option.value)}
              className={`motion-press flex items-center justify-center gap-1 rounded-xl px-2 py-2.5 text-xs font-bold transition cursor-pointer ${
                isActive
                  ? 'bg-[var(--color-primary)] text-white shadow-xs'
                  : 'text-[var(--color-text-soft)] hover:text-[var(--color-text)]'
              }`}
            >
              {isActive && (
                <Check
                  key={`${option.value}-active`}
                  className="motion-pop h-3.5 w-3.5 shrink-0"
                />
              )}
              <span className="truncate">{option.label}</span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
