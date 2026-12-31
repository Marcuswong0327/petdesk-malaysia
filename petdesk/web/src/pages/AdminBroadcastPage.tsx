import { useState, type ClipboardEvent, type FormEvent, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { Navigate } from 'react-router-dom'
import {
  AlertTriangle,
  BellRing,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Gift,
  Globe,
  Loader2,
  Mail,
  Megaphone,
  Plus,
  Send,
  Smartphone,
  Sparkles,
  Tag,
  Users,
  Wand2,
  X,
} from 'lucide-react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../contexts/AuthContext'
import {
  api,
  type BroadcastAudience,
  type BroadcastCategory,
  type BroadcastLocale,
  type BroadcastTranslations,
} from '../lib/api'
import {
  BROADCAST_DESTINATIONS,
  BROADCAST_TEMPLATES,
  getDestinationBadgeForUrl,
  MAX_BROADCAST_TEST_EMAILS,
  parseBroadcastEmailInput,
  type BroadcastTemplate,
  type BroadcastTemplatePhase,
} from '../lib/broadcastTemplates'
import { formatRelativeTime } from '../lib/time'
import { useBodyScrollLock } from '../hooks/useBodyScrollLock'
import { AppShell } from '../components/Layout/AppShell'

const CATEGORIES: Array<{
  value: BroadcastCategory
  label: string
  hint: string
}> = [
  { value: 'NEWS', label: 'News & Habit', hint: 'Care nudges, tips & community' },
  { value: 'GIFT', label: 'Free Gift', hint: 'Rewards, giveaways & samples' },
  { value: 'PROMO', label: 'Promotion', hint: 'Sales, codes & launches' },
  { value: 'DEAL', label: 'Partner Deal', hint: 'Vet, groomer & food offers' },
]

const AUDIENCES: Array<{
  value: BroadcastAudience
  label: string
  description: string
}> = [
  {
    value: 'TEST_SELF',
    label: 'Test on Myself First',
    description: 'Sends only to your own admin account & phone to preview before blasting.',
  },
  {
    value: 'TEST_GROUP',
    label: 'Beta / Specific Emails',
    description: 'Type or paste beta user emails below to send directly to those accounts (no admin access).',
  },
  {
    value: 'ALL_OPTED_IN',
    label: 'All Opted-In Pet Parents',
    description: 'Everyone who has Promotions, Gifts & Deals turned on.',
  },
  {
    value: 'INACTIVE_3D',
    label: 'Inactive 3+ Days',
    description: 'Win back pet parents who have not opened PetDesk in the last 3 days.',
  },
  {
    value: 'INACTIVE_7D',
    label: 'Inactive 7+ Days',
    description: 'Re-engage dormant pet parents inactive for a week or more.',
  },
]

const TEST_EMAILS_STORAGE_KEY = 'petdesk_broadcast_test_emails_v1'

function readStoredTestEmails(): string[] {
  try {
    const raw = localStorage.getItem(TEST_EMAILS_STORAGE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parseBroadcastEmailInput(
      parsed.filter((item): item is string => typeof item === 'string').join(','),
    ).validEmails
  } catch {
    return []
  }
}

function writeStoredTestEmails(emails: readonly string[]): void {
  try {
    if (emails.length === 0) {
      localStorage.removeItem(TEST_EMAILS_STORAGE_KEY)
    } else {
      localStorage.setItem(TEST_EMAILS_STORAGE_KEY, JSON.stringify(emails))
    }
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

const LOCALE_TABS: Array<{ value: BroadcastLocale; label: string; short: string }> = [
  { value: 'en', label: 'English (Default)', short: 'EN' },
  { value: 'zh', label: '中文', short: '中文' },
  { value: 'ms', label: 'Bahasa Melayu', short: 'BM' },
]

type LocalizedDraft = Record<BroadcastLocale, { title: string; body: string }>

const EMPTY_DRAFT: LocalizedDraft = {
  en: { title: '', body: '' },
  zh: { title: '', body: '' },
  ms: { title: '', body: '' },
}

function categoryBadgeStyle(category: BroadcastCategory): string {
  switch (category) {
    case 'GIFT':
      return 'bg-pink-100 text-pink-700 dark:bg-pink-500/20 dark:text-pink-300'
    case 'DEAL':
      return 'bg-teal-100 text-[var(--color-secondary-hover)] dark:bg-teal-500/20 dark:text-teal-300'
    case 'PROMO':
      return 'bg-amber-100 text-[var(--color-accent-dark)] dark:bg-amber-500/20 dark:text-amber-300'
    case 'NEWS':
    default:
      return 'bg-orange-100 text-[var(--color-primary)] dark:bg-orange-500/20 dark:text-orange-300'
  }
}

export function AdminBroadcastPage() {
  const { user } = useAuth()
  const queryClient = useQueryClient()

  const [templatePhase, setTemplatePhase] = useState<BroadcastTemplatePhase>('community')
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null)
  const [activeLocale, setActiveLocale] = useState<BroadcastLocale>('en')
  const [category, setCategory] = useState<BroadcastCategory>('NEWS')
  const [draft, setDraft] = useState<LocalizedDraft>(EMPTY_DRAFT)
  const [targetUrl, setTargetUrl] = useState('/calendar?action=quick-log')
  const [imageUrl, setImageUrl] = useState('')
  const [audience, setAudience] = useState<BroadcastAudience>('TEST_SELF')
  const [testEmails, setTestEmails] = useState<string[]>(() => readStoredTestEmails())
  const [emailInput, setEmailInput] = useState('')
  const [emailInputError, setEmailInputError] = useState<string | null>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  useBodyScrollLock(confirmOpen)
  const [successBanner, setSuccessBanner] = useState<string | null>(null)
  const [errorBanner, setErrorBanner] = useState<string | null>(null)

  // Derive live effective test email list (chips + any valid email currently typed in the input)
  const effectiveTestEmails =
    audience === 'TEST_GROUP'
      ? parseBroadcastEmailInput(emailInput, testEmails).validEmails
      : []

  const previewQuery = useQuery({
    queryKey: ['admin', 'broadcast-preview', audience, effectiveTestEmails.join(',')],
    queryFn: () =>
      api.getBroadcastAudiencePreview(
        audience,
        audience === 'TEST_GROUP' ? effectiveTestEmails : undefined,
      ),
    enabled: Boolean(user?.isAdmin),
  })

  const historyQuery = useQuery({
    queryKey: ['admin', 'broadcasts'],
    queryFn: () => api.getAdminBroadcasts(undefined, 20),
    enabled: Boolean(user?.isAdmin),
  })

  const buildTranslationsPayload = (): BroadcastTranslations | undefined => {
    const translations: BroadcastTranslations = {}
    const zhTitle = draft.zh.title.trim()
    const zhBody = draft.zh.body.trim()
    if (zhTitle && zhBody) {
      translations.zh = { title: zhTitle, body: zhBody }
    }
    const msTitle = draft.ms.title.trim()
    const msBody = draft.ms.body.trim()
    if (msTitle && msBody) {
      translations.ms = { title: msTitle, body: msBody }
    }
    return Object.keys(translations).length > 0 ? translations : undefined
  }

  const sendMutation = useMutation({
    mutationFn: (overrideTestEmails?: string[]) => {
      const translations = buildTranslationsPayload()
      const finalTestEmails =
        audience === 'TEST_GROUP' ? (overrideTestEmails ?? effectiveTestEmails) : undefined
      return api.sendAdminBroadcast({
        category,
        title: draft.en.title.trim(),
        body: draft.en.body.trim(),
        ...(translations ? { translations } : {}),
        ...(audience === 'TEST_SELF' ? { testLocale: activeLocale } : {}),
        ...(audience === 'TEST_GROUP' && finalTestEmails && finalTestEmails.length > 0
          ? { testEmails: finalTestEmails }
          : {}),
        targetUrl: targetUrl.trim() || '/feed',
        imageUrl: imageUrl.trim() ? imageUrl.trim() : null,
        audience,
      })
    },
    onSuccess: async (res) => {
      setConfirmOpen(false)
      setErrorBanner(null)
      const localeNote =
        audience === 'TEST_SELF'
          ? ` [${LOCALE_TABS.find((t) => t.value === activeLocale)?.short ?? 'EN'} preview]`
          : audience === 'TEST_GROUP'
            ? ' [Beta users]'
            : ''
      setSuccessBanner(
        `Sent "${res.campaign.title}"${localeNote} to ${res.campaign.recipientCount} pet parent(s) (${res.campaign.pushSentCount}/${res.campaign.pushAttemptedCount} phone pushes delivered).`,
      )
      if (audience !== 'TEST_SELF' && audience !== 'TEST_GROUP') {
        setDraft(EMPTY_DRAFT)
        setSelectedTemplateId(null)
        setImageUrl('')
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'broadcasts'] }),
        queryClient.invalidateQueries({ queryKey: ['notifications'] }),
      ])
    },
    onError: (err) => {
      setConfirmOpen(false)
      setErrorBanner(err instanceof Error ? err.message : 'Failed to send broadcast')
    },
  })

  const reminderDispatchMutation = useMutation({
    mutationFn: () => api.dispatchDueRemindersNow(),
    onSuccess: async (res) => {
      setErrorBanner(null)
      setSuccessBanner(
        `Reminder check complete: ${res.claimedCount} due reminder(s) claimed, ${res.notifiedCount} alert(s) created (${res.pushSentCount}/${res.pushAttemptedCount} pushes sent).`,
      )
      await queryClient.invalidateQueries({ queryKey: ['notifications'] })
    },
    onError: (err) => {
      setErrorBanner(err instanceof Error ? err.message : 'Reminder dispatch failed')
    },
  })

  if (!user?.isAdmin) {
    return <Navigate to="/feed" replace />
  }

  const applyTemplate = (tpl: BroadcastTemplate) => {
    setSelectedTemplateId(tpl.id)
    setCategory(tpl.category)
    setTargetUrl(tpl.targetUrl)
    setDraft({
      en: { ...tpl.copy.en },
      zh: { ...tpl.copy.zh },
      ms: { ...tpl.copy.ms },
    })
    setErrorBanner(null)
    setSuccessBanner(null)
  }

  const updateCurrentLocaleField = (field: 'title' | 'body', value: string) => {
    setDraft((prev) => ({
      ...prev,
      [activeLocale]: {
        ...prev[activeLocale],
        [field]: value,
      },
    }))
  }

  const commitEmailInput = (raw: string): { nextEmails: string[]; hasInvalid: boolean } => {
    const parsed = parseBroadcastEmailInput(raw, testEmails)
    setTestEmails(parsed.validEmails)
    writeStoredTestEmails(parsed.validEmails)
    if (parsed.invalidTokens.length > 0) {
      setEmailInput(parsed.invalidTokens.join(', '))
      setEmailInputError(
        `Invalid email format: ${parsed.invalidTokens.slice(0, 3).join(', ')}`,
      )
      return { nextEmails: parsed.validEmails, hasInvalid: true }
    }
    setEmailInput('')
    if (parsed.truncatedCount > 0) {
      setEmailInputError(`Limited to ${MAX_BROADCAST_TEST_EMAILS} beta emails at once.`)
    } else {
      setEmailInputError(null)
    }
    return { nextEmails: parsed.validEmails, hasInvalid: false }
  }

  const removeTestEmail = (emailToRemove: string) => {
    const next = testEmails.filter((e) => e !== emailToRemove)
    setTestEmails(next)
    writeStoredTestEmails(next)
    setEmailInputError(null)
  }

  const clearAllTestEmails = () => {
    setTestEmails([])
    writeStoredTestEmails([])
    setEmailInput('')
    setEmailInputError(null)
  }

  const handleEmailKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',' || e.key === ';') {
      if (emailInput.trim()) {
        e.preventDefault()
        commitEmailInput(emailInput)
      }
    } else if (e.key === 'Backspace' && !emailInput && testEmails.length > 0) {
      removeTestEmail(testEmails[testEmails.length - 1]!)
    }
  }

  const handleEmailPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text')
    if (/[\s,;]/.test(pasted)) {
      e.preventDefault()
      commitEmailInput(`${emailInput} ${pasted}`)
    }
  }

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setSuccessBanner(null)
    setErrorBanner(null)

    const enTitle = draft.en.title.trim()
    const enBody = draft.en.body.trim()
    if (enTitle.length < 2 || enBody.length < 2) {
      setActiveLocale('en')
      setErrorBanner('Please enter an English Push Title and Message Body (used as the default fallback).')
      return
    }

    for (const loc of ['zh', 'ms'] as const) {
      const t = draft[loc].title.trim()
      const b = draft[loc].body.trim()
      if ((t && !b) || (!t && b)) {
        setActiveLocale(loc)
        setErrorBanner(
          `Complete both title and body for ${loc === 'zh' ? '中文' : 'Bahasa Melayu'}, or leave both blank to use English.`,
        )
        return
      }
      if (t && (t.length < 2 || b.length < 2)) {
        setActiveLocale(loc)
        setErrorBanner(
          `${loc === 'zh' ? '中文' : 'Bahasa Melayu'} title and body must each be at least 2 characters.`,
        )
        return
      }
    }

    if (audience === 'TEST_GROUP') {
      let emailsToSend = testEmails
      if (emailInput.trim()) {
        const committed = commitEmailInput(emailInput)
        if (committed.hasInvalid) {
          setErrorBanner('Please fix or remove the invalid beta email address before sending.')
          return
        }
        emailsToSend = committed.nextEmails
      }
      if (emailsToSend.length === 0 && (previewQuery.data?.userCount ?? 0) === 0) {
        setErrorBanner('Type at least one beta user email address above before sending.')
        return
      }
      sendMutation.mutate(emailsToSend)
      return
    }

    if (audience === 'TEST_SELF') {
      sendMutation.mutate(undefined)
    } else {
      setConfirmOpen(true)
    }
  }

  const visibleTemplates = BROADCAST_TEMPLATES.filter((t) => t.phase === templatePhase)
  const currentDraft = draft[activeLocale]
  const zhReady = Boolean(draft.zh.title.trim() && draft.zh.body.trim())
  const msReady = Boolean(draft.ms.title.trim() && draft.ms.body.trim())
  const enReady = Boolean(draft.en.title.trim() && draft.en.body.trim())

  const previewFallbackTitle =
    draft.en.title.trim() || 'Did your furbaby eat yet? 🐾'
  const previewFallbackBody =
    draft.en.body.trim() ||
    'Tap to log today’s meal or walk in 5 seconds and earn +5 pts toward free pet treats!'
  const previewTitle = currentDraft.title.trim() || previewFallbackTitle
  const previewBody = currentDraft.body.trim() || previewFallbackBody
  const activeLocaleLabel =
    LOCALE_TABS.find((tab) => tab.value === activeLocale)?.short ?? 'EN'
  const activeDestinationBadge = getDestinationBadgeForUrl(targetUrl)

  return (
    <AppShell>
      {/* Header */}
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--color-primary)] text-white shadow-sm">
            <Megaphone className="h-5 w-5" />
          </span>
          <div>
            <h1 className="font-heading text-xl font-extrabold text-[var(--color-text)]">
              Broadcast Studio
            </h1>
            <p className="text-xs font-medium text-[var(--color-text-muted)]">
              Send localized EN / 中文 / BM phone pushes with 1-tap deep links into Quick Logs &amp; Reminders
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={reminderDispatchMutation.isPending}
          onClick={() => reminderDispatchMutation.mutate()}
          className="petdesk-pill motion-press inline-flex items-center gap-1.5 border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-2 text-xs font-bold text-[var(--color-text)] hover:border-[var(--color-primary)] disabled:opacity-60 cursor-pointer"
        >
          {reminderDispatchMutation.isPending ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <CalendarClock className="h-3.5 w-3.5 text-[var(--color-primary)]" />
          )}
          Run Due Reminders Now
        </button>
      </header>

      {successBanner && (
        <div className="mb-4 flex items-start gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-semibold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{successBanner}</span>
        </div>
      )}

      {errorBanner && (
        <div className="mb-4 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-xs font-semibold text-red-700 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300">
          {errorBanner}
        </div>
      )}

      {/* 1-Click Retention Templates (Phase 1 Habit/Rewards -> Phase 2 Community) */}
      <section className="petdesk-card mb-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
              <Wand2 className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-heading text-sm font-extrabold text-[var(--color-text)]">
                Templates (EN, 中文, BM)
              </h2>
              <p className="text-[11px] text-[var(--color-text-muted)]">
                Tap a card to pre-fill all 3 languages + the right 88% sheet deep link
              </p>
            </div>
          </div>

          <div
            role="tablist"
            aria-label="Template phase"
            className="flex rounded-full bg-[var(--color-cream-soft)] p-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={templatePhase === 'habit'}
              onClick={() => setTemplatePhase('habit')}
              className={`motion-press rounded-full px-3 py-1.5 text-[11px] font-extrabold transition cursor-pointer ${
                templatePhase === 'habit'
                  ? 'bg-[var(--color-primary)] text-white shadow-xs'
                  : 'text-[var(--color-text-soft)] hover:text-[var(--color-text)]'
              }`}
            >
              Phase 1: Habit &amp; Rewards
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={templatePhase === 'community'}
              onClick={() => setTemplatePhase('community')}
              className={`motion-press rounded-full px-3 py-1.5 text-[11px] font-extrabold transition cursor-pointer ${
                templatePhase === 'community'
                  ? 'bg-[var(--color-primary)] text-white shadow-xs'
                  : 'text-[var(--color-text-soft)] hover:text-[var(--color-text)]'
              }`}
            >
              Phase 2: Community
            </button>
          </div>
        </div>

        <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
          {visibleTemplates.map((tpl) => {
            const isSelected = selectedTemplateId === tpl.id
            const destBadge = getDestinationBadgeForUrl(tpl.targetUrl)
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => applyTemplate(tpl)}
                className={`motion-press flex flex-col justify-between rounded-2xl border-2 p-3 text-left transition cursor-pointer ${
                  isSelected
                    ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)]'
                    : 'border-[var(--color-divider)] bg-[var(--color-bg)] hover:border-[var(--color-border)]'
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                      <Clock className="h-3 w-3" />
                      {tpl.recommendedTimeMyt}
                    </span>
                    {destBadge && (
                      <span className="rounded-full bg-teal-100 px-2 py-0.5 text-[10px] font-extrabold text-teal-800 dark:bg-teal-500/20 dark:text-teal-300">
                        {destBadge}
                      </span>
                    )}
                  </div>
                  <p className="mt-2 text-xs font-extrabold text-[var(--color-text)]">
                    {tpl.copy.en.title}
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-[var(--color-text-soft)]">
                    {tpl.copy.en.body}
                  </p>
                </div>
                <p className="mt-2 text-[10px] font-bold text-[var(--color-primary)]">
                  {isSelected ? 'Loaded in composer ✓' : 'Use template (EN + 中文 + BM) →'}
                </p>
              </button>
            )
          })}
        </div>
      </section>

      {/* Live Phone Lock-Screen & Pop-Out Preview */}
      <section className="petdesk-card mb-4 overflow-hidden bg-gradient-to-br from-[#3B2F2F] via-[#4C3B36] to-[#2B2120] p-4 text-white">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-white/80">
          <span className="inline-flex items-center gap-1.5">
            <Smartphone className="h-3.5 w-3.5" />
            Live Phone Push Preview ({activeLocaleLabel})
          </span>
          <div className="flex items-center gap-1 rounded-full bg-black/25 p-0.5">
            {LOCALE_TABS.map((tab) => {
              const active = activeLocale === tab.value
              return (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => setActiveLocale(tab.value)}
                  className={`motion-press rounded-full px-2.5 py-0.5 text-[10px] font-extrabold transition cursor-pointer ${
                    active ? 'bg-[#ffffff] text-[#2B2120]' : 'text-white/75 hover:text-white'
                  }`}
                >
                  {tab.short}
                </button>
              )
            })}
          </div>
        </div>

        <div className="rounded-2xl bg-[#ffffff]/95 p-3.5 text-[#2B2120] shadow-lg backdrop-blur">
          <div className="flex items-start gap-3">
            <img
              src="/icons/icon-192.png"
              alt="PetDesk"
              className="h-10 w-10 shrink-0 rounded-xl shadow-xs"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-extrabold text-[#F26B21]">
                  PetDesk ({category})
                </p>
                <span className="text-[10px] font-medium text-[#7A6A63]">now</span>
              </div>
              <p className="mt-0.5 text-sm font-extrabold leading-snug text-[#2B2120]">
                {previewTitle}
              </p>
              <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-[#5C4D46]">
                {previewBody}
              </p>
              {activeDestinationBadge && (
                <p className="mt-1.5 text-[10px] font-bold text-[#0F766E]">
                  Tap opens → {activeDestinationBadge} ({targetUrl})
                </p>
              )}
              {imageUrl.trim().startsWith('https://') && (
                <img
                  src={imageUrl.trim()}
                  alt="Preview"
                  className="mt-2 h-24 w-full rounded-xl object-cover"
                />
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Composer Form */}
      <form onSubmit={handleSubmit} className="petdesk-card space-y-4 p-5">
        <div>
          <label className="mb-2 block text-xs font-extrabold uppercase tracking-wide text-[var(--color-text-soft)]">
            Announcement Category
          </label>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {CATEGORIES.map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => setCategory(item.value)}
                className={`motion-press rounded-2xl border-2 px-3 py-2.5 text-left transition cursor-pointer ${
                  category === item.value
                    ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)]'
                    : 'border-[var(--color-divider)] bg-[var(--color-surface)] hover:border-[var(--color-border)]'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-[var(--color-text)]">
                  {item.value === 'GIFT' ? (
                    <Gift className="h-3.5 w-3.5 text-pink-600 dark:text-pink-400" />
                  ) : item.value === 'DEAL' || item.value === 'PROMO' ? (
                    <Tag className="h-3.5 w-3.5 text-[var(--color-primary)]" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5 text-[var(--color-secondary-hover)]" />
                  )}
                  {item.label}
                </div>
                <p className="mt-0.5 text-[10px] text-[var(--color-text-muted)]">{item.hint}</p>
              </button>
            ))}
          </div>
        </div>

        {/* Multi-Language Editor Switcher */}
        <div className="rounded-2xl border border-[var(--color-divider)] bg-[var(--color-bg)] p-3.5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-[var(--color-text)]">
              <Globe className="h-4 w-4 text-[var(--color-primary)]" />
              Message Language
            </div>
            <div className="flex flex-wrap gap-1.5">
              {LOCALE_TABS.map((tab) => {
                const isSelected = activeLocale === tab.value
                const isComplete =
                  tab.value === 'en' ? enReady : tab.value === 'zh' ? zhReady : msReady
                return (
                  <button
                    key={tab.value}
                    type="button"
                    onClick={() => setActiveLocale(tab.value)}
                    className={`motion-press inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-bold transition cursor-pointer ${
                      isSelected
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary)] text-white'
                        : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] hover:border-[var(--color-primary)]'
                    }`}
                  >
                    <span>{tab.label}</span>
                    {isComplete && <Check className="h-3 w-3" />}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-bold text-[var(--color-text-soft)]">
                  Push Title ({activeLocaleLabel})
                  {activeLocale !== 'en' && (
                    <span className="ml-1 font-normal text-[var(--color-text-muted)]">
                      (optional, falls back to English)
                    </span>
                  )}
                </label>
                <span className="text-[11px] text-[var(--color-text-muted)]">
                  {currentDraft.title.length}/80
                </span>
              </div>
              <input
                type="text"
                required={activeLocale === 'en'}
                maxLength={80}
                value={currentDraft.title}
                onChange={(e) => updateCurrentLocaleField('title', e.target.value)}
                placeholder={
                  activeLocale === 'en'
                    ? 'e.g., Did your furbaby eat yet? 🐾'
                    : activeLocale === 'zh'
                      ? '例如：今天给毛孩打卡了吗？🐾'
                      : 'cth: Dah beri si bulus makan? 🐾'
                }
                className="petdesk-pill w-full border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-2.5 text-sm text-[var(--color-text)] focus:border-[var(--color-primary)] focus:outline-none"
              />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-bold text-[var(--color-text-soft)]">
                  Message Body ({activeLocaleLabel})
                </label>
                <span className="text-[11px] text-[var(--color-text-muted)]">
                  {currentDraft.body.length}/240
                </span>
              </div>
              <textarea
                required={activeLocale === 'en'}
                rows={3}
                maxLength={240}
                value={currentDraft.body}
                onChange={(e) => updateCurrentLocaleField('body', e.target.value)}
                placeholder={
                  activeLocale === 'en'
                    ? 'Write a short, warm message that makes pet parents tap...'
                    : activeLocale === 'zh'
                      ? '输入简短亲切的中文推送内容（留空则自动发送英文版）...'
                      : 'Tulis mesej ringkas dalam Bahasa Melayu (kosongkan untuk guna Bahasa Inggeris)...'
                }
                className="w-full rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3.5 text-sm text-[var(--color-text)] focus:border-[var(--color-primary)] focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Tap Destination Quick Picker + Custom URL */}
        <div>
          <label className="mb-2 block text-xs font-extrabold uppercase tracking-wide text-[var(--color-text-soft)]">
            Where Tapping the Notification Opens
          </label>
          <div className="mb-2.5 flex flex-wrap gap-1.5">
            {BROADCAST_DESTINATIONS.map((dest) => {
              const isSelected = targetUrl.trim() === dest.url
              return (
                <button
                  key={dest.id}
                  type="button"
                  title={dest.hint}
                  onClick={() => setTargetUrl(dest.url)}
                  className={`motion-press rounded-full border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    isSelected
                      ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)] text-[var(--color-primary)]'
                      : 'border-[var(--color-divider)] bg-[var(--color-surface)] text-[var(--color-text-soft)] hover:border-[var(--color-border)] hover:text-[var(--color-text)]'
                  }`}
                >
                  {dest.label}
                </button>
              )
            })}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--color-text-soft)]">
                Tap Destination URL
              </label>
              <input
                type="text"
                required
                value={targetUrl}
                onChange={(e) => setTargetUrl(e.target.value)}
                placeholder="/calendar?action=quick-log or https://..."
                className="petdesk-pill w-full border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-2 text-sm text-[var(--color-text)] focus:border-[var(--color-primary)] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--color-text-soft)]">
                Banner Image URL (optional, https://)
              </label>
              <input
                type="url"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="https://media.your-domain.com/promo.jpg"
                className="petdesk-pill w-full border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-2 text-sm text-[var(--color-text)] focus:border-[var(--color-primary)] focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Audience Targeting */}
        <div>
          <label className="mb-2 block text-xs font-extrabold uppercase tracking-wide text-[var(--color-text-soft)]">
            Target Audience
          </label>
          <div className="grid gap-2 sm:grid-cols-2">
            {AUDIENCES.map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => setAudience(item.value)}
                className={`motion-press rounded-2xl border-2 p-3 text-left transition cursor-pointer ${
                  audience === item.value
                    ? 'border-[var(--color-secondary)] bg-teal-50/60 dark:bg-teal-500/15'
                    : 'border-[var(--color-divider)] bg-[var(--color-surface)] hover:border-[var(--color-border)]'
                }`}
              >
                <p className="text-xs font-extrabold text-[var(--color-text)]">{item.label}</p>
                <p className="mt-0.5 text-[11px] leading-snug text-[var(--color-text-muted)]">
                  {item.description}
                </p>
              </button>
            ))}
          </div>

          {/* Inline Beta / Specific Emails Input */}
          {audience === 'TEST_GROUP' && (
            <div className="motion-dropdown-enter mt-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg)] p-3.5">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[var(--color-text)]">
                  <Mail className="h-3.5 w-3.5 text-[var(--color-primary)]" />
                  Beta User Emails ({testEmails.length}/{MAX_BROADCAST_TEST_EMAILS})
                </label>
                {testEmails.length > 0 && (
                  <button
                    type="button"
                    onClick={clearAllTestEmails}
                    className="motion-press text-[11px] font-bold text-[var(--color-text-muted)] hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                  >
                    Clear all
                  </button>
                )}
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={emailInput}
                  onChange={(e) => {
                    setEmailInput(e.target.value)
                    if (emailInputError) setEmailInputError(null)
                  }}
                  onKeyDown={handleEmailKeyDown}
                  onPaste={handleEmailPaste}
                  placeholder="Type or paste emails (e.g. alice@gmail.com, bob@gmail.com)"
                  className="petdesk-pill min-w-0 flex-1 border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-2 text-xs text-[var(--color-text)] focus:border-[var(--color-primary)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (emailInput.trim()) commitEmailInput(emailInput)
                  }}
                  disabled={!emailInput.trim()}
                  className="petdesk-pill motion-press inline-flex shrink-0 items-center gap-1 bg-[var(--color-secondary)] px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-[var(--color-secondary-hover)] disabled:opacity-50 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add
                </button>
              </div>

              {emailInputError && (
                <p className="mt-1.5 text-[11px] font-semibold text-red-600 dark:text-red-400">
                  {emailInputError}
                </p>
              )}

              {testEmails.length > 0 ? (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {testEmails.map((email) => {
                    const isUnmatched = Boolean(
                      previewQuery.data?.unmatchedEmails?.includes(email),
                    )
                    return (
                      <span
                        key={email}
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold ${
                          isUnmatched
                            ? 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300'
                            : 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300'
                        }`}
                      >
                        {isUnmatched ? (
                          <AlertTriangle className="h-3 w-3 shrink-0" />
                        ) : (
                          <Check className="h-3 w-3 shrink-0" />
                        )}
                        <span className="max-w-[220px] truncate">{email}</span>
                        <button
                          type="button"
                          onClick={() => removeTestEmail(email)}
                          aria-label={`Remove ${email}`}
                          className="motion-press ml-0.5 rounded-full p-0.5 hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    )
                  })}
                </div>
              ) : (
                <p className="mt-2 text-[11px] text-[var(--color-text-muted)]">
                  Press <kbd className="rounded bg-[var(--color-surface)] px-1 py-0.5 text-[10px] font-bold">Enter</kbd> or paste a comma-separated list. Each beta user receives the push in their own saved PetDesk language.
                </p>
              )}

              {(previewQuery.data?.unmatchedEmails?.length ?? 0) > 0 && (
                <p className="mt-2 flex items-start gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    Not found on PetDesk yet:{' '}
                    <strong>{previewQuery.data?.unmatchedEmails.join(', ')}</strong> (check spelling or ask them to sign in once).
                  </span>
                </p>
              )}
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[var(--color-cream-soft)] px-4 py-2.5 text-xs font-semibold text-[var(--color-text)]">
            <span className="inline-flex items-center gap-1.5">
              <Users className="h-4 w-4 text-[var(--color-primary)]" />
              Estimated Reach
            </span>
            {previewQuery.isLoading ? (
              <Loader2 className="h-4 w-4 animate-spin text-[var(--color-primary)]" />
            ) : (
              <div className="flex flex-wrap items-center gap-2 text-right">
                <span>
                  <strong>{previewQuery.data?.userCount ?? 0}</strong> users,{' '}
                  <strong>{previewQuery.data?.pushDeviceCount ?? 0}</strong> phones
                </span>
                {previewQuery.data?.localeBreakdown && (
                  <span className="flex items-center gap-2 rounded-full bg-[var(--color-surface)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--color-text-soft)]">
                    <span>EN {previewQuery.data.localeBreakdown.en}</span>
                    <span>中文 {previewQuery.data.localeBreakdown.zh}</span>
                    <span>BM {previewQuery.data.localeBreakdown.ms}</span>
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="submit"
            disabled={
              sendMutation.isPending ||
              (audience === 'TEST_GROUP' &&
                !previewQuery.isLoading &&
                (previewQuery.data?.userCount ?? 0) === 0)
            }
            className="petdesk-pill motion-press inline-flex items-center gap-2 bg-[var(--color-primary)] px-6 py-3 text-sm font-bold text-white shadow-sm hover:bg-[var(--color-primary-hover)] disabled:opacity-60 cursor-pointer"
          >
            {sendMutation.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            {audience === 'TEST_SELF'
              ? `Send Test to Myself (${activeLocaleLabel})`
              : audience === 'TEST_GROUP'
                ? `Send to Beta Users (${previewQuery.data?.userCount ?? 0})`
                : 'Review & Send Broadcast'}
          </button>
        </div>
      </form>

      {/* Confirmation Dialog for Live Audience Blasts */}
      {confirmOpen &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            className="motion-backdrop-enter fixed inset-0 z-50 flex items-center justify-center overscroll-contain bg-black/50 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur-[2px]"
          >
            <div className="motion-modal-enter max-h-full w-full max-w-sm overflow-y-auto overscroll-contain rounded-[24px] bg-[var(--color-surface)] p-5 shadow-2xl">
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
                  <BellRing className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="font-heading text-base font-extrabold text-[var(--color-text)]">
                    Send to {previewQuery.data?.userCount ?? 0} pet parents?
                  </h3>
                  <p className="text-xs text-[var(--color-text-muted)]">
                    Audience: {AUDIENCES.find((a) => a.value === audience)?.label}
                  </p>
                </div>
              </div>
              <div className="mt-3 space-y-2 rounded-xl bg-[var(--color-bg)] p-3 text-xs text-[var(--color-text-soft)]">
                <div>
                  <span className="text-[10px] font-extrabold uppercase text-[var(--color-primary)]">
                    EN (Default)
                  </span>
                  <strong className="block text-[var(--color-text)]">{draft.en.title}</strong>
                  {draft.en.body}
                </div>
                {zhReady && (
                  <div className="border-t border-[var(--color-divider)] pt-2">
                    <span className="text-[10px] font-extrabold uppercase text-[var(--color-primary)]">
                      中文
                    </span>
                    <strong className="block text-[var(--color-text)]">{draft.zh.title}</strong>
                    {draft.zh.body}
                  </div>
                )}
                {msReady && (
                  <div className="border-t border-[var(--color-divider)] pt-2">
                    <span className="text-[10px] font-extrabold uppercase text-[var(--color-primary)]">
                      Bahasa Melayu
                    </span>
                    <strong className="block text-[var(--color-text)]">{draft.ms.title}</strong>
                    {draft.ms.body}
                  </div>
                )}
                <p className="border-t border-[var(--color-divider)] pt-2 text-[11px] font-semibold text-[var(--color-text-muted)]">
                  Destination: <span className="text-[var(--color-text)]">{targetUrl}</span>
                </p>
              </div>
              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmOpen(false)}
                  className="petdesk-pill motion-press px-4 py-2 text-xs font-bold text-[var(--color-text-muted)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={sendMutation.isPending}
                  onClick={() => sendMutation.mutate(undefined)}
                  className="petdesk-pill motion-press inline-flex items-center gap-1.5 bg-[var(--color-primary)] px-5 py-2 text-xs font-bold text-white shadow-xs hover:bg-[var(--color-primary-hover)] disabled:opacity-60 cursor-pointer"
                >
                  {sendMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Yes, Send Now
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* Past Broadcast History */}
      <section className="petdesk-card mt-5 p-5">
        <h2 className="font-heading text-base font-extrabold text-[var(--color-text)]">
          Past Broadcasts
        </h2>
        {historyQuery.isLoading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="h-5 w-5 animate-spin text-[var(--color-primary)]" />
          </div>
        ) : (historyQuery.data?.items.length ?? 0) === 0 ? (
          <p className="mt-3 text-xs text-[var(--color-text-muted)]">
            No manual broadcasts sent yet. Pick a template above and try &ldquo;Test on Myself First&rdquo;!
          </p>
        ) : (
          <div className="mt-3 space-y-2.5">
            {historyQuery.data?.items.map((item) => {
              const destBadge = getDestinationBadgeForUrl(item.targetUrl)
              return (
                <div
                  key={item.id}
                  className="rounded-2xl border border-[var(--color-divider)] bg-[var(--color-bg)] p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${categoryBadgeStyle(item.category)}`}
                      >
                        {item.category}
                      </span>
                      <span className="rounded-full bg-[var(--color-surface)] px-2 py-0.5 text-[10px] font-bold text-[var(--color-text-soft)]">
                        {item.audience}
                      </span>
                      {destBadge && (
                        <span className="rounded-full bg-teal-100 px-2 py-0.5 text-[10px] font-bold text-teal-800 dark:bg-teal-500/20 dark:text-teal-300">
                          {destBadge}
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] font-medium text-[var(--color-text-muted)]">
                      {formatRelativeTime(item.createdAt)}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm font-bold text-[var(--color-text)]">{item.title}</p>
                  <p className="mt-0.5 text-xs text-[var(--color-text-soft)]">{item.body}</p>
                  <div className="mt-2 flex flex-wrap gap-x-3 text-[11px] font-semibold text-[var(--color-text-muted)]">
                    <span>In-App: {item.recipientCount}</span>
                    <span>
                      Push: {item.pushSentCount}/{item.pushAttemptedCount}
                      {item.pushFailedCount > 0 ? ` (${item.pushFailedCount} failed)` : ''}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>
    </AppShell>
  )
}
