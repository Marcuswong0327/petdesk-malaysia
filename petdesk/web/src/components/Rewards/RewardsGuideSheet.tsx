import { useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  ChevronRight,
  Flame,
  Sparkles,
  Users,
  X,
} from 'lucide-react'
import { api } from '../../lib/api'
import { useLanguage } from '../../contexts/LanguageContext'
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock'
import { useSheetSwipeToDismiss } from '../../hooks/useSheetSwipeToDismiss'

interface RewardsGuideSheetProps {
  open: boolean
  onClose: () => void
}

export function RewardsGuideSheet({ open, onClose }: RewardsGuideSheetProps) {
  const navigate = useNavigate()
  const { intlLocale, t } = useLanguage()
  const [closing, setClosing] = useState(false)
  useBodyScrollLock(open)

  const { backdropRef, sheetRef } = useSheetSwipeToDismiss({
    open,
    onDismiss: () => {
      setClosing(false)
      onClose()
    },
    disabled: closing,
  })

  const overviewQuery = useQuery({
    queryKey: ['rewards', 'overview'],
    queryFn: () => api.getRewardsOverview(),
    enabled: open,
    staleTime: 30_000,
  })

  if (!open) return null

  const requestClose = () => setClosing(true)

  const data = overviewQuery.data
  const pointsBalance = data?.pointsBalance ?? 0
  const cheapestCost =
    data && data.catalog.length > 0
      ? Math.min(...data.catalog.map((item) => item.pointsCost))
      : 700
  const progressToGiftPct = Math.min(
    100,
    Math.round((pointsBalance / Math.max(cheapestCost, 1)) * 100),
  )
  const starterTotalPoints = data?.starterKit.totalPossiblePoints ?? 70
  const starterBonusPoints = data?.starterKit.bonusPoints ?? 0

  const handleBrowseGifts = () => {
    setClosing(false)
    onClose()
    navigate('/rewards?tab=gifts')
  }

  return createPortal(
    <div
      ref={backdropRef}
      role="dialog"
      aria-modal="true"
      aria-label={t('rewardsGuide.aria')}
      className={`fixed inset-0 z-50 flex items-end justify-center overscroll-contain bg-black/50 pt-[max(0.75rem,env(safe-area-inset-top))] sm:items-center sm:p-4 ${
        closing ? 'motion-backdrop-exit' : 'motion-backdrop-enter'
      }`}
      onClick={requestClose}
    >
      <div
        ref={sheetRef}
        className={`flex max-h-full w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:max-h-[88dvh] sm:rounded-3xl ${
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
        <div
          data-sheet-drag-handle
          className="shrink-0 touch-none select-none bg-gradient-to-r from-[#FFA84C] to-[#F26B21] px-5 py-4 text-white"
        >
          <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-[#ffffff]/40 sm:hidden" />
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-white/85">
                {t('rewardsGuide.kicker')}
              </p>
              <h2 className="mt-0.5 font-heading text-lg font-extrabold">
                {t('rewardsGuide.title')}
              </h2>
            </div>
            <button
              type="button"
              onClick={requestClose}
              aria-label={t('rewardsGuide.closeAria')}
              className="motion-press flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/20 text-white hover:bg-white/30 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-5">
          {/* Step 1: Starter Kit */}
          <div className="rounded-2xl border border-[var(--color-divider)] bg-[var(--color-cream-soft)] p-3.5">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
                <Sparkles className="h-4.5 w-4.5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-heading text-sm font-extrabold text-[var(--color-text)]">
                    {t('rewardsGuide.step1Title')}
                  </h3>
                  <span className="rounded-full bg-[var(--color-primary)] px-2 py-0.5 text-[10px] font-extrabold text-white">
                    +{t('common.ptsValue', { count: starterTotalPoints })}
                  </span>
                </div>
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs leading-relaxed text-[var(--color-text-soft)]">
                  <li>{t('rewardsGuide.step1Item1')}</li>
                  <li>{t('rewardsGuide.step1Item2')}</li>
                  <li>{t('rewardsGuide.step1Item3')}</li>
                  <li>{t('rewardsGuide.step1Item4')}</li>
                  <li>{t('rewardsGuide.step1Item5')}</li>
                </ul>
                {starterBonusPoints > 0 && (
                  <p className="mt-2 text-xs font-semibold text-[var(--color-text)]">
                    {t('rewardsGuide.step1Bonus', { points: starterBonusPoints })}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Step 2: Daily Habits & 7-Day Streak */}
          <div className="rounded-2xl border border-[var(--color-divider)] bg-[var(--color-cream-soft)] p-3.5">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-600 dark:bg-amber-500/20 dark:text-amber-400">
                <Flame className="h-4.5 w-4.5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-heading text-sm font-extrabold text-[var(--color-text)]">
                    {t('rewardsGuide.step2Title')}
                  </h3>
                  <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-extrabold text-white">
                    {t('rewardsGuide.step2Badge')}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[var(--color-text-soft)]">
                  {t('rewardsGuide.step2Lead')}
                </p>
                <ul className="mt-1 list-disc space-y-1 pl-4 text-xs leading-relaxed text-[var(--color-text-soft)]">
                  <li>{t('rewardsGuide.step2Item1')}</li>
                  <li>{t('rewardsGuide.step2Item2')}</li>
                </ul>
              </div>
            </div>
          </div>

          {/* Step 3: Invite Friends */}
          <div className="rounded-2xl border border-[var(--color-divider)] bg-[var(--color-cream-soft)] p-3.5">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-teal-100 text-teal-700 dark:bg-[var(--color-secondary-soft)] dark:text-[var(--color-secondary-hover)]">
                <Users className="h-4.5 w-4.5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-heading text-sm font-extrabold text-[var(--color-text)]">
                    {t('rewardsGuide.step3Title')}
                  </h3>
                  <span className="rounded-full bg-[var(--color-secondary)] px-2 py-0.5 text-[10px] font-extrabold text-white">
                    {t('rewardsGuide.step3Badge')}
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-text-soft)]">
                  {t('rewardsGuide.step3Steps')}
                </p>
                <p className="mt-1.5 rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-bold text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300">
                  {t('rewardsGuide.step3Tip')}
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-text-soft)]">
                  {t('rewardsGuide.step3Summary', { friendPoints: starterTotalPoints })}
                </p>
              </div>
            </div>
          </div>

          {/* Step 4: Gift Progress & Browse Gifts Card */}
          <div className="overflow-hidden rounded-2xl bg-gradient-to-br from-[#FFA84C] via-[#F5842B] to-[#E65C1A] p-3.5 text-white shadow-sm">
            <div className="rounded-2xl bg-black/15 p-4">
              <div className="mb-2 flex items-center justify-between gap-2 text-sm font-extrabold">
                <span>
                  {pointsBalance >= cheapestCost
                    ? t('rewards.enoughPoints')
                    : t('rewards.awayFromGift', {
                        count: (cheapestCost - pointsBalance).toLocaleString(intlLocale),
                      })}
                </span>
                <span className="shrink-0">{progressToGiftPct}%</span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/25">
                <div
                  className="h-full rounded-full bg-[#ffffff] transition-all duration-300"
                  style={{ width: `${Math.max(progressToGiftPct, 4)}%` }}
                />
              </div>
              <p className="mt-3 text-xs font-medium text-white/90">
                {t('rewards.redeemSubtext')}
              </p>
              <div className="mt-3">
                <button
                  type="button"
                  onClick={handleBrowseGifts}
                  className="motion-press inline-flex items-center gap-1.5 rounded-full bg-[#ffffff] px-5 py-2.5 text-sm font-extrabold text-[#E65C1A] shadow-xs hover:brightness-95 cursor-pointer"
                >
                  {t('rewards.browseGifts')}
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="shrink-0 border-t border-[var(--color-divider)] bg-white px-5 py-3.5">
          <button
            type="button"
            onClick={requestClose}
            className="petdesk-pill motion-press w-full bg-[var(--color-primary)] py-2.5 text-sm font-extrabold text-white shadow-xs hover:bg-[var(--color-primary-hover)] cursor-pointer"
          >
            {t('rewardsGuide.ctaDone')}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
