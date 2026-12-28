import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  BellRing,
  Check,
  CheckCircle2,
  CreditCard,
  Images,
  Landmark,
  Loader2,
  MessageCircle,
  PawPrint,
  QrCode,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Users,
  Wallet,
} from 'lucide-react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  api,
  type BillingInterval,
  type HitPayPaymentMethod,
} from '../lib/api'
import { useLanguage } from '../contexts/LanguageContext'
import { useToast } from '../contexts/ToastContext'
import { patchAuthMe } from '../lib/optimisticCache'
import { AppShell } from '../components/Layout/AppShell'

const METHOD_META: Record<
  HitPayPaymentMethod,
  { labelKey: 'plus.method.duitnow' | 'plus.method.touch_n_go' | 'plus.method.grabpay_direct' | 'plus.method.shopeepay' | 'plus.method.fpx' | 'plus.method.card'; icon: typeof QrCode }
> = {
  duitnow: { labelKey: 'plus.method.duitnow', icon: QrCode },
  touch_n_go: { labelKey: 'plus.method.touch_n_go', icon: Wallet },
  grabpay_direct: { labelKey: 'plus.method.grabpay_direct', icon: Wallet },
  shopeepay: { labelKey: 'plus.method.shopeepay', icon: Wallet },
  fpx: { labelKey: 'plus.method.fpx', icon: Landmark },
  card: { labelKey: 'plus.method.card', icon: CreditCard },
}

