import { useState } from 'react'
import { createPortal } from 'react-dom'
import { useSearchParams } from 'react-router-dom'
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileHeart,
  Loader2,
  Lock,
  Pencil,
  Plus,
  Receipt,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wallet,
  X,
} from 'lucide-react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  api,
  type ExpenseCategory,
  type HealthRecordType,
  type PetExpenseItem,
  type PetHealthRecordItem,
} from '../lib/api'
import { useAuth } from '../contexts/AuthContext'
import { useLanguage } from '../contexts/LanguageContext'
import { useQuickAction } from '../contexts/QuickActionContext'
import { useToast } from '../contexts/ToastContext'
import { useBodyScrollLock } from '../hooks/useBodyScrollLock'
import { getLocalizedSpeciesLabel } from '../i18n'
import { hasCustomPetAvatar } from '../lib/mochiAvatar'
import { AppShell } from '../components/Layout/AppShell'
import { PetAvatar } from '../components/Pets/PetAvatar'
import { PetAvatarEditorSheet } from '../components/Pets/PetAvatarEditorSheet'
import { AddHealthRecordSheet } from '../components/Pets/AddHealthRecordSheet'
import { AddExpenseSheet } from '../components/Pets/AddExpenseSheet'

const RECORD_FILTERS: readonly ('ALL' | HealthRecordType)[] = [
  'ALL',
  'VACCINE',
  'VET_VISIT',
  'LAB_RESULT',
  'PRESCRIPTION',
  'MICROCHIP',
  'INSURANCE',
]

const EXPENSE_BAR_COLORS: Record<ExpenseCategory, string> = {
  VET: '#F5842B',
  FOOD: '#52B2AA',
  GROOMING: '#E888A1',
  MEDICATION: '#D9534F',
  SUPPLIES: '#C99214',
  BOARDING: '#7C6EE6',
  INSURANCE: '#3B82F6',
  OTHER: '#8A796E',
}

