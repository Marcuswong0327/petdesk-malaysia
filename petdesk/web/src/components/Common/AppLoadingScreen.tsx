import { useEffect, useState } from 'react'
import { Lightbulb, Sparkles } from 'lucide-react'
import { useLanguage } from '../../contexts/LanguageContext'
import { MochiAvatarSvg } from '../Pets/PetAvatar'
import {
  getNextCyclingIndex,
  LOADING_MASCOTS,
  LOADING_TIP_KEYS,
  readBootSplashTipIndex,
} from '../../lib/loadingTips'

interface AppLoadingScreenProps {
  message?: string
  showTips?: boolean
}

export function AppLoadingScreen({ message, showTips = true }: AppLoadingScreenProps) {
  const { t } = useLanguage()
  const [tipIndex, setTipIndex] = useState<number>(() => readBootSplashTipIndex())
  const [mascotIndex, setMascotIndex] = useState<number>(0)

  // External browser interval sync: gently rotate tips and mascots if loading takes a few seconds
  useEffect(() => {
    if (!showTips) return
    const timer = window.setInterval(() => {
      setTipIndex((prev) => getNextCyclingIndex(prev, LOADING_TIP_KEYS.length))
      setMascotIndex((prev) => getNextCyclingIndex(prev, LOADING_MASCOTS.length))
    }, 3600)
    return () => {
      window.clearInterval(timer)
    }
  }, [showTips])

  const activeMascot = LOADING_MASCOTS[mascotIndex] ?? LOADING_MASCOTS[0]
  const activeTipKey = LOADING_TIP_KEYS[tipIndex] ?? LOADING_TIP_KEYS[0]

  const handleCycleTip = () => {
    setTipIndex((prev) => getNextCyclingIndex(prev, LOADING_TIP_KEYS.length))
  }

  const handleCycleMascot = () => {
    setMascotIndex((prev) => getNextCyclingIndex(prev, LOADING_MASCOTS.length))
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[var(--color-bg)] px-6 py-8 text-[var(--color-text)]"
    >
      {/* Subtle warm brand ambient backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_26%,rgba(245,132,43,0.14),transparent_56%),radial-gradient(circle_at_82%_76%,rgba(102,197,189,0.12),transparent_50%)] dark:bg-[radial-gradient(circle_at_50%_26%,rgba(245,132,43,0.16),transparent_56%),radial-gradient(circle_at_82%_76%,rgba(92,188,180,0.11),transparent_50%)]"
      />

      <div className="relative z-10 flex w-full max-w-[340px] flex-col items-center text-center">
        {/* Cute Animated Mochi Pet Stage */}
        <button
          type="button"
          onClick={handleCycleMascot}
          aria-label={t('loading.avatarAria')}
          className="motion-press relative flex h-[136px] w-[136px] items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] cursor-pointer"
        >
          <span
            aria-hidden="true"
            className="motion-pet-aura absolute h-28 w-28 rounded-full bg-gradient-to-br from-[#f5842b]/20 to-[#f6ce5b]/25 dark:from-[#f5842b]/25 dark:to-[#5cbcb4]/18"
          />
          <span
            aria-hidden="true"
            className="motion-pet-shadow absolute bottom-2.5 h-3.5 w-[68px] rounded-full bg-[#3b2f2f]/20 dark:bg-black/45"
          />

          {/* Floating sparkles around mascot */}
          <Sparkles
            aria-hidden="true"
            className="motion-pet-sparkle pointer-events-none absolute right-2.5 top-2.5 h-4 w-4 text-[#f6ce5b]"
          />
          <span
            aria-hidden="true"
            style={{ animationDelay: '0.75s' }}
            className="motion-pet-sparkle pointer-events-none absolute left-3 top-6 h-2.5 w-2.5 rounded-full bg-[#e85d75]"
          />
          <span
            aria-hidden="true"
            style={{ animationDelay: '1.35s' }}
            className="motion-pet-sparkle pointer-events-none absolute bottom-7 right-2 h-2.5 w-2.5 rounded-full bg-[var(--color-secondary)]"
          />

          <span
            key={activeMascot.id}
            className="motion-pet-hop relative z-10 block h-[104px] w-[104px] drop-shadow-[0_6px_10px_rgba(59,47,47,0.14)]"
          >
            <MochiAvatarSvg config={activeMascot.config} />
          </span>
        </button>

        {/* Brand Wordmark & Status */}
        <p className="mt-3.5 font-heading text-[26px] font-bold leading-none tracking-tight text-[var(--color-text)]">
          Pet<span className="text-[var(--color-primary)]">Desk</span>
        </p>
        <p className="mt-2 text-[13px] font-semibold text-[var(--color-text-muted)]">
          {message ?? t('loading.status')}
        </p>

        {/* Animated Brand Dots */}
        <div aria-hidden="true" className="mt-3.5 inline-flex items-center gap-2">
          <span className="motion-loading-dot h-2 w-2 rounded-full bg-[var(--color-primary)]" />
          <span
            style={{ animationDelay: '0.16s' }}
            className="motion-loading-dot h-2 w-2 rounded-full bg-[var(--color-secondary)]"
          />
          <span
            style={{ animationDelay: '0.32s' }}
            className="motion-loading-dot h-2 w-2 rounded-full bg-[#f6ce5b]"
          />
        </div>

        {/* Helpful App Tips Card */}
        {showTips && (
          <button
            type="button"
            onClick={handleCycleTip}
            className="motion-press mt-6 w-full rounded-[20px] border border-[var(--color-divider)] bg-[var(--color-surface)] px-4 py-3.5 text-left shadow-[0_8px_24px_rgba(59,47,47,0.06)] dark:shadow-[0_10px_28px_rgba(0,0,0,0.34)] cursor-pointer"
          >
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-primary-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[#d96b14] dark:text-[#ffb270]">
                <Lightbulb className="h-3 w-3 shrink-0" />
                <span>{t('loading.tipLabel')}</span>
              </span>
              <span className="text-[11px] font-medium text-[var(--color-text-muted)]">
                {t('loading.tapForNextTip')}
              </span>
            </div>
            <p
              key={activeTipKey}
              className="motion-page-enter min-h-[39px] text-[13px] font-medium leading-relaxed text-[var(--color-text-soft)]"
            >
              {t(activeTipKey)}
            </p>
          </button>
        )}
      </div>
    </div>
  )
}
