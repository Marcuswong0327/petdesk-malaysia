import { useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { Navigate } from 'react-router-dom'
import {
  BellRing,
  CalendarClock,
  CheckCircle2,
  Gift,
  Loader2,
  Megaphone,
  Send,
  Smartphone,
  Sparkles,
  Tag,
  Users,
} from 'lucide-react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../contexts/AuthContext'
import {
  api,
  type BroadcastAudience,
  type BroadcastCategory,
} from '../lib/api'
import { formatRelativeTime } from '../lib/time'
import { useBodyScrollLock } from '../hooks/useBodyScrollLock'
import { AppShell } from '../components/Layout/AppShell'

const CATEGORIES: Array<{
  value: BroadcastCategory
  label: string
  hint: string
}> = [
  { value: 'PROMO', label: 'Promotion', hint: 'Sales, codes & launches' },
  { value: 'GIFT', label: 'Free Gift', hint: 'Giveaways & sample packs' },
  { value: 'DEAL', label: 'Partner Deal', hint: 'Vet, groomer & food offers' },
  { value: 'NEWS', label: 'News', hint: 'Community updates & tips' },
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

function categoryBadgeStyle(category: BroadcastCategory): string {
  switch (category) {
    case 'GIFT':
      return 'bg-pink-100 text-pink-700'
    case 'DEAL':
      return 'bg-teal-100 text-[var(--color-secondary-hover)]'
    case 'PROMO':
      return 'bg-amber-100 text-[var(--color-accent-dark)]'
    case 'NEWS':
    default:
      return 'bg-orange-100 text-[var(--color-primary)]'
  }
}

export function AdminBroadcastPage() {
  const { user } = useAuth()
  const queryClient = useQueryClient()

  const [category, setCategory] = useState<BroadcastCategory>('PROMO')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [targetUrl, setTargetUrl] = useState('/feed')
  const [imageUrl, setImageUrl] = useState('')
  const [audience, setAudience] = useState<BroadcastAudience>('TEST_SELF')
  const [confirmOpen, setConfirmOpen] = useState(false)
  useBodyScrollLock(confirmOpen)
  const [successBanner, setSuccessBanner] = useState<string | null>(null)
  const [errorBanner, setErrorBanner] = useState<string | null>(null)

  const previewQuery = useQuery({
    queryKey: ['admin', 'broadcast-preview', audience],
    queryFn: () => api.getBroadcastAudiencePreview(audience),
    enabled: Boolean(user?.isAdmin),
  })

  const historyQuery = useQuery({
    queryKey: ['admin', 'broadcasts'],
    queryFn: () => api.getAdminBroadcasts(undefined, 20),
    enabled: Boolean(user?.isAdmin),
  })

  const sendMutation = useMutation({
    mutationFn: () =>
      api.sendAdminBroadcast({
        category,
        title: title.trim(),
        body: body.trim(),
        targetUrl: targetUrl.trim() || '/feed',
        imageUrl: imageUrl.trim() ? imageUrl.trim() : null,
        audience,
      }),
    onSuccess: async (res) => {
      setConfirmOpen(false)
      setErrorBanner(null)
      setSuccessBanner(
        `Sent "${res.campaign.title}" to ${res.campaign.recipientCount} pet parent(s) (${res.campaign.pushSentCount}/${res.campaign.pushAttemptedCount} phone pushes delivered).`,
      )
      if (audience !== 'TEST_SELF') {
        setTitle('')
        setBody('')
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

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setSuccessBanner(null)
    setErrorBanner(null)
    if (audience === 'TEST_SELF') {
      sendMutation.mutate()
    } else {
      setConfirmOpen(true)
    }
  }

  const previewTitle = title.trim() || 'Free Pet Treat Box This Weekend!'
  const previewBody =
    body.trim() ||
    'Tap to claim your complimentary salmon chew sample pack exclusively for PetDesk Malaysia parents.'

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
              Send manual phone push &amp; in-app announcements for promos, gifts, deals &amp; news
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={reminderDispatchMutation.isPending}
          onClick={() => reminderDispatchMutation.mutate()}
          className="petdesk-pill motion-press inline-flex items-center gap-1.5 border border-[var(--color-border)] bg-white px-3.5 py-2 text-xs font-bold text-[var(--color-text)] hover:border-[var(--color-primary)] disabled:opacity-60 cursor-pointer"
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
        <div className="mb-4 flex items-start gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-semibold text-emerald-800">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{successBanner}</span>
        </div>
      )}

      {errorBanner && (
        <div className="mb-4 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-xs font-semibold text-red-700">
          {errorBanner}
        </div>
      )}

      {/* Live Phone Lock-Screen Preview */}
      <section className="petdesk-card mb-4 overflow-hidden bg-gradient-to-br from-[#3B2F2F] via-[#4C3B36] to-[#2B2120] p-4 text-white">
        <div className="mb-2.5 flex items-center justify-between text-[11px] font-semibold text-white/75">
          <span className="inline-flex items-center gap-1.5">
            <Smartphone className="h-3.5 w-3.5" />
            Live Lock-Screen Push Preview
          </span>
          <span>Now</span>
        </div>

        <div className="rounded-2xl bg-white/95 p-3.5 text-[var(--color-text)] shadow-lg backdrop-blur">
          <div className="flex items-start gap-3">
            <img
              src="/icons/icon-192.png"
              alt="PetDesk"
              className="h-10 w-10 shrink-0 rounded-xl shadow-xs"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-extrabold uppercase tracking-wide text-[var(--color-primary)]">
                  PetDesk · {category}
                </p>
                <span className="text-[10px] font-medium text-[var(--color-text-muted)]">now</span>
              </div>
              <p className="mt-0.5 text-sm font-extrabold leading-snug text-[var(--color-text)]">
                {previewTitle}
              </p>
              <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-[var(--color-text-soft)]">
                {previewBody}
              </p>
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
                    : 'border-[var(--color-divider)] bg-white hover:border-[var(--color-border)]'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-[var(--color-text)]">
                  {item.value === 'GIFT' ? (
                    <Gift className="h-3.5 w-3.5 text-pink-600" />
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

        <div>
          <div className="mb-1 flex items-center justify-between">
            <label className="text-xs font-bold text-[var(--color-text-soft)]">
              Push Title
            </label>
            <span className="text-[11px] text-[var(--color-text-muted)]">{title.length}/80</span>
          </div>
          <input
            type="text"
            required
            maxLength={80}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Free Pet Treat Box This Weekend!"
            className="petdesk-pill w-full border border-[var(--color-border)] bg-white px-4 py-2.5 text-sm focus:border-[var(--color-primary)] focus:outline-none"
          />
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between">
            <label className="text-xs font-bold text-[var(--color-text-soft)]">
              Message Body
            </label>
            <span className="text-[11px] text-[var(--color-text-muted)]">{body.length}/240</span>
          </div>
          <textarea
            required
            rows={3}
            maxLength={240}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Write a short, exciting message that makes pet parents tap..."
            className="w-full rounded-2xl border border-[var(--color-border)] bg-white p-3.5 text-sm focus:border-[var(--color-primary)] focus:outline-none"
          />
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
              placeholder="/feed or https://..."
              className="petdesk-pill w-full border border-[var(--color-border)] bg-white px-4 py-2 text-sm focus:border-[var(--color-primary)] focus:outline-none"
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
              className="petdesk-pill w-full border border-[var(--color-border)] bg-white px-4 py-2 text-sm focus:border-[var(--color-primary)] focus:outline-none"
            />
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
                    ? 'border-[var(--color-secondary)] bg-teal-50/60'
                    : 'border-[var(--color-divider)] bg-white hover:border-[var(--color-border)]'
                }`}
              >
                <p className="text-xs font-extrabold text-[var(--color-text)]">{item.label}</p>
                <p className="mt-0.5 text-[11px] leading-snug text-[var(--color-text-muted)]">
                  {item.description}
                </p>
              </button>
            ))}
          </div>

          <div className="mt-3 flex items-center justify-between rounded-2xl bg-[var(--color-cream-soft)] px-4 py-2.5 text-xs font-semibold text-[var(--color-text)]">
            <span className="inline-flex items-center gap-1.5">
              <Users className="h-4 w-4 text-[var(--color-primary)]" />
              Estimated Reach
            </span>
            {previewQuery.isLoading ? (
              <Loader2 className="h-4 w-4 animate-spin text-[var(--color-primary)]" />
            ) : (
              <span>
                <strong>{previewQuery.data?.userCount ?? 0}</strong> pet parent(s) ·{' '}
                <strong>{previewQuery.data?.pushDeviceCount ?? 0}</strong> registered phone(s)
              </span>
            )}
          </div>
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="submit"
            disabled={sendMutation.isPending}
            className="petdesk-pill motion-press inline-flex items-center gap-2 bg-[var(--color-primary)] px-6 py-3 text-sm font-bold text-white shadow-sm hover:bg-[var(--color-primary-hover)] disabled:opacity-60 cursor-pointer"
          >
            {sendMutation.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            {audience === 'TEST_SELF' ? 'Send Test to Myself' : 'Review & Send Broadcast'}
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
            <div className="motion-modal-enter max-h-full w-full max-w-sm overflow-y-auto overscroll-contain rounded-[24px] bg-white p-5 shadow-2xl">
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
              <p className="mt-3 rounded-xl bg-[var(--color-bg)] p-3 text-xs text-[var(--color-text-soft)]">
                <strong className="block text-[var(--color-text)]">{title}</strong>
                {body}
              </p>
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
                  onClick={() => sendMutation.mutate()}
                  className="petdesk-pill motion-press inline-flex items-center gap-1.5 bg-[var(--color-primary)] px-5 py-2 text-xs font-bold text-white shadow-xs hover:bg-[var(--color-primary-hover)] disabled:opacity-60 cursor-pointer"
                >
                  {sendMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Yes, Send Now
                </button>
              </div>
            </div>
          </div>,
          document.body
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
            No manual broadcasts sent yet. Try sending a &ldquo;Test on Myself First&rdquo; announcement above!
          </p>
        ) : (
          <div className="mt-3 space-y-2.5">
            {historyQuery.data?.items.map((item) => (
              <div
                key={item.id}
                className="rounded-2xl border border-[var(--color-divider)] bg-[var(--color-bg)] p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${categoryBadgeStyle(item.category)}`}
                    >
                      {item.category}
                    </span>
                    <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-[var(--color-text-soft)]">
                      {item.audience}
                    </span>
                  </div>
                  <span className="text-[11px] font-medium text-[var(--color-text-muted)]">
                    {formatRelativeTime(item.createdAt)}
                  </span>
                </div>
                <p className="mt-1.5 text-sm font-bold text-[var(--color-text)]">{item.title}</p>
                <p className="mt-0.5 text-xs text-[var(--color-text-soft)]">{item.body}</p>
                <p className="mt-2 text-[11px] font-semibold text-[var(--color-text-muted)]">
                  In-App: {item.recipientCount} · Phone Push: {item.pushSentCount}/
                  {item.pushAttemptedCount} delivered
                  {item.pushFailedCount > 0 ? ` (${item.pushFailedCount} failed)` : ''}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </AppShell>
  )
}
