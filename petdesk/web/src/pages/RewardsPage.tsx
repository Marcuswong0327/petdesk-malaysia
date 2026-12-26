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
import { useLanguage } from '../contexts/LanguageContext'
import {
  getLocalizedDailyHabit,
  getLocalizedLedgerTypeLabel,
  getLocalizedRedemptionStatusLabel,
  getLocalizedStarterTask,
  type TranslationKey,
} from '../i18n'
import type { LanguageCode } from '../lib/i18n'

type RewardsTab = 'quests' | 'referrals' | 'gifts'

function getStarterActionLink(
  key: StarterTaskItem['key'],
): { to: string; labelKey: TranslationKey } {
  switch (key) {
    case 'ADD_HOMESCREEN':
      return { to: '/profile', labelKey: 'rewards.actionSetupGuide' }
    case 'ENABLE_NOTIFICATIONS':
      return { to: '/profile', labelKey: 'rewards.actionTurnOn' }
    case 'CREATE_PET':
      return { to: '/calendar', labelKey: 'rewards.actionAddPet' }
    case 'FIRST_PHOTO_POST':
      return { to: '/feed?compose=1', labelKey: 'rewards.actionSharePhoto' }
    case 'FIRST_LIKE':
      return { to: '/feed', labelKey: 'rewards.actionBrowseFeed' }
  }
}

function getHabitActionLink(
  key: DailyHabitItem['key'],
): { to: string; labelKey: TranslationKey } {
  switch (key) {
    case 'CARE_LOG':
      return { to: '/calendar', labelKey: 'rewards.actionLogCare' }
    case 'REMINDER':
      return { to: '/calendar', labelKey: 'rewards.actionReminders' }
  }
}

function formatLedgerLabel(entry: PointLedgerItem, language: LanguageCode): string {
  const meta = entry.metadata ?? {}
  const baseLabel = getLocalizedLedgerTypeLabel(language, entry.type)
  if (entry.type === 'REDEMPTION' && typeof meta.itemTitle === 'string') {
    const codePart = typeof meta.code === 'string' ? ` (${meta.code})` : ''
    return `${baseLabel}: ${meta.itemTitle}${codePart}`
  }
  if (entry.type === 'REDEMPTION_REFUND' && typeof meta.code === 'string') {
    return `${baseLabel} (${meta.code})`
  }
  if (entry.type === 'DAILY_STREAK' && typeof meta.streakCount === 'number') {
    return language === 'zh'
      ? `${baseLabel}（第 ${meta.streakCount} 天）`
      : language === 'ms'
        ? `${baseLabel} (Hari ${meta.streakCount})`
        : `${baseLabel} (Day ${meta.streakCount})`
  }
  return baseLabel
}

