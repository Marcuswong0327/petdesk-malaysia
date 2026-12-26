import { useParams } from 'react-router-dom'
import { AlertCircle, Loader2, PawPrint, Printer } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { api } from '../lib/api'
import { useLanguage } from '../contexts/LanguageContext'
import { VetSummaryReport } from '../components/Pets/VetSummaryReport'

function formatExpiry(iso: string, language: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const locale = language === 'zh' ? 'zh-CN' : language === 'ms' ? 'ms-MY' : 'en-MY'
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

export function PublicVetSummaryPage() {
  const { token } = useParams<{ token: string }>()
  const { language, t } = useLanguage()

  const publicQuery = useQuery({
    queryKey: ['public-vet-summary', token],
    queryFn: () => api.getPublicVetSummary(token ?? ''),
    enabled: Boolean(token?.trim()),
    retry: false,
    staleTime: 60_000,
  })

  return (
    <div className="min-h-dvh bg-[var(--color-bg)] px-3 py-4 sm:px-6 sm:py-6">
      {/* Standalone Public Header (hidden in PDF print) */}
      <div className="print-hidden mx-auto mb-4 flex max-w-3xl flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--color-divider)] bg-[var(--color-surface)] px-4 py-3 shadow-2xs">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--color-primary)] text-white">
            <PawPrint className="h-4 w-4" />
          </span>
          <div>
            <p className="font-heading text-sm font-extrabold text-[var(--color-text)]">
              PetDesk
            </p>
            {publicQuery.data && (
              <p className="text-[10px] font-semibold text-[var(--color-text-muted)]">
                {t('vet.publicLinkValidUntil', {
                  date: formatExpiry(publicQuery.data.shareMeta.expiresAt, language),
                })}
              </p>
            )}
          </div>
        </div>

        {publicQuery.data && (
          <button
            type="button"
            onClick={() => window.print()}
            className="motion-press petdesk-pill inline-flex items-center gap-1.5 bg-[var(--color-primary)] px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-[var(--color-primary-hover)] cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" />
            {t('vet.exportPdf')}
          </button>
        )}
      </div>

      {publicQuery.isLoading ? (
        <div className="flex flex-col items-center justify-center py-20">
          <Loader2 className="h-7 w-7 animate-spin text-[var(--color-primary)]" />
          <p className="mt-3 text-xs font-semibold text-[var(--color-text-muted)]">
            {t('vet.loadingSummary')}
          </p>
        </div>
      ) : publicQuery.isError || !publicQuery.data ? (
        <div className="mx-auto mt-10 max-w-md rounded-3xl border border-[var(--color-divider)] bg-[var(--color-surface)] p-7 text-center shadow-xs">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300">
            <AlertCircle className="h-6 w-6" />
          </div>
          <h1 className="mt-3 font-heading text-lg font-extrabold text-[var(--color-text)]">
            {t('vet.publicLinkUnavailableTitle')}
          </h1>
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-text-muted)]">
            {publicQuery.error instanceof Error
              ? publicQuery.error.message
              : t('vet.publicLinkUnavailableBody')}
          </p>
        </div>
      ) : (
        <VetSummaryReport
          summary={publicQuery.data.summary}
          shareLabel={publicQuery.data.shareMeta.label}
        />
      )}
    </div>
  )
}