function getCurrentMonthKey(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

function shiftMonthKey(monthKey: string, delta: number): string {
  const [yStr, mStr] = monthKey.split('-')
  const date = new Date(Number(yStr), Number(mStr) - 1 + delta, 1)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

function formatMonthLabel(monthKey: string, language: string): string {
  const [yStr, mStr] = monthKey.split('-')
  const date = new Date(Number(yStr), Number(mStr) - 1, 1)
  const locale = language === 'zh' ? 'zh-CN' : language === 'ms' ? 'ms-MY' : 'en-MY'
  return new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(date)
}

function formatShortDate(dateStr: string, language: string): string {
  const date = new Date(`${dateStr}T00:00:00`)
  if (Number.isNaN(date.getTime())) return dateStr
  const locale = language === 'zh' ? 'zh-CN' : language === 'ms' ? 'ms-MY' : 'en-MY'
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

function formatRm(cents: number): string {
  return `RM ${(cents / 100).toLocaleString('en-MY', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

function getExpiryState(expiresAt: string | null): 'none' | 'expired' | 'soon' | 'ok' {
  if (!expiresAt) return 'none'
  const diffDays = Math.ceil(
    (new Date(`${expiresAt}T00:00:00`).getTime() - Date.now()) / (24 * 60 * 60 * 1000),
  )
  if (diffDays < 0) return 'expired'
  if (diffDays <= 30) return 'soon'
  return 'ok'
}

export function VaultPage() {
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()
  const { user } = useAuth()
  const { language, t } = useLanguage()
  const { pets, petsLoading, selectedPet, selectedPetId, setSelectedPetId } = useQuickAction()
  const { showToast } = useToast()

  const activeTab = searchParams.get('tab') === 'expenses' ? 'expenses' : 'records'
  const [petMenuOpen, setPetMenuOpen] = useState(false)
  const [recordFilter, setRecordFilter] = useState<'ALL' | HealthRecordType>('ALL')
  const [monthKey, setMonthKey] = useState<string>(() => getCurrentMonthKey())
  const [expensePeriod, setExpensePeriod] = useState<'month' | 'year'>('month')
  const [addRecordOpen, setAddRecordOpen] = useState(false)
  const [editingRecord, setEditingRecord] = useState<PetHealthRecordItem | null>(null)
  const [addExpenseOpen, setAddExpenseOpen] = useState(false)
  const [editingExpense, setEditingExpense] = useState<PetExpenseItem | null>(null)
  const [addPetOpen, setAddPetOpen] = useState(false)
  const [plusNote, setPlusNote] = useState<'records' | 'expenses' | 'yearly' | null>(null)
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null)
  useBodyScrollLock(Boolean(lightboxUrl))

  const recordsQuery = useQuery({
    queryKey: ['vault-records', selectedPetId],
    queryFn: () => api.getPetHealthRecords(selectedPetId!),
    enabled: Boolean(selectedPetId) && activeTab === 'records',
    staleTime: 15_000,
  })

  const expensesQuery = useQuery({
    queryKey: ['vault-expenses', selectedPetId, monthKey, expensePeriod],
    queryFn: () =>
      api.getPetExpenses(selectedPetId!, {
        month: monthKey,
        period: expensePeriod,
      }),
    enabled: Boolean(selectedPetId) && activeTab === 'expenses',
    staleTime: 15_000,
  })

  const deleteRecordMutation = useMutation({
    mutationFn: (recordId: string) => api.deletePetHealthRecord(selectedPetId!, recordId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['vault-records', selectedPetId] })
      showToast({ message: t('vault.recordDeleted'), tone: 'success' })
    },
    onError: (err) => {
      showToast(err instanceof Error ? err.message : t('vault.deleteFailed'))
    },
  })

  const deleteExpenseMutation = useMutation({
    mutationFn: (expenseId: string) => api.deletePetExpense(selectedPetId!, expenseId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['vault-expenses', selectedPetId] })
      showToast({ message: t('vault.expenseDeleted'), tone: 'success' })
    },
    onError: (err) => {
      showToast(err instanceof Error ? err.message : t('vault.deleteFailed'))
    },
  })

  const setTab = (tab: 'records' | 'expenses') => {
    setPlusNote(null)
    setSearchParams({ tab }, { replace: true })
  }

  const allRecords = recordsQuery.data?.items ?? []
  const filteredRecords =
    recordFilter === 'ALL'
      ? allRecords
      : allRecords.filter((r) => r.recordType === recordFilter)
  const recordsQuota = recordsQuery.data?.quota

  const expensesData = expensesQuery.data
  const expensesQuota = expensesData?.quota
  const isOwnerOfSelected = (selectedPet?.accessRole ?? 'OWNER') === 'OWNER'

  const handleOpenAdd = () => {
    if (activeTab === 'records') {
      if (recordsQuota && !recordsQuota.canAddMore) {
        setPlusNote('records')
        return
      }
      setPlusNote(null)
      setEditingRecord(null)
      setAddRecordOpen(true)
    } else {
      if (expensesQuota && !expensesQuota.canAddMoreThisMonth) {
        setPlusNote('expenses')
        return
      }
      setPlusNote(null)
      setEditingExpense(null)
      setAddExpenseOpen(true)
    }
  }

  const handleSelectExpensePeriod = (next: 'month' | 'year') => {
    if (next === 'year' && expensesQuota && !expensesQuota.canViewYearly) {
      setPlusNote('yearly')
      return
    }
    setPlusNote(null)
    setExpensePeriod(next)
  }

  return (
    <AppShell>
      {/* Top Warm PetDesk Vault Header */}
      <section className="overflow-visible rounded-3xl border border-[var(--color-divider)] bg-[var(--color-surface)] shadow-xs">
        <div className="rounded-3xl bg-[var(--color-accent)] px-4 pb-4 pt-4 sm:px-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="font-heading text-xl font-extrabold text-[var(--color-text)]">
                {t('vault.title')}
              </h1>
              <p className="text-xs font-medium text-[var(--color-text-soft)]">
                {t('vault.subtitle')}
              </p>
            </div>

            {selectedPet && (
              <button
                type="button"
                onClick={handleOpenAdd}
                className="motion-press petdesk-pill inline-flex items-center gap-1.5 bg-[var(--color-primary)] px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-[var(--color-primary-hover)] cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                {activeTab === 'records' ? t('vault.addRecord') : t('vault.addExpense')}
              </button>
            )}
          </div>

          {/* Pet Switcher + Segmented Tab Toggle */}
          {selectedPet && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setPetMenuOpen((prev) => !prev)}
                  className={`motion-press petdesk-pill inline-flex items-center bg-[var(--color-surface)] text-xs font-bold text-[var(--color-text)] shadow-xs cursor-pointer ${
                    hasCustomPetAvatar(selectedPet.avatarUrl)
                      ? 'gap-2 py-1 pl-1.5 pr-3.5'
                      : 'gap-2 px-3.5 py-1.5'
                  }`}
                >
                  <PetAvatar
                    pet={selectedPet}
                    size={hasCustomPetAvatar(selectedPet.avatarUrl) ? 'sm' : 'xs'}
                    shape="rounded"
                    fallback="emoji"
                    ring={hasCustomPetAvatar(selectedPet.avatarUrl)}
                  />
                  <span className="max-w-[120px] truncate">{selectedPet.name}</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 text-[var(--color-text-muted)] transition-transform duration-200 ${
                      petMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {petMenuOpen && (
                  <div className="motion-dropdown-enter absolute left-0 top-11 z-30 w-60 space-y-1 rounded-2xl border border-[var(--color-divider)] bg-[var(--color-surface)] p-2 shadow-xl">
                    {pets.map((pet) => {
                      const active = pet.id === selectedPetId
                      return (
                        <button
                          key={pet.id}
                          type="button"
                          onClick={() => {
                            setSelectedPetId(pet.id)
                            setPetMenuOpen(false)
                            setPlusNote(null)
                            setExpensePeriod('month')
                          }}
                          className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-bold cursor-pointer ${
                            active
                              ? 'bg-[var(--color-primary-soft)] text-[var(--color-primary)]'
                              : 'text-[var(--color-text)] hover:bg-[var(--color-cream-soft)]'
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-2.5">
                            <PetAvatar
                              pet={pet}
                              size="sm"
                              shape="squircle"
                              fallback="emoji"
                              ring={hasCustomPetAvatar(pet.avatarUrl)}
                            />
                            <span className="min-w-0">
                              <span className="block truncate font-extrabold">{pet.name}</span>
                              <span className="block text-[10px] font-medium text-[var(--color-text-muted)]">
                                {getLocalizedSpeciesLabel(language, pet.species)}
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

              {/* 2-Tab Segmented Switch */}
              <div className="inline-flex rounded-full bg-[var(--color-surface)] p-1 shadow-xs">
                <button
                  type="button"
                  onClick={() => setTab('records')}
                  className={`motion-press petdesk-pill inline-flex items-center gap-1.5 px-3 py-1 text-xs font-bold cursor-pointer ${
                    activeTab === 'records'
                      ? 'bg-[var(--color-primary)] text-white shadow-2xs'
                      : 'text-[var(--color-text-soft)] hover:text-[var(--color-text)]'
                  }`}
                >
                  <FileHeart className="h-3.5 w-3.5" />
                  {t('vault.tabRecords')}
                </button>
                <button
                  type="button"
                  onClick={() => setTab('expenses')}
                  className={`motion-press petdesk-pill inline-flex items-center gap-1.5 px-3 py-1 text-xs font-bold cursor-pointer ${
                    activeTab === 'expenses'
                      ? 'bg-[var(--color-secondary)] text-white shadow-2xs'
                      : 'text-[var(--color-text-soft)] hover:text-[var(--color-text)]'
                  }`}
                >
                  <Wallet className="h-3.5 w-3.5" />
                  {t('vault.tabExpenses')}
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* PetDesk Plus Inline Callout when Free Limit Hit */}
      {plusNote && (
        <div className="motion-modal-enter mt-4 flex items-start justify-between gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 dark:border-amber-500/30 dark:bg-amber-500/15">
          <div className="flex items-start gap-2.5">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" />
            <div className="text-xs">
              <p className="font-heading font-extrabold text-amber-900 dark:text-amber-200">
                {plusNote === 'records'
                  ? t('vault.plusRecordsTitle')
                  : plusNote === 'yearly'
                    ? t('vault.plusYearlyTitle')
                    : t('vault.plusExpensesTitle')}
              </p>
              <p className="mt-0.5 leading-relaxed text-amber-800 dark:text-amber-200/90">
                {plusNote === 'records'
                  ? t('vault.plusRecordsBody', {
                      free: recordsQuota?.freeLimit ?? 5,
                      plus: recordsQuota?.plusLimit ?? 100,
                    })
                  : plusNote === 'yearly'
                    ? t('vault.plusYearlyBody')
                    : t('vault.plusExpensesBody', {
                        free: expensesQuota?.freeMonthlyLimit ?? 15,
                        plus: expensesQuota?.plusMonthlyLimit ?? 200,
                      })}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setPlusNote(null)}
            aria-label={t('common.close')}
            className="rounded-full p-1 text-amber-700 hover:bg-amber-100 dark:text-amber-300 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Body */}
      {petsLoading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-[var(--color-primary)]" />
        </div>
      ) : !selectedPet ? (
        <div className="petdesk-card mt-4 flex flex-col items-center px-6 py-12 text-center">
          <ShieldCheck className="h-10 w-10 text-[var(--color-primary)]" />
          <p className="mt-3 font-heading text-base font-extrabold text-[var(--color-text)]">
            {t('vault.noPetsTitle')}
          </p>
          <p className="mt-1 max-w-xs text-xs text-[var(--color-text-muted)]">
            {t('vault.noPetsBody')}
          </p>
          <button
            type="button"
            onClick={() => setAddPetOpen(true)}
            className="motion-press petdesk-pill mt-4 inline-flex items-center gap-1.5 bg-[var(--color-primary)] px-4 py-2 text-xs font-bold text-white cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            {t('pets.addPet')}
          </button>
        </div>
      ) : activeTab === 'records' ? (
        /* TAB 1: HEALTH RECORDS */
        <section key="records-tab" className="motion-page-enter mt-4 space-y-3">
          {/* Filter + Quota Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {RECORD_FILTERS.map((key) => {
                const active = recordFilter === key
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setRecordFilter(key)}
                    className={`motion-press petdesk-pill px-3 py-1 text-[11px] font-bold cursor-pointer ${
                      active
                        ? 'bg-[var(--color-text)] text-[var(--color-surface)]'
                        : 'border border-[var(--color-divider)] bg-[var(--color-surface)] text-[var(--color-text-soft)] hover:border-[var(--color-primary)]'
                    }`}
                  >
                    {key === 'ALL'
                      ? t('vault.filterAll')
                      : t(`vault.recordType.${key}` as const)}
                  </button>
                )
              })}
            </div>

            {recordsQuota && (
              <span className="rounded-full bg-[var(--color-cream-soft)] px-2.5 py-1 text-[10px] font-bold text-[var(--color-text-soft)]">
                {t('vault.recordsQuotaBadge', {
                  used: recordsQuota.currentCount,
                  limit: recordsQuota.effectiveLimit,
                })}
              </span>
            )}
          </div>

          {recordsQuery.isLoading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-[var(--color-primary)]" />
            </div>
          ) : filteredRecords.length === 0 ? (
            <div className="petdesk-card flex flex-col items-center px-6 py-12 text-center">
              <FileHeart className="h-10 w-10 text-[var(--color-primary)]/80" />
              <p className="mt-3 font-heading text-sm font-extrabold text-[var(--color-text)]">
                {t('vault.emptyRecordsTitle')}
              </p>
              <p className="mt-1 max-w-xs text-xs text-[var(--color-text-muted)]">
                {t('vault.emptyRecordsBody')}
              </p>
              <button
                type="button"
                onClick={handleOpenAdd}
                className="motion-press petdesk-pill mt-4 inline-flex items-center gap-1.5 bg-[var(--color-primary)] px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                {t('vault.addRecord')}
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredRecords.map((rec) => {
                const expState = getExpiryState(rec.expiresAt)
                const canDelete = isOwnerOfSelected || rec.createdBy.id === user?.id
                return (
                  <div
                    key={rec.id}
                    className="petdesk-card flex items-start justify-between gap-3 p-4"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full bg-[var(--color-primary-soft)] px-2.5 py-0.5 text-[10px] font-extrabold text-[var(--color-primary)]">
                          {t(`vault.recordType.${rec.recordType}` as const)}
                        </span>
                        <p className="text-sm font-extrabold text-[var(--color-text)]">
                          {rec.title}
                        </p>
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-[var(--color-text-muted)]">
                        <span>{formatShortDate(rec.recordedAt, language)}</span>
                        {rec.providerName && <span>· {rec.providerName}</span>}
                        {rec.referenceNo && (
                          <span className="rounded-full bg-[var(--color-cream-soft)] px-2 py-0.5 font-mono text-[10px] font-bold text-[var(--color-text-soft)]">
                            #{rec.referenceNo}
                          </span>
                        )}
                        {rec.expiresAt && (
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              expState === 'expired'
                                ? 'bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-300'
                                : expState === 'soon'
                                  ? 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-200'
                                  : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                            }`}
                          >
                            {t('vault.dueBadge', {
                              date: formatShortDate(rec.expiresAt, language),
                            })}
                          </span>
                        )}
                        {rec.createdBy.id !== user?.id && (
                          <span>· {t('family.byMember', { name: rec.createdBy.displayName })}</span>
                        )}
                      </div>

                      {rec.note && (
                        <p className="mt-1.5 whitespace-pre-wrap text-xs text-[var(--color-text-soft)]">
                          {rec.note}
                        </p>
                      )}

                      {rec.attachmentUrl && (
                        <button
                          type="button"
                          onClick={() => setLightboxUrl(rec.attachmentUrl)}
                          className="mt-2.5 h-16 w-16 overflow-hidden rounded-xl border border-[var(--color-divider)] cursor-zoom-in"
                        >
                          <img
                            src={rec.attachmentUrl}
                            alt={rec.title}
                            className="h-full w-full object-cover"
                          />
                        </button>
                      )}
                    </div>

                    {canDelete && (
                      <div className="flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingRecord(rec)
                            setAddRecordOpen(true)
                          }}
                          aria-label={t('vault.editRecordAria')}
                          className="rounded-full p-1.5 text-[var(--color-text-muted)] hover:bg-[var(--color-cream-soft)] hover:text-[var(--color-primary)] cursor-pointer"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          disabled={deleteRecordMutation.isPending}
                          onClick={() => deleteRecordMutation.mutate(rec.id)}
                          aria-label={t('vault.deleteRecordAria')}
                          className="rounded-full p-1.5 text-[var(--color-text-muted)] hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-500/15 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </section>
      ) : (
        /* TAB 2: EXPENSE VAULT */
        <section key="expenses-tab" className="motion-page-enter mt-4 space-y-4">
          {/* Spend Summary Card */}
          <div className="petdesk-card p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              {/* Month/Year Navigator */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setMonthKey((prev) => shiftMonthKey(prev, expensePeriod === 'year' ? -12 : -1))
                  }
                  aria-label={t('calendar.prevPeriodAria')}
                  className="motion-press flex h-7 w-7 items-center justify-center rounded-full bg-[var(--color-cream-soft)] text-[var(--color-text)] cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="min-w-[110px] text-center text-xs font-extrabold text-[var(--color-text)]">
                  {expensePeriod === 'year'
                    ? monthKey.slice(0, 4)
                    : formatMonthLabel(monthKey, language)}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setMonthKey((prev) => shiftMonthKey(prev, expensePeriod === 'year' ? 12 : 1))
                  }
                  aria-label={t('calendar.nextPeriodAria')}
                  className="motion-press flex h-7 w-7 items-center justify-center rounded-full bg-[var(--color-cream-soft)] text-[var(--color-text)] cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              {/* Month vs Year (Plus) Pill */}
              <div className="inline-flex items-center gap-1 rounded-full bg-[var(--color-cream-soft)] p-1">
                <button
                  type="button"
                  onClick={() => handleSelectExpensePeriod('month')}
                  className={`motion-press petdesk-pill px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                    expensePeriod === 'month'
                      ? 'bg-[var(--color-surface)] text-[var(--color-text)] shadow-2xs'
                      : 'text-[var(--color-text-muted)]'
                  }`}
                >
                  {t('vault.periodMonth')}
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectExpensePeriod('year')}
                  className={`motion-press petdesk-pill inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                    expensePeriod === 'year'
                      ? 'bg-[var(--color-surface)] text-[var(--color-text)] shadow-2xs'
                      : 'text-[var(--color-text-muted)]'
                  }`}
                >
                  {expensesQuota && !expensesQuota.canViewYearly && (
                    <Lock className="h-3 w-3 text-amber-600 dark:text-amber-300" />
                  )}
                  <span>{t('vault.periodYear')}</span>
                </button>
              </div>
            </div>

            {/* Total Spend Readout */}
            <div className="mt-4 flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--color-text-muted)]">
                  {t('vault.totalSpend')}
                </p>
                <p className="font-heading text-2xl font-extrabold text-[var(--color-text)]">
                  {formatRm(expensesData?.totalCents ?? 0)}
                </p>
              </div>
              {expensesQuota && (
                <span className="rounded-full bg-[var(--color-cream-soft)] px-2.5 py-1 text-[10px] font-bold text-[var(--color-text-soft)]">
                  {t('vault.expensesQuotaBadge', {
                    used: expensesQuota.currentMonthCount,
                    limit: expensesQuota.effectiveMonthlyLimit,
                  })}
                </span>
              )}
            </div>

            {/* Horizontal Category Spend Bars */}
            {expensesData && expensesData.byCategory.length > 0 && (
              <div className="mt-4 space-y-2 border-t border-[var(--color-divider)] pt-3.5">
                {expensesData.byCategory.map((bucket) => {
                  const pct =
                    expensesData.totalCents > 0
                      ? Math.round((bucket.totalCents / expensesData.totalCents) * 100)
                      : 0
                  const barColor = EXPENSE_BAR_COLORS[bucket.category] ?? '#F5842B'
                  return (
                    <div key={bucket.category} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-[var(--color-text)]">
                          {t(`vault.expenseCat.${bucket.category}` as const)}
                          <span className="ml-1.5 text-[11px] font-normal text-[var(--color-text-muted)]">
                            ({pct}%)
                          </span>
                        </span>
                        <span className="font-bold text-[var(--color-text-soft)]">
                          {formatRm(bucket.totalCents)}
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--color-cream-soft)]">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{ width: `${Math.max(4, pct)}%`, backgroundColor: barColor }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* Expense Items List */}
          {expensesQuery.isLoading ? (
            <div className="flex justify-center py-10">
              <Loader2 className="h-6 w-6 animate-spin text-[var(--color-primary)]" />
            </div>
          ) : !expensesData || expensesData.items.length === 0 ? (
            <div className="petdesk-card flex flex-col items-center px-6 py-10 text-center">
              <Receipt className="h-10 w-10 text-[var(--color-secondary-hover)]/80" />
              <p className="mt-3 font-heading text-sm font-extrabold text-[var(--color-text)]">
                {t('vault.emptyExpensesTitle')}
              </p>
              <p className="mt-1 max-w-xs text-xs text-[var(--color-text-muted)]">
                {t('vault.emptyExpensesBody')}
              </p>
              <button
                type="button"
                onClick={handleOpenAdd}
                className="motion-press petdesk-pill mt-4 inline-flex items-center gap-1.5 bg-[var(--color-primary)] px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                {t('vault.addExpense')}
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {expensesData.items.map((exp) => {
                const canDelete = isOwnerOfSelected || exp.createdBy.id === user?.id
                return (
                  <div
                    key={exp.id}
                    className="petdesk-card flex items-start justify-between gap-3 p-4"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full bg-[var(--color-secondary-soft)] px-2.5 py-0.5 text-[10px] font-extrabold text-[var(--color-secondary-hover)]">
                          {t(`vault.expenseCat.${exp.category}` as const)}
                        </span>
                        <p className="text-sm font-extrabold text-[var(--color-text)]">
                          {exp.title}
                        </p>
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--color-text-muted)]">
                        <span>{formatShortDate(exp.spentAt, language)}</span>
                        {exp.vendorName && <span>· {exp.vendorName}</span>}
                        {exp.createdBy.id !== user?.id && (
                          <span>· {t('family.byMember', { name: exp.createdBy.displayName })}</span>
                        )}
                      </div>

                      {exp.note && (
                        <p className="mt-1 text-xs text-[var(--color-text-soft)]">{exp.note}</p>
                      )}

                      {exp.receiptUrl && (
                        <button
                          type="button"
                          onClick={() => setLightboxUrl(exp.receiptUrl)}
                          className="mt-2 h-14 w-14 overflow-hidden rounded-xl border border-[var(--color-divider)] cursor-zoom-in"
                        >
                          <img
                            src={exp.receiptUrl}
                            alt={exp.title}
                            className="h-full w-full object-cover"
                          />
                        </button>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="font-heading text-sm font-extrabold text-[var(--color-text)]">
                        {formatRm(exp.amountCents)}
                      </span>
                      {canDelete && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingExpense(exp)
                              setAddExpenseOpen(true)
                            }}
                            aria-label={t('vault.editExpenseAria')}
                            className="rounded-full p-1.5 text-[var(--color-text-muted)] hover:bg-[var(--color-cream-soft)] hover:text-[var(--color-primary)] cursor-pointer"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            disabled={deleteExpenseMutation.isPending}
                            onClick={() => deleteExpenseMutation.mutate(exp.id)}
                            aria-label={t('vault.deleteExpenseAria')}
                            className="rounded-full p-1.5 text-[var(--color-text-muted)] hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-500/15 cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </section>
      )}

      {/* Sheets */}
      <AddHealthRecordSheet
        open={addRecordOpen}
        pet={selectedPet}
        record={editingRecord}
        onClose={() => {
          setAddRecordOpen(false)
          setEditingRecord(null)
        }}
      />

      <AddExpenseSheet
        open={addExpenseOpen}
        pet={selectedPet}
        expense={editingExpense}
        onClose={() => {
          setAddExpenseOpen(false)
          setEditingExpense(null)
        }}
      />

      <PetAvatarEditorSheet
        open={addPetOpen}
        pet={null}
        initialSection="details"
        onClose={() => setAddPetOpen(false)}
        onSaved={(newPet) => setSelectedPetId(newPet.id)}
      />

      {lightboxUrl &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t('vault.attachmentPreviewAria')}
            className="motion-backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
            onClick={() => setLightboxUrl(null)}
          >
            <button
              type="button"
              onClick={() => setLightboxUrl(null)}
              aria-label={t('common.close')}
              className="motion-press absolute right-4 top-4 rounded-full bg-white/15 p-2 text-white hover:bg-white/25 cursor-pointer"
            >
              <X className="h-6 w-6" />
            </button>
            <img
              src={lightboxUrl}
              alt={t('vault.documentPhotoAlt')}
              className="motion-modal-enter max-h-[85dvh] max-w-[92vw] rounded-xl object-contain"
              onClick={(e) => e.stopPropagation()}
            />
          </div>,
          document.body,
        )}
    </AppShell>
  )
}
