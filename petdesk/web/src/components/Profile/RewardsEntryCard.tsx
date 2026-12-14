import { Link } from 'react-router-dom'
import { ChevronRight, Flame, Gift, Sparkles } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { api, type UserProfile } from '../../lib/api'
import { useLanguage } from '../../contexts/LanguageContext'

interface RewardsEntryCardProps {
  user: UserProfile
}

export function RewardsEntryCard({ user }: RewardsEntryCardProps) {
  const { intlLocale, t } = useLanguage()
  const overviewQuery = useQuery({
    queryKey: ['rewards', 'overview'],
    queryFn: () => api.getRewardsOverview(),
    staleTime: 30_000,
  })

  const overview = overviewQuery.data
  const points = overview?.pointsBalance ?? user.pointsBalance ?? 0
  const streak = overview?.streak.currentStreak ?? user.currentStreak ?? 0
  const starterDone = overview?.starterKit.completedCount ?? 0
  const starterTotal = overview?.starterKit.totalCount ?? 5
  const dailyDone = overview?.dailyHabits.completedCount ?? 0
  const dailyTotal = overview?.dailyHabits.totalCount ?? 2

  return (
    <section className="petdesk-card mt-4 overflow-hidden">
      <Link
        to="/rewards"
        className="motion-press block p-5 transition hover:bg-[var(--color-cream-soft)]/40"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#FFA84C] to-[#F26B21] text-white shadow-xs">
              <Gift className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-heading text-base font-extrabold text-[var(--color-text)]">
                  {t('rewardsEntry.title')}
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                  <Flame className="h-3 w-3 text-amber-600 dark:text-amber-400" />
                  {t('rewardsEntry.streak', { count: streak })}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
                {t('rewardsEntry.subtitle')}
              </p>
            </div>
          </div>

          <span className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--color-cream-soft)] text-[var(--color-primary)]">
            <ChevronRight className="h-4.5 w-4.5" />
          </span>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-[var(--color-cream-soft)] p-3 text-center">
          <div className="rounded-xl bg-[var(--color-surface)] px-2 py-2">
            <p className="font-heading text-sm font-extrabold text-[var(--color-primary)]">
              {t('common.ptsValue', { count: points.toLocaleString(intlLocale) })}
            </p>
            <p className="text-[10px] font-semibold text-[var(--color-text-muted)]">
              {t('rewardsEntry.pointsBalance')}
            </p>
          </div>
          <div className="rounded-xl bg-[var(--color-surface)] px-2 py-2">
            <p className="font-heading text-sm font-extrabold text-[var(--color-secondary-hover)]">
              {starterDone}/{starterTotal}
            </p>
            <p className="text-[10px] font-semibold text-[var(--color-text-muted)]">
              {t('rewardsEntry.starterKit')}
            </p>
          </div>
          <div className="rounded-xl bg-[var(--color-surface)] px-2 py-2">
            <p className="font-heading text-sm font-extrabold text-amber-600 dark:text-amber-400">
              {dailyDone}/{dailyTotal}
            </p>
            <p className="text-[10px] font-semibold text-[var(--color-text-muted)]">
              {t('rewardsEntry.dailyHabits')}
            </p>
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between gap-2 text-xs font-bold text-[var(--color-primary)]">
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5" />
            {t('rewardsEntry.openHub')}
          </span>
          <span>{t('common.viewAll')} →</span>
        </div>
      </Link>
    </section>
  )
}
