import { useState } from 'react'
import { PenSquare, Sparkles, X } from 'lucide-react'
import { useLanguage } from '../../contexts/LanguageContext'

const DISMISS_STORAGE_KEY = 'petdesk_new_year_2027_banner_dismissed_v1'

interface NewYear2027BannerProps {
  onOpenCompose: () => void
}

export function NewYear2027Banner({ onOpenCompose }: NewYear2027BannerProps) {
  const { t } = useLanguage()
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(DISMISS_STORAGE_KEY) === '1'
    } catch {
      return false
    }
  })

  if (dismissed) return null

  const handleDismiss = () => {
    setDismissed(true)
    try {
      window.localStorage.setItem(DISMISS_STORAGE_KEY, '1')
    } catch {
      // Ignore storage failure
    }
  }

  return (
    <section className="petdesk-card relative mb-4 overflow-hidden border border-amber-300/80 bg-gradient-to-br from-[#FFF6E5] via-[#FFFBF2] to-[#FFEDE0] p-4 dark:border-amber-500/35 dark:from-[#2B2016] dark:via-[#231B16] dark:to-[#221A24]">
      {/* Subtle festive firework burst & twinkling stars (GPU-only, non-interactive) */}
      <svg
        aria-hidden="true"
        viewBox="0 0 120 120"
        className="motion-ny-burst pointer-events-none absolute -right-4 -top-4 h-28 w-28 text-amber-400/55 dark:text-amber-400/35"
        fill="none"
      >
        <g stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
          <line x1="60" y1="16" x2="60" y2="34" />
          <line x1="60" y1="86" x2="60" y2="104" />
          <line x1="16" y1="60" x2="34" y2="60" />
          <line x1="86" y1="60" x2="104" y2="60" />
          <line x1="29" y1="29" x2="41" y2="41" />
          <line x1="79" y1="79" x2="91" y2="91" />
          <line x1="91" y1="29" x2="79" y2="41" />
          <line x1="41" y1="79" x2="29" y2="91" />
        </g>
        <circle cx="60" cy="60" r="4" fill="#F5842B" />
        <circle cx="60" cy="10" r="2.2" fill="#F6CE5B" />
        <circle cx="108" cy="60" r="2.2" fill="#F5842B" />
        <circle cx="96" cy="24" r="2" fill="#66C5BD" />
        <circle cx="24" cy="96" r="2" fill="#F6CE5B" />
      </svg>

      <svg
        aria-hidden="true"
        viewBox="0 0 40 40"
        className="motion-ny-twinkle pointer-events-none absolute bottom-2 right-16 h-6 w-6 text-amber-500/70 dark:text-amber-300/60"
        fill="currentColor"
      >
        <path d="M20 4l2.8 11.2L34 18l-11.2 2.8L20 32l-2.8-11.2L6 18l11.2-2.8L20 4z" />
      </svg>

      <div className="relative flex items-start justify-between gap-2">
        <div className="flex items-start gap-3 min-w-0">
          <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#F6CE5B] via-[#F5842B] to-[#E85D75] text-[#ffffff] shadow-xs">
            <Sparkles className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h2 className="font-heading text-base font-extrabold text-[var(--color-text)]">
              {t('newYear2027.title')}
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-[var(--color-text-soft)]">
              {t('newYear2027.body')}
            </p>
            <div className="mt-3">
              <button
                type="button"
                onClick={onOpenCompose}
                className="motion-press petdesk-pill inline-flex items-center gap-1.5 bg-gradient-to-r from-[#F5842B] to-[#E69A28] px-4 py-1.5 text-xs font-extrabold text-[#ffffff] shadow-xs hover:brightness-105 cursor-pointer"
              >
                <PenSquare className="h-3.5 w-3.5" />
                {t('newYear2027.cta')}
              </button>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleDismiss}
          aria-label={t('newYear2027.dismissAria')}
          className="motion-press flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--color-text-muted)] hover:bg-black/5 hover:text-[var(--color-text)] dark:hover:bg-white/10 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </section>
  )
}
