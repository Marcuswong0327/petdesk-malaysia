import type { ReactNode } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import {
  CalendarDays,
  Images,
  MessageSquareHeart,
  PawPrint,
  Plus,
  UserRound,
} from 'lucide-react'
import { useQuickAction } from '../../contexts/QuickActionContext'
import { QuickActionSheet } from '../ActionSheet/QuickActionSheet'

interface AppShellProps {
  children: ReactNode
  hideMobileNav?: boolean
}

const NAV_LINK_BASE =
  'motion-press flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-semibold'

export function AppShell({ children, hideMobileNav = false }: AppShellProps) {
  const { openSheet, sheetOpen } = useQuickAction()
  const location = useLocation()

  return (
    <div className="min-h-screen bg-[var(--color-bg)]">
      {/* Desktop Left Sidebar (>= 768px) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col justify-between border-r border-[var(--color-divider)] bg-white px-4 py-6 md:flex">
        <div>
          <div className="mb-8 flex items-center gap-2.5 px-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--color-primary)] text-[var(--color-cream)] shadow-sm">
              <PawPrint className="h-5 w-5" />
            </span>
            <div>
              <p className="font-heading text-lg font-extrabold leading-tight text-[var(--color-text)]">
                Pet<span className="text-[var(--color-primary)]">Desk</span>
              </p>
              <p className="text-[11px] font-semibold text-[var(--color-text-muted)]">
                Pet Parents Community
              </p>
            </div>
          </div>

          <nav className="space-y-1.5">
            <NavLink
              to="/feed"
              className={({ isActive }) =>
                `${NAV_LINK_BASE} ${
                  isActive
                    ? 'bg-[var(--color-primary-soft)] text-[var(--color-primary)]'
                    : 'text-[var(--color-text-soft)] hover:bg-[var(--color-bg)] hover:text-[var(--color-text)]'
                }`
              }
            >
              <MessageSquareHeart className="h-5 w-5" />
              Community
            </NavLink>

            <NavLink
              to="/calendar"
              className={({ isActive }) =>
                `${NAV_LINK_BASE} ${
                  isActive
                    ? 'bg-[var(--color-primary-soft)] text-[var(--color-primary)]'
                    : 'text-[var(--color-text-soft)] hover:bg-[var(--color-bg)] hover:text-[var(--color-text)]'
                }`
              }
            >
              <CalendarDays className="h-5 w-5" />
              Calendar
            </NavLink>

            <NavLink
              to="/gallery"
              className={({ isActive }) =>
                `${NAV_LINK_BASE} ${
                  isActive
                    ? 'bg-[var(--color-primary-soft)] text-[var(--color-primary)]'
                    : 'text-[var(--color-text-soft)] hover:bg-[var(--color-bg)] hover:text-[var(--color-text)]'
                }`
              }
            >
              <Images className="h-5 w-5" />
              Growth Gallery
            </NavLink>

            <NavLink
              to="/profile"
              className={({ isActive }) =>
                `${NAV_LINK_BASE} ${
                  isActive
                    ? 'bg-[var(--color-primary-soft)] text-[var(--color-primary)]'
                    : 'text-[var(--color-text-soft)] hover:bg-[var(--color-bg)] hover:text-[var(--color-text)]'
                }`
              }
            >
              <UserRound className="h-5 w-5" />
              Profile &amp; Saved
            </NavLink>
          </nav>

          <button
            type="button"
            onClick={() => openSheet({ initialView: 'quick-logs' })}
            className="petdesk-pill motion-press mt-6 flex w-full items-center justify-center gap-2 bg-[var(--color-primary)] px-4 py-3 text-sm font-bold text-white shadow-sm hover:bg-[var(--color-primary-hover)] cursor-pointer"
          >
            <Plus className="h-5 w-5" />
            Quick Log &amp; Reminder
          </button>
        </div>

        <p className="px-3 text-[11px] text-[var(--color-text-muted)]">
          PetDesk v2.0 · Malaysia
        </p>
      </aside>

      {/* Main Content Area with smooth page-change entrance animation */}
      <main className={`md:pl-64 ${hideMobileNav ? '' : 'pb-24 md:pb-8'}`}>
        <div
          key={location.pathname}
          className="motion-page-enter mx-auto max-w-3xl px-3 py-4 sm:px-6"
        >
          {children}
        </div>
      </main>

      {/* Mobile 5-Slot Bottom Nav (< 768px) */}
      {!hideMobileNav && (
        <nav
          aria-label="Primary navigation"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--color-divider)] bg-white/95 backdrop-blur md:hidden"
        >
          <div className="mx-auto grid max-w-lg grid-cols-5 items-center px-2 py-2">
            <NavLink
              to="/feed"
              className={({ isActive }) =>
                `motion-press flex flex-col items-center gap-0.5 py-1 text-[11px] font-semibold ${
                  isActive ? 'text-[var(--color-primary)]' : 'text-[var(--color-text-muted)]'
                }`
              }
            >
              <MessageSquareHeart className="h-5 w-5" />
              <span>Community</span>
            </NavLink>

            <NavLink
              to="/calendar"
              className={({ isActive }) =>
                `motion-press flex flex-col items-center gap-0.5 py-1 text-[11px] font-semibold ${
                  isActive ? 'text-[var(--color-primary)]' : 'text-[var(--color-text-muted)]'
                }`
              }
            >
              <CalendarDays className="h-5 w-5" />
              <span>Calendar</span>
            </NavLink>

            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => openSheet({ initialView: 'quick-logs' })}
                aria-label="Open Quick Logs and Reminders"
                className="motion-press -mt-7 flex h-14 w-14 items-center justify-center rounded-full bg-[var(--color-primary)] text-white shadow-lg ring-4 ring-[var(--color-bg)] cursor-pointer"
              >
                <Plus
                  className={`h-7 w-7 transition-transform duration-300 ${
                    sheetOpen ? 'rotate-45' : 'rotate-0'
                  }`}
                />
              </button>
            </div>

            <NavLink
              to="/gallery"
              className={({ isActive }) =>
                `motion-press flex flex-col items-center gap-0.5 py-1 text-[11px] font-semibold ${
                  isActive ? 'text-[var(--color-primary)]' : 'text-[var(--color-text-muted)]'
                }`
              }
            >
              <Images className="h-5 w-5" />
              <span>Gallery</span>
            </NavLink>

            <NavLink
              to="/profile"
              className={({ isActive }) =>
                `motion-press flex flex-col items-center gap-0.5 py-1 text-[11px] font-semibold ${
                  isActive ? 'text-[var(--color-primary)]' : 'text-[var(--color-text-muted)]'
                }`
              }
            >
              <UserRound className="h-5 w-5" />
              <span>Profile</span>
            </NavLink>
          </div>
        </nav>
      )}

      <QuickActionSheet />
    </div>
  )
}
