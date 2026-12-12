import { Link } from 'react-router-dom'
import { BellPlus, Flame, Gift, PenSquare } from 'lucide-react'
import type { UserProfile } from '../../lib/api'
import { getGreeting } from '../../lib/time'
import { Avatar } from '../Common/Avatar'

interface DashboardCardProps {
  user: UserProfile
  onOpenCompose: () => void
  onOpenReminder: () => void
}

export function DashboardCard({ user, onOpenCompose, onOpenReminder }: DashboardCardProps) {
  const firstName = user.displayName.split(/\s+/)[0] || user.displayName
  const greeting = getGreeting()
  const points = user.pointsBalance ?? 0
  const streak = user.currentStreak ?? 0

  return (
    <section className="petdesk-card p-5">
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex items-center gap-3.5 min-w-0">
          <Avatar name={user.displayName} src={user.avatarUrl} size="lg" />
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
              {greeting}
            </p>
            <h2 className="truncate font-heading text-xl font-bold text-[var(--color-text)]">
              Hey, <span className="text-[var(--color-primary)]">{firstName}</span>
            </h2>
            <p className="truncate text-xs text-[var(--color-text-soft)]">
              Share milestones &amp; ask fellow pet parents today!
            </p>
          </div>
        </div>

        <Link
          to="/rewards"
          aria-label="Open PetDesk Rewards"
          className="petdesk-pill motion-press inline-flex shrink-0 items-center gap-1.5 border border-orange-200 bg-gradient-to-r from-[#FFF6EB] to-[#FFEDD8] px-2.5 py-1.5 text-[11px] font-extrabold text-[var(--color-primary)] shadow-2xs hover:border-[var(--color-primary)] dark:border-orange-500/35 dark:from-[#33241B] dark:to-[#2B1F18]"
        >
          <Gift className="h-3.5 w-3.5 shrink-0" />
          <span>{points} pts</span>
          <span className="text-orange-300 dark:text-orange-500/50">·</span>
          <Flame className="h-3.5 w-3.5 shrink-0 text-amber-500 dark:text-amber-400" />
          <span>{streak}d</span>
        </Link>
      </div>

      {/* Compact Personal Stats */}
      <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-[var(--color-cream-soft)] p-3 text-center">
        <Link
          to="/profile"
          className="rounded-xl py-1 transition hover:bg-white/75"
        >
          <p className="font-heading text-lg font-bold text-[var(--color-primary)]">
            {user.postsCount}
          </p>
          <p className="text-xs font-semibold text-[var(--color-text-soft)]">Posts</p>
        </Link>
        <Link
          to="/profile?tab=saved"
          className="rounded-xl py-1 transition hover:bg-white/75"
        >
          <p className="font-heading text-lg font-bold text-[var(--color-accent-dark)]">
            {user.savedCount ?? 0}
          </p>
          <p className="text-xs font-semibold text-[var(--color-text-soft)]">Saved</p>
        </Link>
        <Link
          to="/feed?tab=following"
          className="rounded-xl py-1 transition hover:bg-white/75"
        >
          <p className="font-heading text-lg font-bold text-[var(--color-secondary-hover)]">
            {user.followingCount}
          </p>
          <p className="text-xs font-semibold text-[var(--color-text-soft)]">Following</p>
        </Link>
      </div>

      {/* Quick Actions */}
      <div className="mt-4 flex flex-wrap gap-2.5">
        <button
          type="button"
          onClick={onOpenCompose}
          className="motion-press petdesk-pill flex flex-1 items-center justify-center gap-2 bg-[var(--color-primary)] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[var(--color-primary-hover)] cursor-pointer"
        >
          <PenSquare className="h-4 w-4" />
          New Post
        </button>
        <button
          type="button"
          onClick={onOpenReminder}
          className="petdesk-pill flex flex-1 items-center justify-center gap-2 border-2 border-[var(--color-secondary)] bg-white px-4 py-2.5 text-sm font-semibold text-[var(--color-text)] transition hover:bg-[var(--color-secondary-soft)] cursor-pointer"
        >
          <BellPlus className="h-4 w-4 text-[var(--color-secondary-hover)]" />
          Schedule Care
        </button>
      </div>
    </section>
  )
}
