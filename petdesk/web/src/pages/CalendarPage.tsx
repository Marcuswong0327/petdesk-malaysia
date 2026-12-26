import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  Bell,
  BellRing,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Circle,
  FolderHeart,
  Loader2,
  PawPrint,
  Plus,
  Repeat,
  RotateCw,
  Stethoscope,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, type CareLogItem, type PetItem, type ReminderItem } from '../lib/api'
import { notifyRewardEarned } from '../lib/rewardToast'
import { sharedToggleQueue } from '../lib/latestIntentQueue'
import {
  removeCareLogFromCalendarCaches,
  removeReminderFromCalendarCaches,
  restoreQueryCaches,
  snapshotQueryCaches,
  upsertReminderInCalendarCaches,
  type QuerySnapshot,
} from '../lib/optimisticCache'
import {
  formatDayHeading,
  formatMonthHeading,
  formatShortTime,
  getMonthGridDays,
  getRangeBounds,
  getWeekDays,
  getWeekdayShortLabels,
  toLocalDateKey,
} from '../lib/calendarDates'
import { getCareIconForLog, getReminderCategoryMeta } from '../lib/careIcons'
import { hasCustomPetAvatar } from '../lib/mochiAvatar'
import {
  getLocalizedCareCategoryLabel,
  getLocalizedReminderCategoryLabel,
  getLocalizedRepeatIntervalLabel,
  getLocalizedSpeciesLabel,
} from '../i18n'
import { PetEmptyStateEmoji } from '../components/Icons/PetEmoji'
import { PetAvatar } from '../components/Pets/PetAvatar'
import { PetFamilySheet } from '../components/Pets/PetFamilySheet'
import { VetSummarySheet } from '../components/Pets/VetSummarySheet'
import { useAuth } from '../contexts/AuthContext'
import { useLanguage } from '../contexts/LanguageContext'
import { useQuickAction } from '../contexts/QuickActionContext'
import { useNotifications } from '../contexts/NotificationContext'
import { useUploadQueue } from '../contexts/UploadQueueContext'
import { useToast } from '../contexts/ToastContext'
import { useBodyScrollLock } from '../hooks/useBodyScrollLock'
import { AppShell } from '../components/Layout/AppShell'

