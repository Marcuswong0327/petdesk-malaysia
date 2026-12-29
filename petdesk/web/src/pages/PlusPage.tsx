import { useState } from 'react'
import {
  AlertCircle,
  BellRing,
  Check,
  CheckCircle2,
  Clock,
  Images,
  MessageCircle,
  PawPrint,
  QrCode,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Users,
  Wallet,
} from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { api, type BillingInterval } from '../lib/api'
import { useLanguage } from '../contexts/LanguageContext'
import { AppShell } from '../components/Layout/AppShell'
import { DuitNowCheckoutSheet } from '../components/Billing/DuitNowCheckoutSheet'

function formatDate(iso: string, language: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  const locale = language === 'zh' ? 'zh-CN' : language === 'ms' ? 'ms-MY' : 'en-MY'
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

export function PlusPage() {
  const { language, t } = useLanguage()
  const [selectedInterval, setSelectedInterval] = useState<BillingInterval>('YEARLY')
  const [qrSheetOpen, setQrSheetOpen] = useState(false)

  const billingQuery = useQuery({
    queryKey: ['billing', 'me'],
    queryFn: () => api.getBillingSummary(),
    staleTime: 15_000,
  })

  const subscription = billingQuery.data?.subscription
  const isPlus = Boolean(subscription?.isPlus)
  const paymentRequests = billingQuery.data?.paymentRequests ?? []
  const pendingRequest = paymentRequests.find((r) => r.status === 'PENDING') ?? null
  const latestRejected =
    !pendingRequest && !isPlus && paymentRequests[0]?.status === 'REJECTED'
      ? paymentRequests[0]
      : null

  const ctaLabel = isPlus
    ? selectedInterval === 'YEARLY'
      ? t('plus.ctaDuitNowExtendYearly')
      : t('plus.ctaDuitNowExtendMonthly')
    : selectedInterval === 'YEARLY'
      ? t('plus.ctaDuitNowYearly')
      : t('plus.ctaDuitNowMonthly')

  const featureRows = [
    {
      icon: Users,
      iconTone: 'text-teal-600 dark:text-teal-300 bg-teal-50 dark:bg-teal-500/15',
      title: t('plus.feature.coParentTitle'),
      free: t('plus.feature.coParentFree'),
      plus: t('plus.feature.coParentPlus'),
    },
    {
      icon: Stethoscope,
      iconTone: 'text-sky-600 dark:text-sky-300 bg-sky-50 dark:bg-sky-500/15',
      title: t('plus.feature.vetTitle'),
      free: t('plus.feature.vetFree'),
      plus: t('plus.feature.vetPlus'),
    },
    {
      icon: PawPrint,
      iconTone: 'text-orange-600 dark:text-orange-300 bg-orange-50 dark:bg-orange-500/15',
      title: t('plus.feature.multiPetTitle'),
      free: t('plus.feature.multiPetFree'),
      plus: t('plus.feature.multiPetPlus'),
    },
    {
      icon: Wallet,
      iconTone: 'text-amber-600 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/15',
      title: t('plus.feature.spendTitle'),
      free: t('plus.feature.spendFree'),
      plus: t('plus.feature.spendPlus'),
    },
    {
      icon: MessageCircle,
      iconTone: 'text-indigo-600 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-500/15',
      title: t('plus.feature.dmTitle'),
      free: t('plus.feature.dmFree'),
      plus: t('plus.feature.dmPlus'),
    },
    {
      icon: Images,
      iconTone: 'text-pink-600 dark:text-pink-300 bg-pink-50 dark:bg-pink-500/15',
      title: t('plus.feature.galleryTitle'),
      free: t('plus.feature.galleryFree'),
      plus: t('plus.feature.galleryPlus'),
    },
  ]

  return (
    <AppShell>
      <div className="space-y-4 pb-6">
        {/* Hero Header */}
        <section className="overflow-hidden rounded-3xl border border-amber-200/80 bg-gradient-to-br from-[#FFF6E8] via-[#FFEBD0] to-[#FFE0B5] p-5 shadow-xs dark:border-amber-500/25 dark:from-[#2C2117] dark:via-[#261D15] dark:to-[#1F1812]">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h1 className="flex items-center gap-2 font-heading text-2xl font-extrabold text-[var(--color-text)]">
                <Sparkles className="h-5 w-5 text-[var(--color-primary)]" />
                {t('plus.heroTitle')}
              </h1>
              <p className="mt-1 max-w-md text-xs leading-relaxed text-[var(--color-text-soft)]">
                {t('plus.heroSubtitle')}
              </p>
            </div>
          </div>

          {subscription?.isPlus && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/90 px-4 py-3 dark:border-emerald-500/30 dark:bg-emerald-500/15">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-300" />
                <div>
                  <p className="font-heading text-sm font-extrabold text-emerald-950 dark:text-emerald-200">
                    {t('plus.activeTitle')}
                  </p>
                  <p className="text-xs text-emerald-800 dark:text-emerald-300/90">
                    {subscription.expiresAt
                      ? t('plus.activeUntil', {
                          date: formatDate(subscription.expiresAt, language),
                          days: subscription.daysRemaining ?? 0,
                        })
                      : t('plus.activeLifetime')}
                  </p>
                </div>
              </div>
              {subscription.interval && (
                <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-extrabold text-[#ffffff]">
                  {subscription.interval === 'YEARLY'
                    ? t('plus.intervalYearly')
                    : t('plus.intervalMonthly')}
                </span>
              )}
            </div>
          )}

          {pendingRequest && (
            <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 dark:border-amber-500/30 dark:bg-amber-500/15">
              <div className="flex items-center gap-2.5 min-w-0">
                <Clock className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-300" />
                <div className="min-w-0">
                  <p className="font-heading text-sm font-extrabold text-amber-950 dark:text-amber-200">
                    {t('plus.pendingReviewTitle')}
                  </p>
                  <p className="text-xs text-amber-800 dark:text-amber-200/90">
                    {pendingRequest.interval === 'YEARLY'
                      ? `${t('plus.yearlyName')} (RM 79)`
                      : `${t('plus.monthlyName')} (RM 9.90)`}
                  </p>
                </div>
              </div>
              <a
                href={pendingRequest.receiptUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 overflow-hidden rounded-xl border border-amber-200 bg-[#ffffff] dark:border-amber-500/30"
              >
                <img
                  src={pendingRequest.receiptUrl}
                  alt={t('plus.receiptAlt')}
                  className="h-11 w-11 object-cover"
                />
              </a>
            </div>
          )}

          {latestRejected && (
            <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50/90 px-4 py-3 dark:border-red-500/30 dark:bg-red-500/15">
              <AlertCircle className="mt-0.5 h-4.5 w-4.5 shrink-0 text-red-600 dark:text-red-300" />
              <div className="min-w-0">
                <p className="font-heading text-sm font-extrabold text-red-900 dark:text-red-200">
                  {t('plus.rejectedReviewTitle')}
                </p>
                <p className="text-xs text-red-700 dark:text-red-200/90">
                  {latestRejected.adminNote || t('plus.rejectedReviewBody')}
                </p>
              </div>
            </div>
          )}
        </section>

        {/* Plan Selector: Yearly vs Monthly */}
        <section className="petdesk-card p-4 sm:p-5">
          <p className="font-heading text-sm font-extrabold text-[var(--color-text)]">
            {t('plus.choosePlanHeading')}
          </p>

          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {/* Yearly Card */}
            <button
              type="button"
              onClick={() => setSelectedInterval('YEARLY')}
              className={`motion-press relative flex flex-col justify-between rounded-2xl border-2 p-4 text-left transition cursor-pointer ${
                selectedInterval === 'YEARLY'
                  ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)]/50 shadow-xs'
                  : 'border-[var(--color-divider)] bg-[var(--color-surface)] hover:border-[var(--color-border)]'
              }`}
            >
              <span className="absolute -top-2.5 right-3 rounded-full bg-gradient-to-r from-[#F5842B] to-[#E56817] px-2.5 py-0.5 text-[10px] font-extrabold text-[#ffffff] shadow-2xs">
                {t('plus.saveBadge')}
              </span>
              <div>
                <p className="font-heading text-sm font-extrabold text-[var(--color-text)]">
                  {t('plus.yearlyName')}
                </p>
                <div className="mt-1.5 flex items-baseline gap-1">
                  <span className="font-heading text-2xl font-extrabold text-[var(--color-text)]">
                    RM 79
                  </span>
                  <span className="text-xs font-semibold text-[var(--color-text-muted)]">
                    {t('plus.perYear')}
                  </span>
                </div>
                <p className="mt-1 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                  {t('plus.yearlyBreakdown')}
                </p>
              </div>
              <p className="mt-2.5 text-[11px] text-[var(--color-text-muted)]">
                {t('plus.yearlyPassNote')}
              </p>
            </button>

            {/* Monthly Card */}
            <button
              type="button"
              onClick={() => setSelectedInterval('MONTHLY')}
              className={`motion-press flex flex-col justify-between rounded-2xl border-2 p-4 text-left transition cursor-pointer ${
                selectedInterval === 'MONTHLY'
                  ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)]/50 shadow-xs'
                  : 'border-[var(--color-divider)] bg-[var(--color-surface)] hover:border-[var(--color-border)]'
              }`}
            >
              <div>
                <p className="font-heading text-sm font-extrabold text-[var(--color-text)]">
                  {t('plus.monthlyName')}
                </p>
                <div className="mt-1.5 flex items-baseline gap-1">
                  <span className="font-heading text-2xl font-extrabold text-[var(--color-text)]">
                    RM 9.90
                  </span>
                  <span className="text-xs font-semibold text-[var(--color-text-muted)]">
                    {t('plus.perMonth')}
                  </span>
                </div>
                <p className="mt-1 text-xs font-medium text-[var(--color-text-soft)]">
                  {t('plus.monthlyBreakdown')}
                </p>
              </div>
              <p className="mt-2.5 text-[11px] text-[var(--color-text-muted)]">
                {t('plus.monthlyPassNote')}
              </p>
            </button>
          </div>

          {/* DuitNow QR Checkout CTA */}
          <button
            type="button"
            onClick={() => setQrSheetOpen(true)}
            className="petdesk-pill motion-press mt-4 flex w-full items-center justify-center gap-2 bg-gradient-to-r from-[#F5842B] to-[#E56817] px-5 py-3.5 text-sm font-extrabold text-[#ffffff] shadow-sm transition hover:brightness-105 cursor-pointer"
          >
            <QrCode className="h-4.5 w-4.5 shrink-0" />
            <span>{ctaLabel}</span>
          </button>

          <p className="mt-2.5 text-center text-xs font-medium text-[var(--color-text-soft)]">
            {t('plus.whatsappPaymentNote')}
          </p>

          {/* Reassurance Row */}
          <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[11px] font-medium text-[var(--color-text-muted)]">
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              {t('plus.noAutoChargeNote')}
            </span>
            <span className="inline-flex items-center gap-1">
              <BellRing className="h-3.5 w-3.5 text-[var(--color-primary)]" />
              {t('plus.expiryReminderNote')}
            </span>
          </div>
        </section>

        {/* All 6 Features Comparison */}
        <section className="petdesk-card p-4 sm:p-5">
          <h2 className="font-heading text-base font-extrabold text-[var(--color-text)]">
            {t('plus.comparisonHeading')}
          </h2>

          <div className="mt-3.5 divide-y divide-[var(--color-divider)]">
            {featureRows.map((row) => {
              const Icon = row.icon
              return (
                <div
                  key={row.title}
                  className="flex items-start gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <span
                    className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl ${row.iconTone}`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-heading text-sm font-extrabold text-[var(--color-text)]">
                      {row.title}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                      <span className="rounded-full bg-[var(--color-cream-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--color-text-muted)]">
                        {t('plus.freePrefix')}: {row.free}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">
                        <Check className="h-3 w-3 shrink-0" />
                        {row.plus}
                      </span>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      </div>

      <DuitNowCheckoutSheet
        open={qrSheetOpen}
        interval={selectedInterval}
        isRenewal={isPlus}
        whatsappPhone={billingQuery.data?.catalog.whatsappPhone}
        onClose={() => setQrSheetOpen(false)}
      />
    </AppShell>
  )
}
