import { useState } from 'react'
import { createPortal } from 'react-dom'
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  PawPrint,
  Repeat,
  Stethoscope,
  X,
} from 'lucide-react'
import type { VetSummaryDocument } from '../../lib/api'
import {
  getLocalizedCareCategoryLabel,
  getLocalizedReminderCategoryLabel,
  getLocalizedRepeatIntervalLabel,
  getLocalizedSpeciesLabel,
} from '../../i18n'
import { useLanguage } from '../../contexts/LanguageContext'
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock'
import { hasCustomPetAvatar } from '../../lib/mochiAvatar'
import { PetAvatar } from './PetAvatar'

interface VetSummaryReportProps {
  summary: VetSummaryDocument
  shareLabel?: string | null
}

function getLocaleTag(language: string): string {
  if (language === 'zh') return 'zh-CN'
  if (language === 'ms') return 'ms-MY'
  return 'en-MY'
}

function formatDateShort(iso: string, language: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(getLocaleTag(language), {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

function formatDateTime(iso: string, language: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(getLocaleTag(language), {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date)
}

function formatPetAge(birthdateStr: string | null, language: string): string | null {
  if (!birthdateStr) return null
  const birth = new Date(`${birthdateStr}T00:00:00`)
  if (Number.isNaN(birth.getTime())) return null
  const now = new Date()
  let months =
    (now.getFullYear() - birth.getFullYear()) * 12 + (now.getMonth() - birth.getMonth())
  if (now.getDate() < birth.getDate()) months -= 1
  if (months < 0) return null
  const years = Math.floor(months / 12)
  const remMonths = months % 12
  if (language === 'zh') {
    if (years === 0) return `${Math.max(1, remMonths)} 个月`
    return remMonths > 0 ? `${years} 岁 ${remMonths} 个月` : `${years} 岁`
  }
  if (language === 'ms') {
    if (years === 0) return `${Math.max(1, remMonths)} bln`
    return remMonths > 0 ? `${years} thn ${remMonths} bln` : `${years} thn`
  }
  if (years === 0) return `${Math.max(1, remMonths)} mo`
  return remMonths > 0 ? `${years}y ${remMonths}m` : `${years}y`
}

export function VetSummaryReport({ summary, shareLabel }: VetSummaryReportProps) {
  const { language, t } = useLanguage()
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null)
  useBodyScrollLock(Boolean(lightboxUrl))

  const ageLabel = formatPetAge(summary.pet.birthdate, language)
  const hasCustom = hasCustomPetAvatar(summary.pet.avatarUrl)

  return (
    <article className="vet-print-doc mx-auto max-w-3xl space-y-5 rounded-3xl border border-[var(--color-divider)] bg-[var(--color-surface)] p-5 shadow-xs sm:p-7">
      {/* Header Banner */}
      <header className="vet-print-avoid-break flex flex-col gap-4 border-b border-[var(--color-divider)] pb-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-4">
          <PetAvatar
            pet={summary.pet}
            size="xl"
            shape="squircle"
            fallback="emoji"
            ring={hasCustom}
          />
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-extrabold text-teal-800 dark:bg-teal-500/15 dark:text-teal-300">
              <Stethoscope className="h-3.5 w-3.5" />
              <span>{t('vet.reportBadge')}</span>
            </div>
            <h1 className="mt-1.5 font-heading text-2xl font-extrabold text-[var(--color-text)]">
              {summary.pet.name}
            </h1>
            <p className="mt-0.5 text-sm font-semibold text-[var(--color-text-soft)]">
              {getLocalizedSpeciesLabel(language, summary.pet.species)}
              {summary.pet.breed ? ` · ${summary.pet.breed}` : ''}
              {ageLabel ? ` · ${ageLabel}` : ''}
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--color-text-muted)]">
              <span>{t('vet.ownerLabel', { name: summary.pet.ownerName })}</span>
              {summary.pet.birthdate && (
                <span>{t('vet.dobLabel', { date: formatDateShort(summary.pet.birthdate, language) })}</span>
              )}
              {shareLabel && (
                <span className="rounded-full bg-[var(--color-cream-soft)] px-2 py-0.5 font-semibold text-[var(--color-text-soft)]">
                  {shareLabel}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="shrink-0 rounded-2xl border border-[var(--color-divider)] bg-[var(--color-cream-soft)] px-3.5 py-2.5 text-xs">
          <p className="font-bold text-[var(--color-text)]">
            {t('vet.rangeWindow', { days: summary.rangeDays })}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--color-text-muted)]">
            {formatDateShort(summary.fromDate, language)} – {formatDateShort(summary.toDate, language)}
          </p>
          <p className="mt-1 text-[10px] text-[var(--color-text-muted)]">
            {t('vet.generatedOn', { date: formatDateTime(summary.generatedAt, language) })}
          </p>
        </div>
      </header>

      {/* At-a-Glance Clinical Stats */}
      <section className="vet-print-avoid-break grid grid-cols-3 gap-2.5 sm:gap-3">
        <div className="rounded-2xl border border-[var(--color-divider)] bg-[var(--color-cream-soft)] p-3.5 text-center">
          <p className="font-heading text-xl font-extrabold text-[var(--color-text)]">
            {summary.stats.totalLogs}
          </p>
          <p className="mt-0.5 text-[11px] font-bold text-[var(--color-text-soft)]">
            {t('vet.statLogs')}
          </p>
        </div>

        <div
          className={`rounded-2xl border p-3.5 text-center ${
            summary.stats.symptomCount > 0
              ? 'border-amber-200 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-500/15'
              : 'border-[var(--color-divider)] bg-[var(--color-cream-soft)]'
          }`}
        >
          <p
            className={`font-heading text-xl font-extrabold ${
              summary.stats.symptomCount > 0
                ? 'text-amber-700 dark:text-amber-300'
                : 'text-[var(--color-text)]'
            }`}
          >
            {summary.stats.symptomCount}
          </p>
          <p
            className={`mt-0.5 text-[11px] font-bold ${
              summary.stats.symptomCount > 0
                ? 'text-amber-800 dark:text-amber-200'
                : 'text-[var(--color-text-soft)]'
            }`}
          >
            {t('vet.statSymptoms')}
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--color-divider)] bg-[var(--color-cream-soft)] p-3.5 text-center">
          <p className="font-heading text-xl font-extrabold text-[var(--color-secondary-hover)]">
            {summary.stats.upcomingRemindersCount}
          </p>
          <p className="mt-0.5 text-[11px] font-bold text-[var(--color-text-soft)]">
            {t('vet.statUpcoming')}
          </p>
        </div>
      </section>

      {/* Activity Breakdown Pills */}
      {summary.categoryBreakdown.length > 0 && (
        <section className="vet-print-avoid-break">
          <h2 className="text-xs font-extrabold uppercase tracking-wide text-[var(--color-text-muted)]">
            {t('vet.activityOverview')}
          </h2>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {summary.categoryBreakdown.map((item) => (
              <span
                key={`${item.categoryKey}-${item.categoryLabel}`}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${
                  item.isSymptom
                    ? 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-200'
                    : 'border-[var(--color-divider)] bg-[var(--color-cream-soft)] text-[var(--color-text)]'
                }`}
              >
                {item.isSymptom && <AlertTriangle className="h-3 w-3 text-amber-600 dark:text-amber-300" />}
                <span>
                  {getLocalizedCareCategoryLabel(language, item.categoryKey, item.categoryLabel)}
                </span>
                <span className="rounded-full bg-[var(--color-surface)] px-1.5 text-[10px] font-extrabold text-[var(--color-text-soft)]">
                  ×{item.count}
                </span>
              </span>
            ))}
          </div>
        </section>
      )}

      {/* Section 1: Upcoming Care & Meds / Vaccines */}
      <section className="space-y-2.5 border-t border-[var(--color-divider)] pt-4">
        <div className="flex items-center gap-2">
          <Calendar className="h-4 w-4 text-[var(--color-secondary-hover)]" />
          <h2 className="font-heading text-sm font-extrabold text-[var(--color-text)]">
            {t('vet.upcomingHeading', { count: summary.upcomingReminders.length })}
          </h2>
        </div>

        {summary.upcomingReminders.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-[var(--color-border)] px-4 py-3 text-xs text-[var(--color-text-muted)]">
            {t('vet.noUpcoming')}
          </p>
        ) : (
          <div className="space-y-2">
            {summary.upcomingReminders.map((rem) => (
              <div
                key={rem.id}
                className="vet-print-avoid-break flex flex-wrap items-start justify-between gap-2 rounded-2xl border border-[var(--color-divider)] bg-[var(--color-cream-soft)] px-4 py-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-[var(--color-surface)] px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-[var(--color-primary)]">
                      {getLocalizedReminderCategoryLabel(language, rem.category)}
                    </span>
                    <p className="text-sm font-bold text-[var(--color-text)]">{rem.title}</p>
                    {rem.scheduleType === 'REPEATING' && rem.repeatInterval && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-secondary-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--color-secondary-hover)]">
                        <Repeat className="h-3 w-3" />
                        {getLocalizedRepeatIntervalLabel(language, rem.repeatInterval)}
                      </span>
                    )}
                  </div>
                  {rem.note && (
                    <p className="mt-1 text-xs text-[var(--color-text-soft)]">{rem.note}</p>
                  )}
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-[var(--color-text-soft)]">
                  <Clock className="h-3.5 w-3.5 text-[var(--color-text-muted)]" />
                  {formatDateTime(rem.dueAt, language)}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Recently Completed Reminders */}
        {summary.completedReminders.length > 0 && (
          <div className="pt-2">
            <h3 className="mb-2 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-[var(--color-text-muted)]">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>{t('vet.completedHeading', { count: summary.completedReminders.length })}</span>
            </h3>
            <div className="space-y-1.5">
              {summary.completedReminders.map((rem) => (
                <div
                  key={rem.id}
                  className="vet-print-avoid-break flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--color-divider)] px-3.5 py-2 text-xs"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                      {getLocalizedReminderCategoryLabel(language, rem.category)}
                    </span>
                    <span className="font-bold text-[var(--color-text)]">{rem.title}</span>
                    {rem.note && (
                      <span className="text-[var(--color-text-muted)]">— {rem.note}</span>
                    )}
                  </div>
                  <span className="text-[11px] text-[var(--color-text-muted)]">
                    {t('vet.doneOn', {
                      date: formatDateShort(rem.completedAt ?? rem.dueAt, language),
                    })}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Section 2: Recent Care & Symptom Timeline */}
      <section className="space-y-2.5 border-t border-[var(--color-divider)] pt-4">
        <div className="flex items-center gap-2">
          <ClipboardList className="h-4 w-4 text-[var(--color-primary)]" />
          <h2 className="font-heading text-sm font-extrabold text-[var(--color-text)]">
            {t('vet.logsHeading', { count: summary.careLogs.length })}
          </h2>
        </div>

        {summary.careLogs.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-[var(--color-border)] px-4 py-4 text-center text-xs text-[var(--color-text-muted)]">
            {t('vet.noLogsInRange')}
          </p>
        ) : (
          <div className="space-y-2.5">
            {summary.careLogs.map((log) => {
              const label = getLocalizedCareCategoryLabel(
                language,
                log.categoryKey,
                log.categoryLabel,
              )
              return (
                <div
                  key={log.id}
                  className={`vet-print-avoid-break rounded-2xl border px-4 py-3 ${
                    log.isSymptom
                      ? 'border-amber-200 bg-amber-50/70 dark:border-amber-500/30 dark:bg-amber-500/10'
                      : 'border-[var(--color-divider)] bg-[var(--color-surface)]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
                          log.isSymptom
                            ? 'bg-amber-100 text-amber-900 dark:bg-amber-500/25 dark:text-amber-200'
                            : 'bg-[var(--color-cream-soft)] text-[var(--color-text)]'
                        }`}
                      >
                        {log.isSymptom && <AlertTriangle className="h-3 w-3" />}
                        {label}
                      </span>
                      {log.isSymptom && (
                        <span className="rounded-full border border-amber-300 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-amber-800 dark:border-amber-400/40 dark:text-amber-300">
                          {t('vet.symptomTag')}
                        </span>
                      )}
                      {log.loggedByName && summary.pet.careCircleCount > 1 && (
                        <span className="text-[11px] font-semibold text-[var(--color-text-muted)]">
                          {t('family.byMember', { name: log.loggedByName })}
                        </span>
                      )}
                    </div>

                    <span className="text-xs font-semibold text-[var(--color-text-muted)]">
                      {formatDateTime(log.loggedAt, language)}
                    </span>
                  </div>

                  {log.note && (
                    <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-[var(--color-text-soft)]">
                      {log.note}
                    </p>
                  )}

                  {log.images.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {log.images.map((img) => (
                        <button
                          key={img.id}
                          type="button"
                          onClick={() => setLightboxUrl(img.url)}
                          className="h-20 w-20 overflow-hidden rounded-xl border border-[var(--color-divider)] cursor-zoom-in"
                        >
                          <img
                            src={img.url}
                            alt={label}
                            className="h-full w-full object-cover"
                          />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </section>

      {/* Clinical Footer */}
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-divider)] pt-4 text-[11px] text-[var(--color-text-muted)]">
        <span className="inline-flex items-center gap-1.5 font-bold text-[var(--color-text-soft)]">
          <PawPrint className="h-3.5 w-3.5 text-[var(--color-primary)]" />
          PetDesk Health Summary
        </span>
        <span>{t('vet.footerDisclaimer')}</span>
      </footer>

      {lightboxUrl &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t('calendar.photoPreviewAria')}
            className="print-hidden motion-backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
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
              alt={t('calendar.photoAlt')}
              className="motion-modal-enter max-h-[85dvh] max-w-[92vw] rounded-xl object-contain"
              onClick={(e) => e.stopPropagation()}
            />
          </div>,
          document.body,
        )}
    </article>
  )
}
