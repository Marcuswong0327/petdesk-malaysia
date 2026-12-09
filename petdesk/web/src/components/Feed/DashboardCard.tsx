import { Link } from 'react-router-dom'
import { BellPlus, PenSquare } from 'lucide-react'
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

  return (
    <section className="petdesk-card p-5">
      <div className="flex items-center justify-between gap-3">
        <Link to="/profile" className="group flex items-center gap-3.5 min-w-0 focus:outline-none">
          <Avatar name={user.displayName} src={user.avatarUrl} size="lg" />
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
              {greeting}
            </p>
            <h2 className="truncate font-heading text-xl font-bold text-[var(--color-text)]">
              Hey, <span className="text-[var(--color-primary)] group-hover:underline">{firstName}</span>
            </h2>
            <p className="truncate text-xs text-[var(--color-text-soft)]">
              Share milestones &amp; ask fellow pet parents today!
            </p>
          </div>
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
          className="petdesk-pill flex flex-1 items-center justify-center gap-2 bg-[var(--color-primary)] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[var(--color-primary-hover)] cursor-pointer"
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
