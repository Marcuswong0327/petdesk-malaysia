import { useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowDown,
  ArrowLeft,
  Award,
  CheckCircle2,
  ChevronRight,
  Clock,
  ExternalLink,
  Flame,
  Gift,
  HelpCircle,
  History,
  Loader2,
  MessageCircle,
  PackageCheck,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import {
  api,
  type DailyHabitItem,
  type PointLedgerItem,
  type RewardCatalogItem,
  type RewardCategory,
  type StarterTaskItem,
} from '../lib/api'
import { AppShell } from '../components/Layout/AppShell'
import { ReferralSettingsCard } from '../components/Profile/ReferralSettingsCard'
import { RewardsGuideSheet } from '../components/Rewards/RewardsGuideSheet'
import { RedeemConfirmSheet } from '../components/Rewards/RedeemConfirmSheet'
import { RewardItemVisual } from '../components/Rewards/RewardItemVisual'
import { navigateBackOrFallback } from '../lib/navigation'

type RewardsTab = 'quests' | 'referrals' | 'gifts'

function getStarterActionLink(key: StarterTaskItem['key']): { to: string; label: string } {
  switch (key) {
    case 'ADD_HOMESCREEN':
      return { to: '/profile', label: 'Setup Guide' }
    case 'ENABLE_NOTIFICATIONS':
      return { to: '/profile', label: 'Turn On' }
    case 'CREATE_PET':
      return { to: '/calendar', label: 'Add Pet' }
    case 'FIRST_PHOTO_POST':
      return { to: '/feed', label: 'Share Photo' }
    case 'FIRST_LIKE':
      return { to: '/feed', label: 'Browse Feed' }
  }
}

function getHabitActionLink(key: DailyHabitItem['key']): { to: string; label: string } {
  switch (key) {
    case 'CARE_LOG':
      return { to: '/calendar', label: 'Log Care' }
    case 'REMINDER':
      return { to: '/calendar', label: 'Reminders' }
  }
}

function formatLedgerLabel(entry: PointLedgerItem): string {
  const meta = entry.metadata ?? {}
  switch (entry.type) {
    case 'ONBOARDING_TASK':
      return typeof meta.title === 'string' ? `Starter Quest: ${meta.title}` : 'Starter Quest Completed'
    case 'ONBOARDING_BONUS':
      return 'Starter Kit 5/5 Completion Bonus'
    case 'REFERRAL_QUALIFIED':
      return 'Qualified Referred Friend Bonus'
    case 'REFERRAL_MILESTONE':
      return typeof meta.label === 'string'
        ? `Referral Milestone: ${meta.label}`
        : 'Referral Milestone Bonus'
    case 'DAILY_HABIT':
      return typeof meta.title === 'string' ? `Daily Habit: ${meta.title}` : 'Daily Pet Habit'
    case 'DAILY_STREAK':
      return typeof meta.streakCount === 'number'
        ? `Daily Streak Bonus (Day ${meta.streakCount})`
        : 'Daily Streak Bonus'
    case 'REDEMPTION':
      return typeof meta.itemTitle === 'string'
        ? `Redeemed: ${meta.itemTitle}${typeof meta.code === 'string' ? ` (${meta.code})` : ''}`
        : 'Gift Redemption'
    case 'REDEMPTION_REFUND':
      return typeof meta.code === 'string'
        ? `Refunded Redemption (${meta.code})`
        : 'Redemption Points Refunded'
    default:
      return 'Points Adjustment'
  }
}

function categoryBadgeStyle(category: RewardCategory): { bg: string; label: string } {
  switch (category) {
    case 'CAT':
      return {
        bg: 'bg-purple-50 text-purple-700 dark:bg-purple-500/20 dark:text-purple-300',
        label: 'Cat',
      }
    case 'DOG':
      return {
        bg: 'bg-sky-50 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300',
        label: 'Dog',
      }
    default:
      return {
        bg: 'bg-teal-50 text-teal-700 dark:bg-teal-500/20 dark:text-teal-300',
        label: 'Dogs & Cats',
      }
  }
}

function redemptionStatusBadge(status: string): string {
  switch (status) {
    case 'SHIPPED':
      return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
    case 'APPROVED':
      return 'bg-sky-50 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300'
    case 'REJECTED':
      return 'bg-red-50 text-red-600 dark:bg-red-500/20 dark:text-red-300'
    default:
      return 'bg-amber-50 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
  }
}

export function RewardsPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const rawTab = searchParams.get('tab')
  const activeTab: RewardsTab =
    rawTab === 'referrals' || rawTab === 'gifts' ? rawTab : 'quests'

  const [guideOpen, setGuideOpen] = useState(false)
  const [selectedItem, setSelectedItem] = useState<RewardCatalogItem | null>(null)
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | RewardCategory>('ALL')
  const [highlightHabits, setHighlightHabits] = useState(false)
  const dailyHabitsRef = useRef<HTMLElement | null>(null)

  const handleScrollToDailyHabits = () => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    dailyHabitsRef.current?.scrollIntoView({
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
      block: 'start',
    })
    setHighlightHabits(true)
    window.setTimeout(() => setHighlightHabits(false), 1400)
  }

  const overviewQuery = useQuery({
    queryKey: ['rewards', 'overview'],
    queryFn: () => api.getRewardsOverview(),
  })

  const setTab = (next: RewardsTab) => {
    if (next === 'quests') {
      setSearchParams({}, { replace: true })
    } else {
      setSearchParams({ tab: next }, { replace: true })
    }
  }

  const data = overviewQuery.data
  const cheapestCost =
    data && data.catalog.length > 0
      ? Math.min(...data.catalog.map((i) => i.pointsCost))
      : 700
  const progressToGiftPct = data
    ? Math.min(100, Math.round((data.pointsBalance / Math.max(cheapestCost, 1)) * 100))
    : 0

  const filteredCatalog =
    data?.catalog.filter((item) =>
      categoryFilter === 'ALL' ? true : item.category === categoryFilter,
    ) ?? []

  return (
    <AppShell>
      {/* Top Bar */}
      <header className="sticky top-0 z-20 -mx-3 mb-4 flex items-center justify-between gap-2 bg-[var(--color-bg)]/95 px-3 py-2.5 backdrop-blur sm:-mx-6 sm:px-6">
        <button
          type="button"
          onClick={() => navigateBackOrFallback(navigate, '/feed')}
          aria-label="Go back"
          className="motion-press flex h-10 w-10 items-center justify-center rounded-full bg-[var(--color-surface)] text-[var(--color-text)] shadow-xs hover:text-[var(--color-primary)] cursor-pointer"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>

        <h1 className="font-heading text-lg font-extrabold text-[var(--color-text)]">
          PetDesk Rewards
        </h1>

        <button
          type="button"
          onClick={() => setGuideOpen(true)}
          className="petdesk-pill motion-press inline-flex items-center gap-1.5 bg-white px-3 py-2 text-xs font-bold text-[var(--color-primary)] shadow-xs hover:bg-[var(--color-primary-soft)] cursor-pointer"
        >
          <HelpCircle className="h-4 w-4" />
          Guide
        </button>
      </header>

      {overviewQuery.isLoading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-7 w-7 animate-spin text-[var(--color-primary)]" />
        </div>
      ) : overviewQuery.isError || !data ? (
        <div className="petdesk-card p-6 text-center">
          <p className="font-heading text-sm font-bold text-red-600">
            Could not load your rewards dashboard right now.
          </p>
          <button
            type="button"
            onClick={() => void overviewQuery.refetch()}
            className="petdesk-pill motion-press mt-3 bg-[var(--color-primary)] px-4 py-2 text-xs font-bold text-white cursor-pointer"
          >
            Try Again
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Hero Balance Card */}
          <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-[#FFA84C] via-[#F5842B] to-[#E65C1A] p-5 text-white shadow-md">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-white/85">
                  Your PetDesk Points
                </p>
                <div className="mt-1 flex items-baseline gap-2.5">
                  <p className="font-heading text-3xl font-extrabold tracking-tight">
                    {data.pointsBalance.toLocaleString()} pts
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 rounded-2xl bg-white/20 px-3 py-2 backdrop-blur-xs">
                <Flame className="h-4.5 w-4.5 text-yellow-200" />
                <div>
                  <p className="font-heading text-sm font-extrabold leading-none">
                    {data.streak.currentStreak}d Streak
                  </p>
                  <p className="mt-0.5 text-[10px] font-semibold text-white/85">
                    {data.streak.activeToday ? 'Lit today ✓' : 'Do 1 habit today'}
                  </p>
                </div>
              </div>
            </div>

            {/* Progress bar to next redeemable gift */}
            <div className="mt-4 rounded-2xl bg-black/15 p-3">
              <div className="mb-1.5 flex items-center justify-between text-xs font-bold">
                <span>
                  {data.pointsBalance >= cheapestCost
                    ? 'You have enough points to claim a FREE gift! 🎁'
                    : `${cheapestCost - data.pointsBalance} pts away from your first Shopee gift`}
                </span>
                <span>{progressToGiftPct}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-white/25">
                <div
                  className="h-full rounded-full bg-[#ffffff] transition-all duration-300"
                  style={{ width: `${Math.max(progressToGiftPct, 4)}%` }}
                />
              </div>
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-white/90">
                <span>Redeem Shopee pet treats, toys &amp; Touch &apos;n Go e-Vouchers</span>
                <button
                  type="button"
                  onClick={() => setTab('gifts')}
                  className="motion-press inline-flex items-center gap-1 rounded-full bg-[#ffffff] px-3 py-1 text-[11px] font-extrabold text-[#E65C1A] shadow-2xs cursor-pointer"
                >
                  Browse Gifts
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </section>

          {/* 3-Tab Switcher */}
          <div className="grid grid-cols-3 gap-2 rounded-2xl bg-white p-1.5 shadow-xs">
            <button
              type="button"
              onClick={() => setTab('quests')}
              className={`motion-press flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold transition cursor-pointer ${
                activeTab === 'quests'
                  ? 'bg-[var(--color-primary)] text-white shadow-xs'
                  : 'text-[var(--color-text-soft)] hover:bg-[var(--color-cream-soft)]'
              }`}
            >
              <Flame className="h-3.5 w-3.5" />
              Quests
            </button>
            <button
              type="button"
              onClick={() => setTab('referrals')}
              className={`motion-press flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold transition cursor-pointer ${
                activeTab === 'referrals'
                  ? 'bg-[var(--color-secondary)] text-white shadow-xs'
                  : 'text-[var(--color-text-soft)] hover:bg-[var(--color-cream-soft)]'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              Referrals
            </button>
            <button
              type="button"
              onClick={() => setTab('gifts')}
              className={`motion-press flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold transition cursor-pointer ${
                activeTab === 'gifts'
                  ? 'bg-[var(--color-primary)] text-white shadow-xs'
                  : 'text-[var(--color-text-soft)] hover:bg-[var(--color-cream-soft)]'
              }`}
            >
              <Gift className="h-3.5 w-3.5" />
              Gifts
            </button>
          </div>

          {/* TAB 1: QUESTS, DAILY HABITS & 7-DAY STREAK */}
          {activeTab === 'quests' && (
            <div key="tab-quests" className="motion-step-forward space-y-4">
              {/* 7-Day Streak Card */}
              <section className="petdesk-card p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-600 dark:bg-amber-500/20 dark:text-amber-400">
                      <Flame className="h-4.5 w-4.5" />
                    </span>
                    <div>
                      <h2 className="font-heading text-base font-extrabold text-[var(--color-text)]">
                        7-Day Habit Streak
                      </h2>
                      <p className="text-xs text-[var(--color-text-muted)]">
                        Complete any 1 daily habit below to continue the flame!
                      </p>
                    </div>
                  </div>
                  {data.streak.activeToday ? (
                    <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-extrabold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                      Day {data.streak.cycleDay} Lit ✓
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={handleScrollToDailyHabits}
                      className="motion-press inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-extrabold text-amber-800 hover:border-amber-300 hover:bg-amber-100 dark:border-amber-500/35 dark:bg-amber-500/20 dark:text-amber-300 dark:hover:bg-amber-500/30 cursor-pointer"
                    >
                      Complete 1 habit today
                      <ArrowDown className="h-3 w-3 shrink-0" />
                    </button>
                  )}
                </div>

                {/* 7-day cycle pills */}
                <div className="mt-4 grid grid-cols-7 gap-1.5 text-center">
                  {data.streak.cycleRewards.map((bonus, idx) => {
                    const dayNumber = idx + 1
                    const isCompleted =
                      data.streak.cycleDay >= dayNumber && data.streak.currentStreak > 0
                    const isNextTarget =
                      !data.streak.activeToday &&
                      ((data.streak.currentStreak === 0 && dayNumber === 1) ||
                        (data.streak.currentStreak > 0 &&
                          ((data.streak.cycleDay % 7) + 1 === dayNumber)))
                    const isJackpot = dayNumber === 7

                    return (
                      <div
                        key={dayNumber}
                        className={`rounded-2xl border px-1 py-2.5 transition ${
                          isCompleted
                            ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200'
                            : isNextTarget
                              ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)] text-[var(--color-primary)]'
                              : isJackpot
                                ? 'border-orange-200 bg-orange-50/40 text-[var(--color-text)] dark:border-orange-500/35 dark:bg-orange-500/10'
                                : 'border-[var(--color-divider)] bg-[var(--color-cream-soft)]/50 text-[var(--color-text-muted)]'
                        }`}
                      >
                        <p className="text-[10px] font-bold">D{dayNumber}</p>
                        <div className="my-1 flex justify-center">
                          {isCompleted ? (
                            <CheckCircle2 className="motion-pop h-4 w-4 text-amber-600 dark:text-amber-400" />
                          ) : isJackpot ? (
                            <Trophy className="h-4 w-4 text-[var(--color-primary)]" />
                          ) : (
                            <Flame className="h-3.5 w-3.5 opacity-45" />
                          )}
                        </div>
                        <p className="font-heading text-[11px] font-extrabold">+{bonus}</p>
                      </div>
                    )
                  })}
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--color-cream-soft)] px-3 py-2 text-[11px] text-[var(--color-text-soft)]">
                  <span>
                    🏆 Best streak: <strong>{data.streak.longestStreak} days</strong>
                  </span>
                  <span className="font-bold text-[var(--color-primary)]">Auto-credited</span>
                </div>
              </section>

              {/* Daily Habits Card */}
              <section
                ref={dailyHabitsRef}
                className={`petdesk-card scroll-mt-20 p-5 transition-shadow duration-300 ${
                  highlightHabits ? 'ring-2 ring-[var(--color-primary)]/50' : ''
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-heading text-base font-extrabold text-[var(--color-text)]">
                      Today&apos;s Daily Pet Habits
                    </h2>
                    <p className="text-xs text-[var(--color-text-muted)]">
                      Earn up to <strong>+{data.dailyHabits.maxDailyPoints} pts/day</strong>{' '}
                      automatically when you log pet care or manage reminders.
                    </p>
                  </div>
                  <span className="rounded-full bg-[var(--color-primary-soft)] px-2.5 py-1 text-xs font-extrabold text-[var(--color-primary)]">
                    {data.dailyHabits.completedCount}/{data.dailyHabits.totalCount} Today
                  </span>
                </div>

                <div className="mt-4 space-y-2.5">
                  {data.dailyHabits.items.map((habit) => {
                    const action = getHabitActionLink(habit.key)
                    return (
                      <div
                        key={habit.key}
                        className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 transition ${
                          habit.completedToday
                            ? 'border-emerald-200 bg-emerald-50/50 dark:border-emerald-500/30 dark:bg-emerald-500/12'
                            : 'border-[var(--color-divider)] bg-[var(--color-surface)]'
                        }`}
                      >
                        <div className="flex min-w-0 items-start gap-2.5">
                          {habit.completedToday ? (
                            <CheckCircle2 className="motion-pop mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 border-[var(--color-border)] text-[10px] font-bold text-[var(--color-text-muted)]">
                              •
                            </span>
                          )}
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="text-xs font-extrabold text-[var(--color-text)]">
                                {habit.title}
                              </p>
                              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                                +{habit.points} pts
                              </span>
                            </div>
                            <p className="mt-0.5 text-[11px] text-[var(--color-text-muted)]">
                              {habit.description}
                            </p>
                          </div>
                        </div>

                        {habit.completedToday ? (
                          <span className="shrink-0 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-extrabold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                            Done ✓
                          </span>
                        ) : (
                          <Link
                            to={action.to}
                            className="petdesk-pill motion-press inline-flex shrink-0 items-center gap-1 border border-[var(--color-border)] bg-[var(--color-cream-soft)] px-3 py-1.5 text-[11px] font-extrabold text-[var(--color-text)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]"
                          >
                            {action.label}
                            <ChevronRight className="h-3 w-3" />
                          </Link>
                        )}
                      </div>
                    )
                  })}
                </div>
              </section>

              {/* 5-Step Starter Kit Card */}
              <section className="petdesk-card p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
                      <Sparkles className="h-4.5 w-4.5" />
                    </span>
                    <div>
                      <h2 className="font-heading text-base font-extrabold text-[var(--color-text)]">
                        5-Step Starter Kit
                      </h2>
                      <p className="text-xs text-[var(--color-text-muted)]">
                        One-time welcome rewards: earn{' '}
                        <strong>{data.starterKit.totalPossiblePoints} pts</strong> (includes +
                        {data.starterKit.bonusPoints} pts 5/5 bonus!).
                      </p>
                    </div>
                  </div>
                  <span className="rounded-full bg-[var(--color-secondary-soft)] px-2.5 py-1 text-xs font-extrabold text-[var(--color-secondary-hover)]">
                    {data.starterKit.completedCount}/{data.starterKit.totalCount}
                  </span>
                </div>

                {/* Progress bar */}
                <div className="mt-3">
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--color-cream-soft)]">
                    <div
                      className="h-full rounded-full bg-[var(--color-secondary)] transition-all duration-300"
                      style={{
                        width: `${Math.round(
                          (data.starterKit.completedCount /
                            Math.max(data.starterKit.totalCount, 1)) *
                            100,
                        )}%`,
                      }}
                    />
                  </div>
                </div>

                <div className="mt-4 space-y-2.5">
                  {data.starterKit.tasks.map((task) => {
                    const action = getStarterActionLink(task.key)
                    return (
                      <div
                        key={task.key}
                        className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 ${
                          task.completed
                            ? 'border-emerald-200 bg-emerald-50/50 dark:border-emerald-500/30 dark:bg-emerald-500/12'
                            : 'border-[var(--color-divider)] bg-[var(--color-surface)]'
                        }`}
                      >
                        <div className="flex min-w-0 items-start gap-2.5">
                          {task.completed ? (
                            <CheckCircle2 className="motion-pop mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 border-[var(--color-border)] text-[10px] font-bold text-[var(--color-text-muted)]">
                              •
                            </span>
                          )}
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="text-xs font-extrabold text-[var(--color-text)]">
                                {task.title}
                              </p>
                              <span className="rounded-full bg-[var(--color-primary-soft)] px-2 py-0.5 text-[10px] font-extrabold text-[var(--color-primary)]">
                                +{task.points} pts
                              </span>
                            </div>
                            <p className="mt-0.5 text-[11px] text-[var(--color-text-muted)]">
                              {task.description}
                            </p>
                          </div>
                        </div>

                        {task.completed ? (
                          <span className="shrink-0 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-extrabold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                            Earned ✓
                          </span>
                        ) : (
                          <Link
                            to={action.to}
                            className="petdesk-pill motion-press inline-flex shrink-0 items-center gap-1 bg-[var(--color-primary)] px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-[var(--color-primary-hover)]"
                          >
                            {action.label}
                            <ChevronRight className="h-3 w-3" />
                          </Link>
                        )}
                      </div>
                    )
                  })}

                  {/* 5/5 Completion Bonus row */}
                  <div
                    className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 ${
                      data.starterKit.bonusAwarded
                        ? 'border-emerald-300 bg-emerald-50 dark:border-emerald-500/35 dark:bg-emerald-500/15'
                        : 'border-dashed border-orange-300 bg-orange-50/40 dark:border-orange-500/40 dark:bg-orange-500/10'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Award
                        className={`h-5 w-5 shrink-0 ${
                          data.starterKit.bonusAwarded
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-[var(--color-primary)]'
                        }`}
                      />
                      <div>
                        <p className="text-xs font-extrabold text-[var(--color-text)]">
                          Starter Kit Completion Bonus (All 5/5)
                        </p>
                        <p className="text-[11px] text-[var(--color-text-muted)]">
                          Automatically credited the moment your 5th starter task is completed.
                        </p>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-extrabold ${
                        data.starterKit.bonusAwarded
                          ? 'bg-emerald-600 text-white'
                          : 'bg-[var(--color-primary)] text-white'
                      }`}
                    >
                      {data.starterKit.bonusAwarded
                        ? 'Claimed ✓'
                        : `+${data.starterKit.bonusPoints} pts`}
                    </span>
                  </div>
                </div>
              </section>
            </div>
          )}

          {/* TAB 2: REFERRALS & 3 / 5 / 10 MILESTONES */}
          {activeTab === 'referrals' && (
            <div key="tab-referrals" className="motion-step-forward space-y-4">
              {/* Referral Jackpot Guide & Milestones */}
              <section className="petdesk-card p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-teal-700 dark:bg-teal-500/20 dark:text-teal-300">
                      <Users className="h-3 w-3" />
                      Fastest Way to Free Gifts
                    </span>
                    <h2 className="mt-1.5 font-heading text-base font-extrabold text-[var(--color-text)]">
                      Invite 10 Friends → Earn 1,450 pts!
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--color-text-soft)]">
                      Every friend who signs up with your link &amp; finishes all 5 Starter Kit
                      steps gets <strong>+{data.starterKit.totalPossiblePoints} pts</strong>, and you get{' '}
                      <strong>+{data.referralProgress.pointsPerQualified} pts</strong> plus huge
                      milestone bonuses below!
                    </p>
                  </div>
                </div>

                {/* 3 / 5 / 10 Milestone Track */}
                <div className="mt-4">
                  <div className="mb-1.5 flex items-center justify-between text-xs font-bold">
                    <span className="text-[var(--color-text)]">
                      Qualified Friends Progress:{' '}
                      <strong className="text-[var(--color-primary)]">
                        {data.referralProgress.qualifiedCount} / 10
                      </strong>
                    </span>
                    <span className="text-[var(--color-text-muted)]">
                      10 qualified = Instant Shopee gift or TnG e-Voucher!
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--color-cream-soft)]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#66C5BD] to-[#F26B21] transition-all duration-300"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.round((data.referralProgress.qualifiedCount / 10) * 100),
                        )}%`,
                      }}
                    />
                  </div>

                  <div className="mt-3 grid grid-cols-3 gap-2">
                    {data.referralProgress.milestones.map((m) => (
                      <div
                        key={m.target}
                        className={`rounded-2xl border p-3 text-center ${
                          m.achieved
                            ? 'border-emerald-300 bg-emerald-50 dark:border-emerald-500/35 dark:bg-emerald-500/15'
                            : 'border-[var(--color-divider)] bg-[var(--color-cream-soft)]/50'
                        }`}
                      >
                        <p className="text-[11px] font-extrabold text-[var(--color-text)]">
                          {m.target} Friends
                        </p>
                        <p
                          className={`mt-0.5 font-heading text-sm font-extrabold ${
                            m.achieved
                              ? 'text-emerald-700 dark:text-emerald-300'
                              : 'text-[var(--color-primary)]'
                          }`}
                        >
                          +{m.bonusPoints} pts
                        </p>
                        <p className="mt-0.5 text-[10px] font-bold text-[var(--color-text-muted)]">
                          {m.achieved ? 'Unlocked ✓' : 'Bonus'}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-3.5 rounded-2xl bg-[var(--color-cream-soft)] p-3 text-[11px] leading-relaxed text-[var(--color-text-soft)]">
                  <strong className="text-[var(--color-text)]">
                    What makes a friend &quot;Qualified&quot;?
                  </strong>{' '}
                  All 5 steps: <strong>Home Screen</strong> + <strong>Push Notifications</strong> +{' '}
                  <strong>Create Pet</strong> + <strong>Photo Post + Caption</strong> +{' '}
                  <strong>Like 1 Post</strong>.
                </div>
              </section>

              {/* Reuse full Referral Code / Link / Tracker Card */}
              <ReferralSettingsCard hideRewardsLink />
            </div>
          )}

          {/* TAB 3: SHOPEE GIFTS, TNG E-VOUCHER, REDEMPTIONS & HISTORY */}
          {activeTab === 'gifts' && (
            <div key="tab-gifts" className="motion-step-forward space-y-4">
              {/* Clear 3-Step Shopee & TnG Redemption Guidance Banner */}
              <section className="rounded-3xl border border-emerald-200 bg-gradient-to-br from-emerald-50/90 to-[#FFFFFF] p-4 dark:border-emerald-500/30 dark:from-[#162722] dark:to-[#201B18]">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="flex items-center gap-1.5 font-heading text-sm font-extrabold text-emerald-950 dark:text-emerald-200">
                    <MessageCircle className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    How Shopee Gift &amp; Touch &apos;n Go Redemption Works
                  </h2>
                </div>
                <div className="mt-2.5 grid gap-2 sm:grid-cols-3">
                  <div className="rounded-2xl bg-[var(--color-surface)] p-2.5 text-[11px] text-[var(--color-text)] shadow-2xs">
                    <p className="font-extrabold text-emerald-700 dark:text-emerald-400">
                      1. Pick &amp; Confirm
                    </p>
                    <p className="mt-0.5 text-[var(--color-text-soft)]">
                      Tap Redeem on any gift in stock. Points deduct automatically upon confirmation.
                    </p>
                  </div>
                  <div className="rounded-2xl bg-[var(--color-surface)] p-2.5 text-[11px] text-[var(--color-text)] shadow-2xs">
                    <p className="font-extrabold text-emerald-700 dark:text-emerald-400">
                      2. Send WhatsApp Code
                    </p>
                    <p className="mt-0.5 text-[var(--color-text-soft)]">
                      WhatsApp opens pre-filled with your gift &amp; code (e.g. PD-4K9A2) to our
                      team.
                    </p>
                  </div>
                  <div className="rounded-2xl bg-[var(--color-surface)] p-2.5 text-[11px] text-[var(--color-text)] shadow-2xs">
                    <p className="font-extrabold text-emerald-700 dark:text-emerald-400">
                      3. Shopee Delivery / TnG
                    </p>
                    <p className="mt-0.5 text-[var(--color-text-soft)]">
                      We verify &amp; order straight from Shopee Malaysia to your address (or send
                      your TnG e-Voucher)!
                    </p>
                  </div>
                </div>
              </section>

              {/* Category Filter */}
              <div className="flex flex-wrap items-center gap-2">
                {(['ALL', 'CAT', 'DOG', 'UNIVERSAL'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`petdesk-pill motion-press px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                      categoryFilter === cat
                        ? 'bg-[var(--color-secondary)] text-white shadow-xs'
                        : 'border border-[var(--color-border)] bg-white text-[var(--color-text-soft)] hover:border-[var(--color-primary)]'
                    }`}
                  >
                    {cat === 'ALL'
                      ? 'All Gifts'
                      : cat === 'CAT'
                        ? 'Cat'
                        : cat === 'DOG'
                          ? 'Dog'
                          : 'Universal / TnG'}
                  </button>
                ))}
              </div>

              {/* Catalog Grid */}
              <div className="grid gap-3 sm:grid-cols-2">
                {filteredCatalog.map((item) => {
                  const badge = categoryBadgeStyle(item.category)
                  const outOfStock = item.stockRemaining <= 0
                  const canAfford = data.pointsBalance >= item.pointsCost
                  const shortfall = Math.max(0, item.pointsCost - data.pointsBalance)

                  return (
                    <article
                      key={item.id}
                      className="petdesk-card flex flex-col justify-between p-4"
                    >
                      <div>
                        <RewardItemVisual
                          slug={item.slug}
                          title={item.title}
                          imageUrl={item.imageUrl}
                          size="card"
                        />

                        <div className="mt-3 flex items-center justify-between gap-2">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${badge.bg}`}
                          >
                            {badge.label}
                          </span>
                          <span
                            className={`text-[11px] font-bold ${
                              outOfStock ? 'text-red-600' : 'text-[var(--color-text-muted)]'
                            }`}
                          >
                            {outOfStock
                              ? 'Out of stock this month'
                              : `${item.stockRemaining} of ${item.monthlyCap} left`}
                          </span>
                        </div>

                        <h3 className="mt-2 font-heading text-sm font-extrabold text-[var(--color-text)]">
                          {item.title}
                        </h3>
                        <p className="mt-1 text-xs leading-relaxed text-[var(--color-text-soft)]">
                          {item.description}
                        </p>
                      </div>

                      <div className="mt-4 flex items-center justify-between gap-2 border-t border-[var(--color-divider)] pt-3">
                        <p className="font-heading text-base font-extrabold text-[var(--color-primary)]">
                          {item.pointsCost.toLocaleString()} pts
                        </p>

                        <button
                          type="button"
                          disabled={outOfStock || !canAfford}
                          onClick={() => setSelectedItem(item)}
                          className={`petdesk-pill motion-press inline-flex items-center gap-1.5 px-4 py-2 text-xs font-extrabold transition ${
                            !outOfStock && canAfford
                              ? 'bg-[var(--color-primary)] text-white shadow-xs hover:bg-[var(--color-primary-hover)] cursor-pointer'
                              : 'bg-[var(--color-cream-soft)] text-[var(--color-text-muted)] cursor-not-allowed'
                          }`}
                        >
                          <Gift className="h-3.5 w-3.5" />
                          {outOfStock
                            ? 'Sold Out'
                            : canAfford
                              ? 'Redeem'
                              : `Need ${shortfall} pts`}
                        </button>
                      </div>
                    </article>
                  )
                })}
              </div>

              {/* My Redemptions */}
              <section className="petdesk-card p-5">
                <div className="flex items-center gap-2">
                  <PackageCheck className="h-4.5 w-4.5 text-[var(--color-secondary-hover)]" />
                  <h2 className="font-heading text-base font-extrabold text-[var(--color-text)]">
                    My Redemptions
                  </h2>
                </div>

                {data.redemptions.length === 0 ? (
                  <p className="mt-2 text-xs text-[var(--color-text-muted)]">
                    No redemptions yet. Once you exchange points for a gift, your code, tracking
                    number, and WhatsApp link will appear here.
                  </p>
                ) : (
                  <div className="mt-3 space-y-2.5">
                    {data.redemptions.map((r) => (
                      <div
                        key={r.id}
                        className="rounded-2xl border border-[var(--color-divider)] bg-[var(--color-cream-soft)]/40 p-3.5"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold text-[var(--color-text)]">
                              {r.item.title}
                            </p>
                            <p className="mt-0.5 text-[11px] text-[var(--color-text-muted)]">
                              Code: <strong className="text-[var(--color-text)]">{r.code}</strong>{' '}
                              · -{r.pointsSpent} pts ·{' '}
                              {new Date(r.createdAt).toLocaleDateString()}
                            </p>
                          </div>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${redemptionStatusBadge(
                              r.status,
                            )}`}
                          >
                            {r.status}
                          </span>
                        </div>

                        {r.trackingNumber && (
                          <p className="mt-2 rounded-xl bg-emerald-50 px-3 py-1.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">
                            Tracking / Reference: {r.trackingNumber}
                          </p>
                        )}
                        {r.adminNote && (
                          <p className="mt-1.5 text-[11px] text-[var(--color-text-soft)]">
                            Note: {r.adminNote}
                          </p>
                        )}

                        {r.status === 'PENDING' && (
                          <div className="mt-2.5">
                            <a
                              href={r.whatsappUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="petdesk-pill motion-press inline-flex items-center gap-1.5 bg-[#25D366] px-3.5 py-1.5 text-[11px] font-extrabold text-white shadow-2xs hover:brightness-95"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                              Re-open WhatsApp Message
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Points History */}
              <section className="petdesk-card p-5">
                <div className="flex items-center gap-2">
                  <History className="h-4.5 w-4.5 text-[var(--color-primary)]" />
                  <h2 className="font-heading text-base font-extrabold text-[var(--color-text)]">
                    Recent Points Activity
                  </h2>
                </div>

                {data.recentLedger.length === 0 ? (
                  <p className="mt-2 text-xs text-[var(--color-text-muted)]">
                    Complete your first Starter Quest or Daily Habit to start earning points!
                  </p>
                ) : (
                  <div className="mt-3 divide-y divide-[var(--color-divider)]">
                    {data.recentLedger.map((entry) => (
                      <div
                        key={entry.id}
                        className="flex items-center justify-between gap-3 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-[var(--color-text)]">
                            {formatLedgerLabel(entry)}
                          </p>
                          <p className="mt-0.5 flex items-center gap-1 text-[10px] text-[var(--color-text-muted)]">
                            <Clock className="h-3 w-3" />
                            {new Date(entry.createdAt).toLocaleString()}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 font-heading text-xs font-extrabold ${
                            entry.delta >= 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {entry.delta >= 0 ? `+${entry.delta}` : entry.delta} pts
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}
        </div>
      )}

      <RewardsGuideSheet open={guideOpen} onClose={() => setGuideOpen(false)} />
      <RedeemConfirmSheet
        key={selectedItem?.id ?? 'none'}
        item={selectedItem}
        currentPoints={data?.pointsBalance ?? 0}
        onClose={() => setSelectedItem(null)}
      />
    </AppShell>
  )
}
