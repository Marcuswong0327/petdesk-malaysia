import { useState } from 'react'
import { createPortal } from 'react-dom'
import {
  CheckCircle2,
  Flame,
  Gift,
  MessageCircle,
  Sparkles,
  Users,
  X,
} from 'lucide-react'
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock'

interface RewardsGuideSheetProps {
  open: boolean
  onClose: () => void
}

export function RewardsGuideSheet({ open, onClose }: RewardsGuideSheetProps) {
  const [closing, setClosing] = useState(false)
  useBodyScrollLock(open)

  if (!open) return null

  const requestClose = () => setClosing(true)

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="How PetDesk Rewards work"
      className={`fixed inset-0 z-50 flex items-end justify-center overscroll-contain bg-black/50 pt-[max(0.75rem,env(safe-area-inset-top))] sm:items-center sm:p-4 ${
        closing ? 'motion-backdrop-exit' : 'motion-backdrop-enter'
      }`}
      onClick={requestClose}
    >
      <div
        className={`flex max-h-full w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:max-h-[88dvh] sm:rounded-3xl ${
          closing ? 'motion-sheet-exit' : 'motion-sheet-enter'
        }`}
        onAnimationEnd={(e) => {
          if (closing && e.target === e.currentTarget) {
            setClosing(false)
            onClose()
          }
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 bg-gradient-to-r from-[#FFA84C] to-[#F26B21] px-5 py-4 text-white">
          <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-white/40 sm:hidden" />
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-white/85">
                PetDesk Rewards Guide · 100 pts = RM 1.50
              </p>
              <h2 className="mt-0.5 font-heading text-lg font-extrabold">
                How to Earn Free Pet Gifts &amp; TnG e-Vouchers
              </h2>
            </div>
            <button
              type="button"
              onClick={requestClose}
              aria-label="Close guide"
              className="motion-press flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/20 text-white hover:bg-white/30 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-5">
          {/* Step 1: Starter Kit */}
          <div className="rounded-2xl border border-[var(--color-divider)] bg-[var(--color-cream-soft)] p-3.5">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
                <Sparkles className="h-4.5 w-4.5" />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-heading text-sm font-extrabold text-[var(--color-text)]">
                    1. Finish Your 5-Step Starter Kit
                  </h3>
                  <span className="rounded-full bg-[var(--color-primary)] px-2 py-0.5 text-[10px] font-extrabold text-white">
                    +125 pts
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[var(--color-text-soft)]">
                  Add PetDesk to your Home Screen (+20), turn on Notifications (+20), create your
                  pet (+15), share your first pet photo (+30), and like a post (+15). Complete all 5
                  for an automatic <strong>+25 pts bonus</strong>!
                </p>
              </div>
            </div>
          </div>

          {/* Step 2: Daily Habits & 7-Day Streak */}
          <div className="rounded-2xl border border-[var(--color-divider)] bg-[var(--color-cream-soft)] p-3.5">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-600 dark:bg-amber-500/20 dark:text-amber-400">
                <Flame className="h-4.5 w-4.5" />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-heading text-sm font-extrabold text-[var(--color-text)]">
                    2. Daily Pet Habits &amp; 7-Day Streak
                  </h3>
                  <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-extrabold text-white">
                    Up to +30 pts/day
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[var(--color-text-soft)]">
                  Earn daily points automatically when you log care (+5), add or complete a reminder
                  (+5), comment on another pet parent&apos;s post (+10), or post a pet photo (+10).
                </p>
                <p className="mt-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
                  🔥 Do <strong>any 1 habit per day</strong> (resets 12:00 AM Malaysia time) to
                  auto-extend your 7-day streak (+2 → +20 pts Day 7 jackpot = +48 pts/week)!
                </p>
              </div>
            </div>
          </div>

          {/* Step 3: Invite Friends */}
          <div className="rounded-2xl border border-[var(--color-divider)] bg-[var(--color-cream-soft)] p-3.5">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-teal-100 text-teal-700 dark:bg-[var(--color-secondary-soft)] dark:text-[var(--color-secondary-hover)]">
                <Users className="h-4.5 w-4.5" />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-heading text-sm font-extrabold text-[var(--color-text)]">
                    3. Refer Pet Parent Friends (Fastest!)
                  </h3>
                  <span className="rounded-full bg-[var(--color-secondary)] px-2 py-0.5 text-[10px] font-extrabold text-white">
                    +1,450 pts at 10 friends
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[var(--color-text-soft)]">
                  Share your personal referral link. Every friend who completes all 5 Starter Kit
                  steps earns them <strong>+125 pts</strong> and earns you{' '}
                  <strong>+100 pts</strong>, plus milestone bonuses at{' '}
                  <strong>3 (+50), 5 (+100), and 10 (+300)</strong> qualified friends!
                </p>
              </div>
            </div>
          </div>

          {/* Step 4: Shopee & Touch 'n Go Redemption */}
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5 dark:border-emerald-500/30 dark:bg-emerald-500/10">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-emerald-600 text-white">
                <Gift className="h-4.5 w-4.5" />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-heading text-sm font-extrabold text-emerald-950 dark:text-emerald-200">
                    4. Redeem Shopee Pet Gifts or RM 15 TnG e-Voucher
                  </h3>
                </div>
                <ol className="mt-1.5 space-y-1 text-xs text-emerald-900 dark:text-emerald-100/90">
                  <li className="flex items-start gap-1.5">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <span>Pick any gift from 700 pts (RM 10.50+) and tap Confirm.</span>
                  </li>
                  <li className="flex items-start gap-1.5">
                    <MessageCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <span>
                      Your points deduct automatically and <strong>WhatsApp opens</strong> with a
                      pre-filled message &amp; redemption code (e.g. <code>PD-4K9A2</code>).
                    </span>
                  </li>
                  <li className="flex items-start gap-1.5">
                    <Gift className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <span>
                      Send your delivery address (or TnG phone) — we verify and order straight from
                      Shopee Malaysia to your doorstep!
                    </span>
                  </li>
                </ol>
              </div>
            </div>
          </div>
        </div>

        <div className="shrink-0 border-t border-[var(--color-divider)] bg-white px-5 py-3.5">
          <button
            type="button"
            onClick={requestClose}
            className="petdesk-pill motion-press w-full bg-[var(--color-primary)] py-2.5 text-sm font-extrabold text-white shadow-xs hover:bg-[var(--color-primary-hover)] cursor-pointer"
          >
            Got it — Let&apos;s Earn Points!
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
