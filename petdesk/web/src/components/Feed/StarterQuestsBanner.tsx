import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, ChevronRight, Flame, Gift, HelpCircle, Sparkles, X } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { api } from '../../lib/api'
import { RewardsGuideSheet } from '../Rewards/RewardsGuideSheet'

const DISMISS_STORAGE_KEY = 'petdesk_starter_quests_banner_dismissed_v1'

export function StarterQuestsBanner() {
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(DISMISS_STORAGE_KEY) === '1'
    } catch {
      return false
    }
  })
  const [guideOpen, setGuideOpen] = useState(false)

  const overviewQuery = useQuery({
    queryKey: ['rewards', 'overview'],
    queryFn: () => api.getRewardsOverview(),
    staleTime: 30_000,
    enabled: !dismissed,
  })

  if (dismissed) return null

  const overview = overviewQuery.data
  // Hide once all 5 starter quests are completed AND user already lit today's streak
  if (
    overview &&
    overview.starterKit.completedCount >= overview.starterKit.totalCount &&
    overview.streak.activeToday
  ) {
    return null
  }

  const starterDone = overview?.starterKit.completedCount ?? 0
  const starterTotal = overview?.starterKit.totalCount ?? 5
  const starterAllDone = overview ? starterDone >= starterTotal : false
  const pct = Math.round((starterDone / Math.max(starterTotal, 1)) * 100)

  const handleDismiss = () => {
    setDismissed(true)
    try {
      window.localStorage.setItem(DISMISS_STORAGE_KEY, '1')
    } catch {
      // ignore storage failure
    }
  }

  return (
    <>
      <section className="petdesk-card mb-4 overflow-hidden border border-orange-200/80 bg-gradient-to-br from-[#FFF9F2] via-[#FFFFFF] to-[#F2FBF9] p-4 dark:border-[var(--color-border)] dark:from-[#261E19] dark:via-[#201B18] dark:to-[#1A2524]">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2.5 min-w-0">
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#FFA84C] to-[#F26B21] text-white shadow-xs">
              {starterAllDone ? <Flame className="h-4.5 w-4.5" /> : <Gift className="h-4.5 w-4.5" />}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <p className="font-heading text-sm font-extrabold text-[var(--color-text)]">
                  {starterAllDone
                    ? 'Keep Your Daily Streak Alive! 🔥'
                    : 'Earn FREE Shopee Pet Gifts & RM 15 TnG!'}
                </p>
                <span className="rounded-full bg-[var(--color-primary-soft)] px-2 py-0.5 text-[10px] font-extrabold text-[var(--color-primary)]">
                  100 pts = RM 1.50
                </span>
              </div>
              <p className="mt-0.5 text-xs leading-relaxed text-[var(--color-text-soft)]">
                {starterAllDone
                  ? 'Log 1 pet care entry, reminder, comment (+10), or photo (+10) today to extend your 7-day streak bonus.'
                  : `Finish your 5-step Starter Kit (+125 pts), do daily pet habits (+30 pts/day), or invite friends (+1,450 pts at 10 friends)!`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Dismiss rewards tip"
            className="motion-press flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--color-text-muted)] hover:bg-black/5 hover:text-[var(--color-text)] dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!starterAllDone && overview && (
          <div className="mt-3">
            <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold">
              <span className="inline-flex items-center gap-1 text-[var(--color-text-soft)]">
                <Sparkles className="h-3.5 w-3.5 text-[var(--color-primary)]" />
                Starter Kit Progress ({starterDone}/{starterTotal} done)
              </span>
              <span className="text-[var(--color-primary)]">+25 pts bonus at 5/5</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-orange-100 dark:bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#FFA84C] to-[#F26B21] transition-all duration-300"
                style={{ width: `${Math.max(pct, 6)}%` }}
              />
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {overview.starterKit.tasks.map((task) => (
                <span
                  key={task.key}
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    task.completed
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                      : 'bg-[var(--color-surface)] text-[var(--color-text-muted)] ring-1 ring-[var(--color-divider)]'
                  }`}
                >
                  {task.completed && <CheckCircle2 className="h-2.5 w-2.5" />}
                  {task.key === 'ADD_HOMESCREEN'
                    ? 'Home Screen'
                    : task.key === 'ENABLE_NOTIFICATIONS'
                      ? 'Push Alerts'
                      : task.key === 'CREATE_PET'
                        ? 'Add Pet'
                        : task.key === 'FIRST_PHOTO_POST'
                          ? 'Photo Post'
                          : 'Like Post'}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Link
            to="/rewards"
            className="petdesk-pill motion-press inline-flex items-center gap-1.5 bg-[var(--color-primary)] px-3.5 py-1.5 text-xs font-extrabold text-white shadow-xs hover:bg-[var(--color-primary-hover)]"
          >
            View Quests &amp; Gifts
            <ChevronRight className="h-3.5 w-3.5" />
          </Link>
          <button
            type="button"
            onClick={() => setGuideOpen(true)}
            className="petdesk-pill motion-press inline-flex items-center gap-1 border border-[var(--color-border)] bg-white px-3 py-1.5 text-xs font-bold text-[var(--color-text-soft)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)] cursor-pointer"
          >
            <HelpCircle className="h-3.5 w-3.5" />
            How it works
          </button>
        </div>
      </section>

      <RewardsGuideSheet open={guideOpen} onClose={() => setGuideOpen(false)} />
    </>
  )
}