function categoryBadgeStyle(category: RewardCategory): { bg: string; labelKey: TranslationKey } {
  switch (category) {
    case 'CAT':
      return {
        bg: 'bg-purple-50 text-purple-700 dark:bg-purple-500/20 dark:text-purple-300',
        labelKey: 'rewards.filterCat',
      }
    case 'DOG':
      return {
        bg: 'bg-sky-50 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300',
        labelKey: 'rewards.filterDog',
      }
    default:
      return {
        bg: 'bg-teal-50 text-teal-700 dark:bg-teal-500/20 dark:text-teal-300',
        labelKey: 'rewards.categoryDogsCats',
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
  const { language, intlLocale, t } = useLanguage()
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
          aria-label={t('common.back')}
          className="motion-press flex h-10 w-10 items-center justify-center rounded-full bg-[var(--color-surface)] text-[var(--color-text)] shadow-xs hover:text-[var(--color-primary)] cursor-pointer"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>

        <h1 className="font-heading text-lg font-extrabold text-[var(--color-text)]">
          {t('rewards.pageTitle')}
        </h1>

        <button
          type="button"
          onClick={() => setGuideOpen(true)}
          className="petdesk-pill motion-press inline-flex items-center gap-1.5 bg-white px-3 py-2 text-xs font-bold text-[var(--color-primary)] shadow-xs hover:bg-[var(--color-primary-soft)] cursor-pointer"
        >
          <HelpCircle className="h-4 w-4" />
          {t('rewards.guide')}
        </button>
      </header>

      {overviewQuery.isLoading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-7 w-7 animate-spin text-[var(--color-primary)]" />
        </div>
      ) : overviewQuery.isError || !data ? (
        <div className="petdesk-card p-6 text-center">
          <p className="font-heading text-sm font-bold text-red-600">
            {t('rewards.loadFailed')}
          </p>
          <button
            type="button"
            onClick={() => void overviewQuery.refetch()}
            className="petdesk-pill motion-press mt-3 bg-[var(--color-primary)] px-4 py-2 text-xs font-bold text-white cursor-pointer"
          >
            {t('rewards.tryAgain')}
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Hero Balance Card */}
          <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-[#FFA84C] via-[#F5842B] to-[#E65C1A] p-5 text-white shadow-md">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-white/85">
                  {t('rewards.yourPoints')}
                </p>
                <div className="mt-1 flex items-baseline gap-2.5">
                  <p className="font-heading text-3xl font-extrabold tracking-tight">
                    {t('common.ptsValue', { count: data.pointsBalance.toLocaleString(intlLocale) })}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 rounded-2xl bg-white/20 px-3 py-2 backdrop-blur-xs">
                <Flame className="h-4.5 w-4.5 text-yellow-200" />
                <div>
                  <p className="font-heading text-sm font-extrabold leading-none">
                    {t('rewards.streakLabel', { count: data.streak.currentStreak })}
                  </p>
                  <p className="mt-0.5 text-[10px] font-semibold text-white/85">
                    {data.streak.activeToday
                      ? t('rewards.litToday')
                      : t('rewards.doOneHabitToday')}
                  </p>
                </div>
              </div>
            </div>

            {/* Progress bar to next redeemable gift */}
            <div className="mt-4 rounded-2xl bg-black/15 p-3">
              <div className="mb-1.5 flex items-center justify-between text-xs font-bold">
                <span>
                  {data.pointsBalance >= cheapestCost
                    ? t('rewards.enoughPoints')
                    : t('rewards.awayFromGift', {
                        count: (cheapestCost - data.pointsBalance).toLocaleString(intlLocale),
                      })}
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
                <span>{t('rewards.redeemSubtext')}</span>
                <button
                  type="button"
                  onClick={() => setTab('gifts')}
                  className="motion-press inline-flex items-center gap-1 rounded-full bg-[#ffffff] px-3 py-1 text-[11px] font-extrabold text-[#E65C1A] shadow-2xs cursor-pointer"
                >
                  {t('rewards.browseGifts')}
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
              {t('rewards.tabQuests')}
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
              {t('rewards.tabReferrals')}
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
              {t('rewards.tabGifts')}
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
                        {t('rewards.streakCardTitle')}
                      </h2>
                      <p className="text-xs text-[var(--color-text-muted)]">
                        {t('rewards.streakCardSubtitle')}
                      </p>
                    </div>
                  </div>
                  {data.streak.activeToday ? (
                    <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-extrabold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                      {t('rewards.dayLit', { day: data.streak.cycleDay })}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={handleScrollToDailyHabits}
                      className="motion-press inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-extrabold text-amber-800 hover:border-amber-300 hover:bg-amber-100 dark:border-amber-500/35 dark:bg-amber-500/20 dark:text-amber-300 dark:hover:bg-amber-500/30 cursor-pointer"
                    >
                      {t('rewards.completeOneHabitCta')}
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
                        <p className="text-[10px] font-bold">
                          {t('rewards.dayShort', { day: dayNumber })}
                        </p>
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
                  <span>{t('rewards.bestStreak', { days: data.streak.longestStreak })}</span>
                  <span className="font-bold text-[var(--color-primary)]">
                    {t('rewards.autoCredited')}
                  </span>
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
                      {t('rewards.dailyHabitsTitle')}
                    </h2>
                    <p className="text-xs text-[var(--color-text-muted)]">
                      {t('rewards.dailyHabitsSubtitle', {
                        points: data.dailyHabits.maxDailyPoints,
                      })}
                    </p>
                  </div>
                  <span className="rounded-full bg-[var(--color-primary-soft)] px-2.5 py-1 text-xs font-extrabold text-[var(--color-primary)]">
                    {t('rewards.todayProgress', {
                      done: data.dailyHabits.completedCount,
                      total: data.dailyHabits.totalCount,
                    })}
                  </span>
                </div>

                <div className="mt-4 space-y-2.5">
                  {data.dailyHabits.items.map((habit) => {
                    const action = getHabitActionLink(habit.key)
                    const localized = getLocalizedDailyHabit(
                      language,
                      habit.key,
                      habit.title,
                      habit.description,
                    )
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
                                {localized.title}
                              </p>
                              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                                +{t('common.ptsValue', { count: habit.points })}
                              </span>
                            </div>
                            <p className="mt-0.5 text-[11px] text-[var(--color-text-muted)]">
                              {localized.description}
                            </p>
                          </div>
                        </div>

                        {habit.completedToday ? (
                          <span className="shrink-0 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-extrabold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                            {t('rewards.doneBadge')}
                          </span>
                        ) : (
                          <Link
                            to={action.to}
                            className="petdesk-pill motion-press inline-flex shrink-0 items-center gap-1 border border-[var(--color-border)] bg-[var(--color-cream-soft)] px-3 py-1.5 text-[11px] font-extrabold text-[var(--color-text)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]"
                          >
                            {t(action.labelKey)}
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
                        {t('rewards.starterKitTitle')}
                      </h2>
                      <p className="text-xs text-[var(--color-text-muted)]">
                        {t('rewards.starterKitSubtitle', {
                          total: data.starterKit.totalPossiblePoints,
                          bonus: data.starterKit.bonusPoints,
                        })}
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
                    const localized = getLocalizedStarterTask(
                      language,
                      task.key,
                      task.title,
                      task.description,
                    )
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
                                {localized.title}
                              </p>
                              <span className="rounded-full bg-[var(--color-primary-soft)] px-2 py-0.5 text-[10px] font-extrabold text-[var(--color-primary)]">
                                +{t('common.ptsValue', { count: task.points })}
                              </span>
                            </div>
                            <p className="mt-0.5 text-[11px] text-[var(--color-text-muted)]">
                              {localized.description}
                            </p>
                          </div>
                        </div>

                        {task.completed ? (
                          <span className="shrink-0 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-extrabold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                            {t('rewards.earnedBadge')}
                          </span>
                        ) : (
                          <Link
                            to={action.to}
                            className="petdesk-pill motion-press inline-flex shrink-0 items-center gap-1 bg-[var(--color-primary)] px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-[var(--color-primary-hover)]"
                          >
                            {t(action.labelKey)}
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
                          {t('rewards.starterBonusTitle')}
                        </p>
                        <p className="text-[11px] text-[var(--color-text-muted)]">
                          {t('rewards.starterBonusDesc')}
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
                        ? t('rewards.claimedBadge')
                        : `+${t('common.ptsValue', { count: data.starterKit.bonusPoints })}`}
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
                      {t('rewards.fastestWayBadge')}
                    </span>
                    <h2 className="mt-1.5 font-heading text-base font-extrabold text-[var(--color-text)]">
                      {t('rewards.inviteTenTitle')}
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--color-text-soft)]">
                      {t('rewards.inviteTenBody', {
                        friendPoints: data.starterKit.totalPossiblePoints,
                        yourPoints: data.referralProgress.pointsPerQualified,
                      })}
                    </p>
                  </div>
                </div>

                {/* 3 / 5 / 10 Milestone Track */}
                <div className="mt-4">
                  <div className="mb-1.5 flex items-center justify-between text-xs font-bold">
                    <span className="text-[var(--color-text)]">
                      {t('rewards.qualifiedProgress', {
                        count: data.referralProgress.qualifiedCount,
                      })}
                    </span>
                    <span className="text-[var(--color-text-muted)]">
                      {t('rewards.tenQualifiedHint')}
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
                          {t('rewards.friendsCount', { count: m.target })}
                        </p>
                        <p
                          className={`mt-0.5 font-heading text-sm font-extrabold ${
                            m.achieved
                              ? 'text-emerald-700 dark:text-emerald-300'
                              : 'text-[var(--color-primary)]'
                          }`}
                        >
                          +{t('common.ptsValue', { count: m.bonusPoints })}
                        </p>
                        <p className="mt-0.5 text-[10px] font-bold text-[var(--color-text-muted)]">
                          {m.achieved ? t('rewards.unlockedBadge') : t('rewards.bonusLabel')}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-3.5 rounded-2xl bg-[var(--color-cream-soft)] p-3 text-[11px] leading-relaxed text-[var(--color-text-soft)]">
                  <strong className="text-[var(--color-text)]">
                    {t('rewards.qualifiedExplainerTitle')}
                  </strong>{' '}
                  {t('rewards.qualifiedExplainerBody')}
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
                    {t('rewards.howRedemptionWorks')}
                  </h2>
                </div>
                <div className="mt-2.5 grid gap-2 sm:grid-cols-3">
                  <div className="rounded-2xl bg-[var(--color-surface)] p-2.5 text-[11px] text-[var(--color-text)] shadow-2xs">
                    <p className="font-extrabold text-emerald-700 dark:text-emerald-400">
                      {t('rewards.redeemStep1Title')}
                    </p>
                    <p className="mt-0.5 text-[var(--color-text-soft)]">
                      {t('rewards.redeemStep1Body')}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-[var(--color-surface)] p-2.5 text-[11px] text-[var(--color-text)] shadow-2xs">
                    <p className="font-extrabold text-emerald-700 dark:text-emerald-400">
                      {t('rewards.redeemStep2Title')}
                    </p>
                    <p className="mt-0.5 text-[var(--color-text-soft)]">
                      {t('rewards.redeemStep2Body')}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-[var(--color-surface)] p-2.5 text-[11px] text-[var(--color-text)] shadow-2xs">
                    <p className="font-extrabold text-emerald-700 dark:text-emerald-400">
                      {t('rewards.redeemStep3Title')}
                    </p>
                    <p className="mt-0.5 text-[var(--color-text-soft)]">
                      {t('rewards.redeemStep3Body')}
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
                      ? t('rewards.filterAllGifts')
                      : cat === 'CAT'
                        ? t('rewards.filterCat')
                        : cat === 'DOG'
                          ? t('rewards.filterDog')
                          : t('rewards.filterUniversal')}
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
                            {t(badge.labelKey)}
                          </span>
                          <span
                            className={`text-[11px] font-bold ${
                              outOfStock ? 'text-red-600' : 'text-[var(--color-text-muted)]'
                            }`}
                          >
                            {outOfStock
                              ? t('rewards.outOfStockMonth')
                              : t('rewards.stockLeft', {
                                  remaining: item.stockRemaining,
                                  cap: item.monthlyCap,
                                })}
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
                          {t('common.ptsValue', {
                            count: item.pointsCost.toLocaleString(intlLocale),
                          })}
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
                            ? t('rewards.soldOut')
                            : canAfford
                              ? t('rewards.redeem')
                              : t('rewards.needPts', { count: shortfall })}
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
                    {t('rewards.myRedemptions')}
                  </h2>
                </div>

                {data.redemptions.length === 0 ? (
                  <p className="mt-2 text-xs text-[var(--color-text-muted)]">
                    {t('rewards.noRedemptions')}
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
                              {t('rewards.codeLabel')}{' '}
                              <strong className="text-[var(--color-text)]">{r.code}</strong> · -
                              {t('common.ptsValue', { count: r.pointsSpent })} ·{' '}
                              {new Date(r.createdAt).toLocaleDateString(intlLocale)}
                            </p>
                          </div>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${redemptionStatusBadge(
                              r.status,
                            )}`}
                          >
                            {getLocalizedRedemptionStatusLabel(language, r.status)}
                          </span>
                        </div>

                        {r.trackingNumber && (
                          <p className="mt-2 rounded-xl bg-emerald-50 px-3 py-1.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">
                            {t('rewards.trackingLabel', { tracking: r.trackingNumber })}
                          </p>
                        )}
                        {r.adminNote && (
                          <p className="mt-1.5 text-[11px] text-[var(--color-text-soft)]">
                            {t('rewards.noteLabel', { note: r.adminNote })}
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
                              {t('rewards.reopenWhatsapp')}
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
                    {t('rewards.recentActivity')}
                  </h2>
                </div>

                {data.recentLedger.length === 0 ? (
                  <p className="mt-2 text-xs text-[var(--color-text-muted)]">
                    {t('rewards.noActivity')}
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
                            {formatLedgerLabel(entry, language)}
                          </p>
                          <p className="mt-0.5 flex items-center gap-1 text-[10px] text-[var(--color-text-muted)]">
                            <Clock className="h-3 w-3" />
                            {new Date(entry.createdAt).toLocaleString(intlLocale)}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 font-heading text-xs font-extrabold ${
                            entry.delta >= 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {entry.delta >= 0 ? `+${entry.delta}` : entry.delta} {t('common.pts')}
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