export function CalendarPage() {
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const { language, t } = useLanguage()
  const { pets, selectedPetId, setSelectedPetId, openSheet } = useQuickAction()
  const weekdayLabels = getWeekdayShortLabels(language)
  const { permissionState, openSetupSheet } = useNotifications()
  const { retryUpload, dismissUpload } = useUploadQueue()
  const { showToast } = useToast()

  const [viewMode, setViewMode] = useState<'week' | 'month'>('week')
  const [viewMenuOpen, setViewMenuOpen] = useState(false)
  const [petFilterMode, setPetFilterMode] = useState<'all' | 'selected'>('all')
  const [petMenuOpen, setPetMenuOpen] = useState(false)
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date())
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null)
  const [familySheetPet, setFamilySheetPet] = useState<PetItem | null>(null)
  const [vetSummaryPet, setVetSummaryPet] = useState<PetItem | null>(null)
  useBodyScrollLock(Boolean(lightboxUrl))

  const visibleDays =
    viewMode === 'week' ? getWeekDays(selectedDate) : getMonthGridDays(selectedDate)
  const range = getRangeBounds(visibleDays)
  const activePetFilter = petFilterMode === 'selected' ? selectedPetId : null

  const calendarQuery = useQuery({
    queryKey: ['calendar', range.from, range.to, activePetFilter],
    queryFn: () =>
      api.getCalendar({
        from: range.from,
        to: range.to,
        petId: activePetFilter,
      }),
    staleTime: 15_000,
  })

  const handleToggleReminder = (rem: ReminderItem) => {
    if (rem.id.startsWith('optimistic-')) return
    const nextDone = !rem.completedAt
    const key = `reminder:${rem.id}:toggle`
    const baseline = snapshotQueryCaches(queryClient, [['calendar']])

    const optimisticReminder: ReminderItem = {
      ...rem,
      completedAt: nextDone ? new Date().toISOString() : null,
    }
    upsertReminderInCalendarCaches(queryClient, optimisticReminder, rem.id)

    sharedToggleQueue.enqueue(
      key,
      nextDone,
      () => api.toggleReminder(rem.id),
      {
        captureBaseline: () => baseline,
        onReconcile: (res) => {
          upsertReminderInCalendarCaches(queryClient, res.reminder, rem.id)
          if (res.nextReminder) {
            upsertReminderInCalendarCaches(queryClient, res.nextReminder)
          }
          notifyRewardEarned({
            reward: res.rewardEarned,
            showToast,
            queryClient,
          })
        },
        onError: (_err, _state, snap) => {
          restoreQueryCaches(queryClient, snap)
          showToast(t('calendar.reminderUpdateFailed'))
        },
      },
    )
  }

  const deleteReminderMutation = useMutation<
    { ok: boolean },
    Error,
    string,
    { snapshot: QuerySnapshot }
  >({
    mutationFn: (id: string) => api.deleteReminder(id),
    onMutate: async (id) => {
      const snapshot = snapshotQueryCaches(queryClient, [['calendar']])
      removeReminderFromCalendarCaches(queryClient, id)
      return { snapshot }
    },
    onError: (_err, _id, ctx) => {
      if (ctx?.snapshot) restoreQueryCaches(queryClient, ctx.snapshot)
      showToast(t('calendar.reminderDeleteFailed'))
    },
  })

  const deleteLogMutation = useMutation<
    { ok: boolean },
    Error,
    string,
    { snapshot: QuerySnapshot }
  >({
    mutationFn: (id: string) => api.deleteCareLog(id),
    onMutate: async (id) => {
      const snapshot = snapshotQueryCaches(queryClient, [['calendar']])
      removeCareLogFromCalendarCaches(queryClient, id)
      return { snapshot }
    },
    onError: (_err, _id, ctx) => {
      if (ctx?.snapshot) restoreQueryCaches(queryClient, ctx.snapshot)
      showToast(t('calendar.careLogDeleteFailed'))
    },
  })

  const allReminders = calendarQuery.data?.reminders ?? []
  const allLogs = calendarQuery.data?.logs ?? []

  // Group items by local YYYY-MM-DD key during render
  const remindersByDay = new Map<string, ReminderItem[]>()
  for (const r of allReminders) {
    const key = toLocalDateKey(new Date(r.dueAt))
    const list = remindersByDay.get(key) ?? []
    list.push(r)
    remindersByDay.set(key, list)
  }

  const logsByDay = new Map<string, CareLogItem[]>()
  for (const l of allLogs) {
    const key = toLocalDateKey(new Date(l.loggedAt))
    const list = logsByDay.get(key) ?? []
    list.push(l)
    logsByDay.set(key, list)
  }

  const todayKey = toLocalDateKey(new Date())
  const selectedKey = toLocalDateKey(selectedDate)
  const selectedReminders = remindersByDay.get(selectedKey) ?? []
  const selectedLogs = logsByDay.get(selectedKey) ?? []
  const hasAnythingForDay = selectedReminders.length > 0 || selectedLogs.length > 0

  // Due today (pending) reminders for in-page notification banner
  const dueTodayPending = (remindersByDay.get(todayKey) ?? []).filter((r) => !r.completedAt)

  const shiftPeriod = (direction: -1 | 1) => {
    const next = new Date(selectedDate)
    if (viewMode === 'week') {
      next.setDate(next.getDate() + direction * 7)
    } else {
      next.setMonth(next.getMonth() + direction)
    }
    setSelectedDate(next)
  }

  const activePetObj = pets.find((p) => p.id === activePetFilter) ?? null
  const petsById = new Map(pets.map((p) => [p.id, p]))
  const canDeleteEntry = (
    petId: string | null,
    createdById?: string | null,
  ) => {
    if (!user) return false
    if (!createdById || createdById === user.id) return true
    if (petId && (petsById.get(petId)?.accessRole ?? 'OWNER') === 'OWNER') return true
    return false
  }

  return (
    <AppShell>
      {/* Top Calendar Header (Warm Marigold/Cream PetDesk Theme) */}
      <section className="overflow-hidden rounded-3xl border border-[var(--color-divider)] bg-white shadow-xs">
        <div className="bg-[var(--color-accent)] px-4 pb-4 pt-4 sm:px-5">
          <div className="flex items-center justify-between gap-2">
            <h1 className="font-heading text-xl font-extrabold text-[var(--color-text)]">
              {t('nav.calendar')}
            </h1>

            <div className="flex items-center gap-2">
              {permissionState !== 'granted' && permissionState !== 'unsupported' && (
                <button
                  type="button"
                  onClick={openSetupSheet}
                  className="motion-press petdesk-pill inline-flex items-center gap-1.5 bg-[var(--color-surface)] px-3 py-1.5 text-xs font-bold text-[var(--color-text)] shadow-xs hover:opacity-95 cursor-pointer"
                >
                  <Bell className="h-3.5 w-3.5 text-[var(--color-primary)]" />
                  {t('calendar.alerts')}
                </button>
              )}

              <button
                type="button"
                onClick={() => setSelectedDate(new Date())}
                className="motion-press petdesk-pill bg-white/90 px-3 py-1.5 text-xs font-bold text-[var(--color-text)] shadow-xs hover:bg-white cursor-pointer"
              >
                {t('common.today')}
              </button>
            </div>
          </div>

          {/* Controls Row: Week/Month Dropdown + Pet Filter Dropdown + Prev/Next */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {/* Week / Month Dropdown */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setViewMenuOpen((prev) => !prev)
                    setPetMenuOpen(false)
                  }}
                  className="motion-press petdesk-pill inline-flex items-center gap-1.5 bg-[var(--color-text)] px-3.5 py-1.5 text-xs font-bold text-white shadow-xs cursor-pointer"
                >
                  <span>{viewMode === 'week' ? t('calendar.week') : t('calendar.month')}</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform duration-200 ${
                      viewMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {viewMenuOpen && (
                  <div className="motion-dropdown-enter absolute left-0 top-9 z-30 w-36 rounded-2xl border border-[var(--color-divider)] bg-white p-1.5 shadow-xl">
                    {(['week', 'month'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => {
                          setViewMode(mode)
                          setViewMenuOpen(false)
                        }}
                        className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-bold transition cursor-pointer ${
                          viewMode === mode
                            ? 'bg-[var(--color-primary-soft)] text-[var(--color-primary)]'
                            : 'text-[var(--color-text)] hover:bg-[var(--color-cream-soft)]'
                        }`}
                      >
                        <span>{mode === 'week' ? t('calendar.week') : t('calendar.month')}</span>
                        {viewMode === mode && <Check className="h-3.5 w-3.5" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Pet Filter Dropdown */}
              {pets.length > 0 && (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setPetMenuOpen((prev) => !prev)
                      setViewMenuOpen(false)
                    }}
                    className={`motion-press petdesk-pill inline-flex items-center bg-white text-xs font-bold text-[var(--color-text)] shadow-xs cursor-pointer ${
                      activePetObj && hasCustomPetAvatar(activePetObj.avatarUrl)
                        ? 'gap-2 py-1 pl-1.5 pr-3'
                        : 'gap-2 px-3 py-1.5'
                    }`}
                  >
                    {activePetObj ? (
                      <PetAvatar
                        pet={activePetObj}
                        size={hasCustomPetAvatar(activePetObj.avatarUrl) ? 'sm' : 'xs'}
                        shape="rounded"
                        fallback="emoji"
                        ring={hasCustomPetAvatar(activePetObj.avatarUrl)}
                      />
                    ) : (
                      <PawPrint className="h-4 w-4 text-[var(--color-primary)]" />
                    )}
                    <span className="max-w-[110px] truncate">
                      {activePetObj ? activePetObj.name : t('pets.allPets')}
                    </span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 text-[var(--color-text-muted)] transition-transform duration-200 ${
                        petMenuOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {petMenuOpen && (
                    <div className="motion-dropdown-enter absolute left-0 top-11 z-30 w-60 space-y-1 rounded-2xl border border-[var(--color-divider)] bg-white p-2 shadow-xl">
                      <button
                        type="button"
                        onClick={() => {
                          setPetFilterMode('all')
                          setPetMenuOpen(false)
                        }}
                        className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-xs font-bold cursor-pointer ${
                          petFilterMode === 'all'
                            ? 'bg-[var(--color-primary-soft)] text-[var(--color-primary)]'
                            : 'text-[var(--color-text)] hover:bg-[var(--color-cream-soft)]'
                        }`}
                      >
                        <span className="flex items-center gap-3">
                          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--color-cream-soft)] text-[var(--color-primary)]">
                            <PawPrint className="h-5 w-5" />
                          </span>
                          <span>{t('pets.allPets')}</span>
                        </span>
                        {petFilterMode === 'all' && <Check className="h-4 w-4 shrink-0" />}
                      </button>

                      {pets.map((pet) => {
                        const active = petFilterMode === 'selected' && pet.id === selectedPetId
                        const hasCustom = hasCustomPetAvatar(pet.avatarUrl)
                        return (
                          <button
                            key={pet.id}
                            type="button"
                            onClick={() => {
                              setSelectedPetId(pet.id)
                              setPetFilterMode('selected')
                              setPetMenuOpen(false)
                            }}
                            className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-bold cursor-pointer ${
                              active
                                ? 'bg-[var(--color-primary-soft)] text-[var(--color-primary)]'
                                : 'text-[var(--color-text)] hover:bg-[var(--color-cream-soft)]'
                            }`}
                          >
                            <span className="flex min-w-0 items-center gap-3">
                              <PetAvatar
                                pet={pet}
                                size="md"
                                shape="squircle"
                                fallback="emoji"
                                ring={hasCustom}
                              />
                              <span className="min-w-0">
                                <span className="block truncate text-[13px] font-extrabold">
                                  {pet.name}
                                </span>
                                <span className="block text-[11px] font-medium text-[var(--color-text-muted)]">
                                  {getLocalizedSpeciesLabel(language, pet.species)}
                                  {pet.accessRole === 'CAREGIVER' || (pet.memberCount ?? 0) > 0
                                    ? ` · ${t('family.sharedBadge')}`
                                    : ''}
                                </span>
                              </span>
                            </span>
                            {active && <Check className="h-4 w-4 shrink-0" />}
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
              )}

              {activePetObj && (
                <>
                  <button
                    type="button"
                    onClick={() => setFamilySheetPet(activePetObj)}
                    className="motion-press petdesk-pill inline-flex items-center gap-1.5 bg-[var(--color-surface)] px-3 py-1.5 text-xs font-bold text-[var(--color-text)] shadow-xs hover:opacity-95 cursor-pointer"
                  >
                    <Users className="h-3.5 w-3.5 text-[var(--color-secondary-hover)]" />
                    <span>{t('family.buttonLabel')}</span>
                    {(activePetObj.memberCount ?? 0) > 0 && (
                      <span className="rounded-full bg-[var(--color-secondary-soft)] px-1.5 text-[10px] font-extrabold text-[var(--color-secondary-hover)]">
                        {(activePetObj.memberCount ?? 0) + 1}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setVetSummaryPet(activePetObj)}
                    className="motion-press petdesk-pill inline-flex items-center gap-1.5 bg-[var(--color-surface)] px-3 py-1.5 text-xs font-bold text-[var(--color-text)] shadow-xs hover:opacity-95 cursor-pointer"
                  >
                    <Stethoscope className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                    <span>{t('vet.buttonLabel')}</span>
                  </button>

                  <Link
                    to="/vault"
                    className="motion-press petdesk-pill inline-flex items-center gap-1.5 bg-[var(--color-surface)] px-3 py-1.5 text-xs font-bold text-[var(--color-text)] shadow-xs hover:opacity-95"
                  >
                    <FolderHeart className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                    <span>{t('vault.buttonLabel')}</span>
                  </Link>
                </>
              )}
            </div>

            {/* Month label & Prev/Next */}
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold text-[var(--color-text)]">
                {formatMonthHeading(selectedDate, language)}
              </span>
              <button
                type="button"
                onClick={() => shiftPeriod(-1)}
                aria-label={t('calendar.prevPeriodAria')}
                className="motion-press flex h-7 w-7 items-center justify-center rounded-full bg-white/80 text-[var(--color-text)] hover:bg-white cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => shiftPeriod(1)}
                aria-label={t('calendar.nextPeriodAria')}
                className="motion-press flex h-7 w-7 items-center justify-center rounded-full bg-white/80 text-[var(--color-text)] hover:bg-white cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Week Strip OR Month Grid */}
        <div className="bg-[var(--color-cream-soft)] px-2 py-3 sm:px-4">
          <div className="mb-1.5 grid grid-cols-7 text-center text-[11px] font-bold text-[var(--color-text-muted)]">
            {weekdayLabels.map((label) => (
              <span key={label}>{label}</span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-y-1.5 text-center">
            {visibleDays.map((day) => {
              const key = toLocalDateKey(day)
              const isSelected = key === selectedKey
              const isToday = key === todayKey
              const inCurrentMonth = day.getMonth() === selectedDate.getMonth()
              const hasRem = (remindersByDay.get(key)?.length ?? 0) > 0
              const hasLog = (logsByDay.get(key)?.length ?? 0) > 0

              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSelectedDate(day)}
                  className={`motion-press mx-auto flex h-11 w-10 flex-col items-center justify-center rounded-2xl text-xs font-bold cursor-pointer ${
                    isSelected
                      ? 'bg-[var(--color-primary)] text-white shadow-sm'
                      : isToday
                        ? 'bg-white text-[var(--color-primary)] ring-2 ring-[var(--color-primary)]'
                        : viewMode === 'month' && !inCurrentMonth
                          ? 'text-[var(--color-text-muted)]/45 hover:bg-white/60'
                          : 'text-[var(--color-text)] hover:bg-white'
                  }`}
                >
                  <span>{day.getDate()}</span>
                  <span className="mt-0.5 flex h-1.5 items-center gap-0.5">
                    {hasRem && (
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          isSelected ? 'bg-[#F6CE5B]' : 'bg-[var(--color-primary)]'
                        }`}
                      />
                    )}
                    {hasLog && (
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          isSelected ? 'bg-white' : 'bg-[var(--color-secondary)]'
                        }`}
                      />
                    )}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      </section>

      {/* Live Due-Today Notification Banner (Action + Pet Name) */}
      {dueTodayPending.length > 0 && (
        <section className="mt-4 rounded-2xl border border-[var(--color-primary)]/30 bg-[var(--color-primary-soft)] p-3.5">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide text-[var(--color-primary)]">
            <BellRing className="h-4 w-4" />
            <span>{t('calendar.dueTodayHeading', { count: dueTodayPending.length })}</span>
          </div>
          <div className="mt-2 space-y-2">
            {dueTodayPending.map((rem) => (
              <div
                key={rem.id}
                className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 shadow-2xs"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-[var(--color-text)]">
                    {rem.notificationLabel}
                  </p>
                  <p className="text-[11px] text-[var(--color-text-muted)]">
                    {t('calendar.dueAt', { time: formatShortTime(rem.dueAt, language) })}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleReminder(rem)}
                  className="motion-press petdesk-pill shrink-0 bg-[var(--color-secondary)] px-3 py-1 text-[11px] font-bold text-white hover:bg-[var(--color-secondary-hover)] cursor-pointer"
                >
                  {t('calendar.markDone')}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Selected Day Agenda */}
      <section key={selectedKey} className="motion-page-enter mt-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-heading text-sm font-bold text-[var(--color-text)]">
            {formatDayHeading(selectedDate, language)}
          </h2>
          <button
            type="button"
            onClick={() =>
              openSheet({ initialView: 'reminder-category', defaultDate: selectedDate })
            }
            className="motion-press petdesk-pill inline-flex items-center gap-1 bg-[var(--color-primary-soft)] px-3 py-1 text-xs font-bold text-[var(--color-primary)] hover:bg-[var(--color-primary)] hover:text-white cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            {t('calendar.addReminder')}
          </button>
        </div>

        {calendarQuery.isLoading ? (
          <div className="flex justify-center py-14">
            <Loader2 className="h-6 w-6 animate-spin text-[var(--color-primary)]" />
          </div>
        ) : !hasAnythingForDay ? (
          /* Empty State matching Screenshot 1 + curved arrow pointing to center '+' */
          <div className="petdesk-card flex flex-col items-center justify-center px-6 py-12 text-center">
            <PetEmptyStateEmoji kind="calendar" className="mb-4 h-16 w-16" />
            <p className="max-w-xs text-sm font-semibold leading-relaxed text-[var(--color-text-soft)]">
              {t('calendar.emptyPrefix')}{' '}
              <span className="font-extrabold text-[var(--color-primary)]">+</span>{' '}
              {t('calendar.emptySuffix')}
            </p>

            <button
              type="button"
              onClick={() =>
                openSheet({ initialView: 'reminder-category', defaultDate: selectedDate })
              }
              className="petdesk-pill mt-4 hidden items-center gap-2 bg-[var(--color-primary)] px-5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[var(--color-primary-hover)] md:inline-flex cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              {t('calendar.scheduleReminder')}
            </button>

            {/* Curved arrow pointing down toward center '+' FAB on mobile */}
            <svg
              className="mt-8 h-20 w-20 text-[var(--color-primary)] md:hidden"
              viewBox="0 0 100 100"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M36 12 C 26 42, 36 66, 62 84"
                stroke="currentColor"
                strokeWidth="4.5"
                strokeLinecap="round"
              />
              <path
                d="M48 84 L 64 85 L 60 69"
                stroke="currentColor"
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Reminders List */}
            {selectedReminders.length > 0 && (
              <div className="space-y-2.5">
                <p className="text-xs font-bold uppercase tracking-wide text-[var(--color-text-muted)]">
                  {t('calendar.remindersHeading', { count: selectedReminders.length })}
                </p>
                {selectedReminders.map((rem) => {
                  const meta = getReminderCategoryMeta(rem.category)
                  const Icon = meta.icon
                  const isDone = Boolean(rem.completedAt)
                  return (
                    <div
                      key={rem.id}
                      className={`petdesk-card flex items-start justify-between gap-3 p-4 transition ${
                        isDone ? 'opacity-65' : ''
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() => handleToggleReminder(rem)}
                          aria-label={
                            isDone ? t('calendar.markPendingAria') : t('calendar.markDoneAria')
                          }
                          className="motion-press mt-0.5 shrink-0 text-[var(--color-primary)] cursor-pointer"
                        >
                          {isDone ? (
                            <CheckCircle2 className="motion-pop h-5 w-5 text-[var(--color-secondary-hover)]" />
                          ) : (
                            <Circle className="h-5 w-5" />
                          )}
                        </button>

                        <span
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl"
                          style={{ backgroundColor: meta.bg }}
                        >
                          <Icon className="h-6 w-6" />
                        </span>

                        <div className="min-w-0">
                          <p
                            className={`text-sm font-bold text-[var(--color-text)] ${
                              isDone ? 'line-through' : ''
                            }`}
                          >
                            {rem.notificationLabel}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[var(--color-text-muted)]">
                            <span>{formatShortTime(rem.dueAt, language)}</span>
                            <span className="rounded-full bg-[var(--color-cream-soft)] px-2 py-0.5 font-semibold text-[var(--color-text-soft)]">
                              {getLocalizedReminderCategoryLabel(language, rem.category)}
                            </span>
                            {rem.pet && (
                              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-cream-soft)] py-0.5 pl-0.5 pr-2 font-semibold text-[var(--color-text-soft)]">
                                <PetAvatar
                                  pet={rem.pet}
                                  size="xs"
                                  shape="rounded"
                                  fallback="emoji"
                                  className="h-5 w-5"
                                />
                                <span>{rem.pet.name}</span>
                              </span>
                            )}
                            {rem.scheduleType === 'REPEATING' && rem.repeatInterval && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-secondary-soft)] px-2 py-0.5 font-semibold text-[var(--color-secondary-hover)]">
                                <Repeat className="h-3 w-3" />
                                {getLocalizedRepeatIntervalLabel(language, rem.repeatInterval)}
                              </span>
                            )}
                            {rem.createdBy && rem.createdBy.id !== user?.id && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-cream-soft)] px-2 py-0.5 font-semibold text-[var(--color-text-muted)]">
                                {t('family.byMember', { name: rem.createdBy.displayName })}
                              </span>
                            )}
                          </div>
                          {rem.note && (
                            <p className="mt-1 text-xs text-[var(--color-text-soft)]">{rem.note}</p>
                          )}
                        </div>
                      </div>

                      {canDeleteEntry(rem.petId, rem.createdBy?.id) && (
                        <button
                          type="button"
                          onClick={() => deleteReminderMutation.mutate(rem.id)}
                          aria-label={t('calendar.deleteReminderAria')}
                          className="rounded-full p-1.5 text-[var(--color-text-muted)] hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-500/15 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  )
                })}
              </div>
            )}

            {/* Quick Logs List */}
            {selectedLogs.length > 0 && (
              <div className="space-y-2.5">
                <p className="text-xs font-bold uppercase tracking-wide text-[var(--color-text-muted)]">
                  {t('calendar.quickLogsHeading', { count: selectedLogs.length })}
                </p>
                {selectedLogs.map((log) => {
                  const Icon = getCareIconForLog(log.categoryKey)
                  const opt = log._optimistic
                  const isUploading = opt?.status === 'uploading'
                  const isFailed = opt?.status === 'failed'
                  const localizedLogLabel = getLocalizedCareCategoryLabel(
                    language,
                    log.categoryKey,
                    log.categoryLabel,
                  )
                  return (
                    <div
                      key={log.id}
                      className={`petdesk-card flex items-start justify-between gap-3 p-4 ${
                        isUploading ? 'opacity-85' : ''
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--color-cream-soft)]">
                          <Icon className="h-6 w-6" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-bold text-[var(--color-text)]">
                              {localizedLogLabel}
                            </p>
                            {log.pet && (
                              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-cream-soft)] py-0.5 pl-0.5 pr-2 text-[11px] font-semibold text-[var(--color-text-soft)]">
                                <PetAvatar
                                  pet={log.pet}
                                  size="xs"
                                  shape="rounded"
                                  fallback="emoji"
                                  className="h-5 w-5"
                                />
                                <span>{log.pet.name}</span>
                              </span>
                            )}
                            <span className="text-[11px] text-[var(--color-text-muted)]">
                              {formatShortTime(log.loggedAt, language)}
                            </span>
                            {log.createdBy && log.createdBy.id !== user?.id && (
                              <span className="inline-flex items-center rounded-full bg-[var(--color-cream-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--color-text-muted)]">
                                {t('family.byMember', { name: log.createdBy.displayName })}
                              </span>
                            )}
                            {isUploading && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-primary-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--color-primary)]">
                                <Loader2 className="h-2.5 w-2.5 animate-spin" />
                                {t('post.uploading')}
                              </span>
                            )}
                            {isFailed && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-bold text-red-600">
                                <AlertCircle className="h-2.5 w-2.5" />
                                {t('post.failed')}
                              </span>
                            )}
                          </div>
                          {log.note && (
                            <p className="mt-1 whitespace-pre-wrap text-xs text-[var(--color-text-soft)]">
                              {log.note}
                            </p>
                          )}
                          {log.images.length > 0 && (
                            <div className="mt-2 flex gap-2">
                              {log.images.map((img) => (
                                <button
                                  key={img.id}
                                  type="button"
                                  onClick={() => setLightboxUrl(img.url)}
                                  className="h-16 w-16 overflow-hidden rounded-xl border border-[var(--color-divider)] cursor-zoom-in"
                                >
                                  <img
                                    src={img.url}
                                    alt={localizedLogLabel}
                                    className="h-full w-full object-cover"
                                  />
                                </button>
                              ))}
                            </div>
                          )}
                          {isFailed && opt && (
                            <div className="mt-2 flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => retryUpload(opt.tempId)}
                                className="motion-press petdesk-pill inline-flex items-center gap-1 bg-red-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-red-700 cursor-pointer"
                              >
                                <RotateCw className="h-3 w-3" />
                                {t('common.retry')}
                              </button>
                              <button
                                type="button"
                                onClick={() => dismissUpload(opt.tempId)}
                                className="motion-press text-[11px] font-semibold text-red-600 hover:underline cursor-pointer"
                              >
                                {t('calendar.dismiss')}
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      {!opt && canDeleteEntry(log.petId, log.createdBy?.id) && (
                        <button
                          type="button"
                          onClick={() => deleteLogMutation.mutate(log.id)}
                          aria-label={t('calendar.deleteCareLogAria')}
                          className="rounded-full p-1.5 text-[var(--color-text-muted)] hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-500/15 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </section>

      <PetFamilySheet
        open={Boolean(familySheetPet)}
        pet={familySheetPet}
        onClose={() => setFamilySheetPet(null)}
        onLeftPet={(leftPetId) => {
          if (selectedPetId === leftPetId) {
            setPetFilterMode('all')
            setSelectedPetId(pets.find((p) => p.id !== leftPetId)?.id ?? null)
          }
        }}
      />

      <VetSummarySheet
        open={Boolean(vetSummaryPet)}
        pet={vetSummaryPet}
        onClose={() => setVetSummaryPet(null)}
      />

      {lightboxUrl &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t('calendar.photoPreviewAria')}
            className="motion-backdrop-enter fixed inset-0 z-50 flex items-center justify-center overscroll-contain bg-black/85 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]"
            onClick={() => setLightboxUrl(null)}
          >
            <button
              type="button"
              onClick={() => setLightboxUrl(null)}
              aria-label={t('post.closePhotoPreviewAria')}
              className="motion-press absolute right-4 top-[max(1rem,env(safe-area-inset-top))] rounded-full bg-white/15 p-2 text-white hover:bg-white/25 cursor-pointer"
            >
              <X className="h-6 w-6" />
            </button>
            <img
              src={lightboxUrl}
              alt={t('calendar.photoAlt')}
              className="motion-modal-enter max-h-[85dvh] max-w-[92vw] rounded-xl object-contain"
              onClick={(e) => e.stopPropagation()}
            />
          </div>,
          document.body
        )}
    </AppShell>
  )
}