function formatRm(cents: number): string {
  const value = cents / 100
  return `RM ${value.toLocaleString('en-MY', {
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`
}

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
  const { showToast } = useToast()
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()
  const [selectedInterval, setSelectedInterval] = useState<BillingInterval>('YEARLY')
  const [pendingDevOrderId, setPendingDevOrderId] = useState<string | null>(null)
  const [pendingDevMethods, setPendingDevMethods] = useState<HitPayPaymentMethod[]>([])

  const returningOrderId = searchParams.get('order')?.trim() || null

  const invalidateAllPlanQueries = () => {
    void queryClient.invalidateQueries({ queryKey: ['billing', 'me'] })
    void queryClient.invalidateQueries({ queryKey: ['auth', 'me'] })
    void queryClient.invalidateQueries({ queryKey: ['pets'] })
    void queryClient.invalidateQueries({ queryKey: ['vault-expenses'] })
    void queryClient.invalidateQueries({ queryKey: ['vet-summary'] })
    void queryClient.invalidateQueries({ queryKey: ['gallery'] })
    void queryClient.invalidateQueries({ queryKey: ['dm-quota'] })
    void queryClient.invalidateQueries({ queryKey: ['care-log-types'] })
  }

  const billingQuery = useQuery({
    queryKey: ['billing', 'me'],
    queryFn: () => api.getBillingSummary(),
    staleTime: 15_000,
  })

  // Server-side HitPay return verification via TanStack Query (AGENTS.md Section 4.5 — no useEffect fetch)
  const verifyReturnQuery = useQuery({
    queryKey: ['billing', 'verify-return', returningOrderId],
    queryFn: async () => {
      const res = await api.verifyBillingOrder(returningOrderId!)
      if (res.paid) {
        patchAuthMe(queryClient, (me) => ({
          ...me,
          plan: res.subscription.plan,
          planInterval: res.subscription.interval,
          planExpiresAt: res.subscription.expiresAt,
        }))
        invalidateAllPlanQueries()
        showToast({ message: t('plus.activatedToast'), tone: 'success' })
        setSearchParams({}, { replace: true })
      }
      return res
    },
    enabled: Boolean(returningOrderId),
    retry: 1,
    staleTime: Infinity,
  })

  const checkoutMutation = useMutation({
    mutationFn: (interval: BillingInterval) => api.createPlusCheckout(interval),
    onSuccess: (res) => {
      if (res.checkoutUrl) {
        window.location.assign(res.checkoutUrl)
        return
      }
      if (res.devMode) {
        setPendingDevOrderId(res.order.id)
        setPendingDevMethods(res.paymentMethods)
        return
      }
      showToast(t('plus.checkoutUnavailable'))
    },
    onError: (err) => {
      showToast(err instanceof Error ? err.message : t('plus.checkoutFailed'))
    },
  })

  const devCompleteMutation = useMutation({
    mutationFn: ({ orderId, method }: { orderId: string; method: HitPayPaymentMethod }) =>
      api.devCompleteBillingOrder(orderId, method),
    onSuccess: (res) => {
      setPendingDevOrderId(null)
      setPendingDevMethods([])
      patchAuthMe(queryClient, (me) => ({
        ...me,
        plan: res.subscription.plan,
        planInterval: res.subscription.interval,
        planExpiresAt: res.subscription.expiresAt,
      }))
      invalidateAllPlanQueries()
      showToast({ message: t('plus.activatedToast'), tone: 'success' })
    },
    onError: (err) => {
      showToast(err instanceof Error ? err.message : t('plus.checkoutFailed'))
    },
  })

  const summary = billingQuery.data
  const subscription = summary?.subscription
  const catalog = summary?.catalog
  const activePlanInfo = catalog?.plans[selectedInterval]
  const methodsForPlan: HitPayPaymentMethod[] = activePlanInfo?.paymentMethods ??
    (selectedInterval === 'YEARLY'
      ? ['duitnow', 'touch_n_go', 'grabpay_direct', 'shopeepay', 'fpx', 'card']
      : ['duitnow', 'touch_n_go', 'grabpay_direct', 'shopeepay'])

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
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ffffff] px-3 py-1 text-[11px] font-extrabold text-[#E56817] shadow-2xs dark:bg-amber-500/20 dark:text-amber-300">
                <Sparkles className="h-3.5 w-3.5" />
                {t('plus.badge')}
              </span>
              <h1 className="mt-2.5 font-heading text-2xl font-extrabold text-[var(--color-text)]">
                {t('plus.heroTitle')}
              </h1>
              <p className="mt-1 max-w-md text-xs leading-relaxed text-[var(--color-text-soft)]">
                {t('plus.heroSubtitle')}
              </p>
            </div>
          </div>

          {/* Active Membership Pill when Plus is Active */}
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
                <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-extrabold text-white">
                  {subscription.interval === 'YEARLY'
                    ? t('plus.intervalYearly')
                    : t('plus.intervalMonthly')}
                </span>
              )}
            </div>
          )}

          {/* HitPay Return Verifying Notice */}
          {returningOrderId && verifyReturnQuery.isFetching && (
            <div className="mt-3 flex items-center gap-2 rounded-2xl bg-[var(--color-surface)] px-4 py-3 text-xs font-semibold text-[var(--color-text)]">
              <Loader2 className="h-4 w-4 animate-spin text-[var(--color-primary)]" />
              <span>{t('plus.verifyingPayment')}</span>
            </div>
          )}

          {returningOrderId &&
            !verifyReturnQuery.isFetching &&
            verifyReturnQuery.data &&
            !verifyReturnQuery.data.paid && (
              <div className="mt-3 flex items-center justify-between gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-200">
                <span>{t('plus.paymentPendingHint')}</span>
                <button
                  type="button"
                  onClick={() => void verifyReturnQuery.refetch()}
                  className="motion-press petdesk-pill shrink-0 bg-amber-600 px-3 py-1 text-[11px] font-bold text-white cursor-pointer"
                >
                  {t('plus.recheckStatus')}
                </button>
              </div>
            )}
        </section>

        {/* Plan Selector: Yearly (Recommended) vs Monthly */}
        <section className="petdesk-card p-4 sm:p-5">
          <p className="text-xs font-extrabold uppercase tracking-wide text-[var(--color-text-muted)]">
            {t('plus.choosePlanHeading')}
          </p>

          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {/* Yearly Card (Recommended) */}
            <button
              type="button"
              onClick={() => setSelectedInterval('YEARLY')}
              className={`motion-press relative flex flex-col justify-between rounded-2xl border-2 p-4 text-left transition cursor-pointer ${
                selectedInterval === 'YEARLY'
                  ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)]/50 shadow-xs'
                  : 'border-[var(--color-divider)] bg-[var(--color-surface)] hover:border-[var(--color-border)]'
              }`}
            >
              <span className="absolute -top-2.5 right-3 rounded-full bg-gradient-to-r from-[#F5842B] to-[#E56817] px-2.5 py-0.5 text-[10px] font-extrabold text-white shadow-2xs">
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

          {/* Dynamic Fee-Optimized Payment Methods for Selected Plan */}
          <div className="mt-4 rounded-2xl border border-[var(--color-divider)] bg-[var(--color-cream-soft)] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-extrabold uppercase tracking-wide text-[var(--color-text-muted)]">
                {t('plus.paymentMethodsLabel')}
              </p>
              <span className="text-[10px] font-bold text-[var(--color-text-muted)]">
                HitPay Malaysia · MYR
              </span>
            </div>

            <div className="mt-2 flex flex-wrap gap-1.5">
              {methodsForPlan.map((methodKey) => {
                const meta = METHOD_META[methodKey]
                if (!meta) return null
                const Icon = meta.icon
                return (
                  <span
                    key={methodKey}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1 text-[11px] font-bold text-[var(--color-text)]"
                  >
                    <Icon className="h-3.5 w-3.5 text-[var(--color-primary)]" />
                    {t(meta.labelKey)}
                  </span>
                )
              })}
            </div>

            {selectedInterval === 'MONTHLY' && (
              <p className="mt-2 text-[11px] text-[var(--color-text-muted)]">
                {t('plus.monthlyMethodsHint')}
              </p>
            )}
          </div>

          {/* Primary Checkout CTA */}
          <button
            type="button"
            disabled={checkoutMutation.isPending || billingQuery.isLoading}
            onClick={() => checkoutMutation.mutate(selectedInterval)}
            className="motion-press petdesk-pill mt-4 flex w-full items-center justify-center gap-2 bg-gradient-to-r from-[#F5842B] to-[#E56817] px-5 py-3.5 text-sm font-extrabold text-white shadow-sm hover:brightness-105 disabled:opacity-60 cursor-pointer"
          >
            {checkoutMutation.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            <span>
              {subscription?.isPlus
                ? selectedInterval === 'YEARLY'
                  ? t('plus.ctaExtendYearly')
                  : t('plus.ctaExtendMonthly')
                : selectedInterval === 'YEARLY'
                  ? t('plus.ctaYearly')
                  : t('plus.ctaMonthly')}
            </span>
          </button>

          {/* Local Dev Checkout Simulation Box (only when HITPAY_API_KEY is unset in non-prod) */}
          {pendingDevOrderId && catalog?.devSimulationAvailable && (
            <div className="motion-modal-enter mt-3 rounded-2xl border border-teal-200 bg-teal-50 p-3.5 dark:border-teal-500/30 dark:bg-teal-500/15">
              <p className="font-heading text-xs font-extrabold text-teal-900 dark:text-teal-200">
                {t('plus.devSimTitle')}
              </p>
              <p className="mt-0.5 text-[11px] text-teal-800 dark:text-teal-200/90">
                {t('plus.devSimBody')}
              </p>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {pendingDevMethods.map((method) => (
                  <button
                    key={method}
                    type="button"
                    disabled={devCompleteMutation.isPending}
                    onClick={() =>
                      devCompleteMutation.mutate({
                        orderId: pendingDevOrderId,
                        method,
                      })
                    }
                    className="motion-press petdesk-pill inline-flex items-center gap-1.5 bg-teal-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-teal-700 disabled:opacity-60 cursor-pointer"
                  >
                    {devCompleteMutation.isPending && (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    )}
                    <span>
                      {t('plus.devSimPayWith', {
                        method: t(METHOD_META[method]?.labelKey ?? 'plus.method.duitnow'),
                      })}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Reassurance Row (No auto-charge + 3-day expiry reminder) */}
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

        {/* All 6 Features Comparison (Spend only — no Health Records) */}
        <section className="petdesk-card p-4 sm:p-5">
          <h2 className="font-heading text-base font-extrabold text-[var(--color-text)]">
            {t('plus.comparisonHeading')}
          </h2>
          <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
            {t('plus.comparisonSubtitle')}
          </p>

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

        {/* Billing History */}
        {summary && summary.orders.length > 0 && (
          <section className="petdesk-card p-4 sm:p-5">
            <h2 className="font-heading text-sm font-extrabold text-[var(--color-text)]">
              {t('plus.historyHeading')}
            </h2>
            <div className="mt-3 space-y-2">
              {summary.orders.map((order) => (
                <div
                  key={order.id}
                  className="flex items-center justify-between gap-3 rounded-2xl bg-[var(--color-cream-soft)] px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-[var(--color-text)]">
                      {order.interval === 'YEARLY'
                        ? t('plus.yearlyName')
                        : t('plus.monthlyName')}
                      <span className="ml-1.5 font-extrabold text-[var(--color-primary)]">
                        {formatRm(order.amountCents)}
                      </span>
                    </p>
                    <p className="mt-0.5 text-[11px] text-[var(--color-text-muted)]">
                      {formatDate(order.paidAt ?? order.createdAt, language)}
                      {order.periodEndAt
                        ? ` · ${t('plus.validUntilShort', {
                            date: formatDate(order.periodEndAt, language),
                          })}`
                        : ''}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                      order.status === 'PAID'
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                        : order.status === 'FAILED'
                          ? 'bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-300'
                          : 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-200'
                    }`}
                  >
                    {order.status === 'PAID'
                      ? t('plus.statusPaid')
                      : order.status === 'FAILED'
                        ? t('plus.statusFailed')
                        : t('plus.statusPending')}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </AppShell>
  )
}
