import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import {
  AlertCircle,
  ArrowLeft,
  Link2,
  Loader2,
  Lock,
  Printer,
  Sparkles,
} from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { api, type VetSummaryRangeDays } from '../lib/api'
import { useLanguage } from '../contexts/LanguageContext'
import { useQuickAction } from '../contexts/QuickActionContext'
import { AppShell } from '../components/Layout/AppShell'
import { VetSummaryReport } from '../components/Pets/VetSummaryReport'
import { VetSummarySheet } from '../components/Pets/VetSummarySheet'

const RANGE_OPTIONS: readonly VetSummaryRangeDays[] = [14, 30, 90, 365]

function parseDaysParam(raw: string | null): VetSummaryRangeDays {
  const n = Number(raw)
  if (n === 14 || n === 30 || n === 90 || n === 365) return n
  return 14
}

export function VetSummaryPage() {
  const { petId } = useParams<{ petId: string }>()
  const [searchParams, setSearchParams] = useSearchParams()
  const { t } = useLanguage()
  const { pets } = useQuickAction()

  const rangeDays = parseDaysParam(searchParams.get('days'))
  const [includePhotos, setIncludePhotos] = useState(true)
  const [shareSheetOpen, setShareSheetOpen] = useState(false)
  const [plusPromptVisible, setPlusPromptVisible] = useState(false)

  const summaryQuery = useQuery({
    queryKey: ['vet-summary', petId, rangeDays, includePhotos],
    queryFn: () =>
      api.getPetVetSummary(petId!, {
        rangeDays,
        includePhotos,
      }),
    enabled: Boolean(petId),
    retry: false,
  })

  const petObj = pets.find((p) => p.id === petId) ?? null
  const quota = summaryQuery.data?.quota
  const maxFreeDays = quota?.freeMaxRangeDays ?? 14
  const effectiveMaxDays = quota?.effectiveMaxRangeDays ?? 14

  const handleSelectRange = (days: VetSummaryRangeDays) => {
    if (days > effectiveMaxDays) {
      setPlusPromptVisible(true)
      return
    }
    setPlusPromptVisible(false)
    setSearchParams({ days: String(days) }, { replace: true })
  }

  return (
    <AppShell>
      {/* Top Action Bar (hidden when exporting/printing PDF) */}
      <div className="print-hidden mx-auto mb-4 max-w-3xl space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            to="/calendar"
            className="motion-press petdesk-pill inline-flex items-center gap-1.5 border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-1.5 text-xs font-bold text-[var(--color-text)] hover:border-[var(--color-primary)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {t('common.back')}
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            {petObj && (
              <button
                type="button"
                onClick={() => setShareSheetOpen(true)}
                className="motion-press petdesk-pill inline-flex items-center gap-1.5 border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-2 text-xs font-bold text-[var(--color-text)] hover:border-[var(--color-secondary)] cursor-pointer"
              >
                <Link2 className="h-3.5 w-3.5 text-[var(--color-secondary-hover)]" />
                {t('vet.sharePublicLink')}
              </button>
            )}

            <button
              type="button"
              disabled={!summaryQuery.data}
              onClick={() => window.print()}
              className="motion-press petdesk-pill inline-flex items-center gap-1.5 bg-[var(--color-primary)] px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-[var(--color-primary-hover)] disabled:opacity-50 cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              {t('vet.exportPdf')}
            </button>
          </div>
        </div>

        {/* Range & Photo Filter Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--color-divider)] bg-[var(--color-surface)] px-3.5 py-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {RANGE_OPTIONS.map((days) => {
              const active = rangeDays === days
              const locked = days > effectiveMaxDays
              return (
                <button
                  key={days}
                  type="button"
                  onClick={() => handleSelectRange(days)}
                  className={`motion-press petdesk-pill inline-flex items-center gap-1 px-3 py-1 text-xs font-bold cursor-pointer ${
                    active
                      ? 'bg-[var(--color-primary)] text-white shadow-2xs'
                      : locked
                        ? 'border border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-200'
                        : 'bg-[var(--color-cream-soft)] text-[var(--color-text-soft)] hover:text-[var(--color-text)]'
                  }`}
                >
                  {locked && <Lock className="h-3 w-3" />}
                  <span>
                    {days === 365 ? t('vet.range1Year') : t('vet.rangeDays', { days })}
                  </span>
                </button>
              )
            })}
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-bold text-[var(--color-text-soft)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includePhotos}
              onChange={(e) => setIncludePhotos(e.target.checked)}
              className="h-4 w-4 rounded accent-[var(--color-primary)]"
            />
            {t('vet.includePhotos')}
          </label>
        </div>

        {plusPromptVisible && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 dark:border-amber-500/30 dark:bg-amber-500/15">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" />
            <div className="flex-1">
              <p className="font-heading text-xs font-extrabold text-amber-900 dark:text-amber-200">
                {t('vet.plusRangeTitle')}
              </p>
              <p className="mt-0.5 text-xs text-amber-800 dark:text-amber-200/90">
                {t('vet.plusRangeBody', { days: maxFreeDays })}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Report Body */}
      {summaryQuery.isLoading ? (
        <div className="flex flex-col items-center justify-center py-16">
          <Loader2 className="h-7 w-7 animate-spin text-[var(--color-primary)]" />
          <p className="mt-3 text-xs font-semibold text-[var(--color-text-muted)]">
            {t('vet.loadingSummary')}
          </p>
        </div>
      ) : summaryQuery.isError || !summaryQuery.data ? (
        <div className="mx-auto max-w-md rounded-3xl border border-red-200 bg-red-50 p-6 text-center dark:border-red-500/30 dark:bg-red-500/15">
          <AlertCircle className="mx-auto h-7 w-7 text-red-600 dark:text-red-300" />
          <p className="mt-2 font-heading text-sm font-extrabold text-red-700 dark:text-red-200">
            {summaryQuery.error instanceof Error
              ? summaryQuery.error.message
              : t('vet.loadFailed')}
          </p>
        </div>
      ) : (
        <VetSummaryReport summary={summaryQuery.data.summary} />
      )}

      {petObj && (
        <VetSummarySheet
          open={shareSheetOpen}
          pet={petObj}
          onClose={() => setShareSheetOpen(false)}
        />
      )}
    </AppShell>
  )
}
