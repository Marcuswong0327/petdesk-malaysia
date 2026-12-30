import { useCallback, type MouseEvent, type ReactNode } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import {
  Bell,
  CalendarDays,
  ChevronRight,
  Gift,
  Inbox,
  Megaphone,
  MessageCircle,
  MessageSquareHeart,
  MessageSquarePlus,
  PawPrint,
  Plus,
  Sparkles,
  UserRound,
  X,
} from 'lucide-react'
import {
  MegaphoneColorIcon,
  NavCalendarActiveIcon,
  NavCommunityActiveIcon,
  NavMessagesActiveIcon,
  NavMyPetsActiveIcon,
  NavProfileActiveIcon,
} from '../Icons/PetColorIcons'
import { useAuth } from '../../contexts/AuthContext'
import { useLanguage } from '../../contexts/LanguageContext'
import { useQuickAction } from '../../contexts/QuickActionContext'
import { useFeedback } from '../../contexts/FeedbackContext'
import { useNotifications } from '../../contexts/NotificationContext'
import { useAdminFeedbackUnreadCount } from '../../hooks/useAdminFeedbackUnreadCount'
import { useAdminPlusPendingCount } from '../../hooks/useAdminPlusPendingCount'
import { useDmUnreadCount } from '../../hooks/useDmStream'
import { normalizeNotificationTargetUrl } from '../../lib/quickActionDeepLink'
import { appUpdater, MANUAL_RELOAD_COOLDOWN_MS } from '../../lib/appUpdate'
import { QuickActionSheet } from '../ActionSheet/QuickActionSheet'
import { FeedbackSheet } from '../Feedback/FeedbackSheet'
import { NotificationDrawer } from '../Notifications/NotificationDrawer'
import { PushOnboardingSheet } from '../Notifications/PushOnboardingSheet'
import { PullToRefresh } from './PullToRefresh'

interface AppShellProps {
  children: ReactNode
  hideMobileNav?: boolean
}

const NAV_LINK_BASE =
  'motion-press flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-semibold'

export function AppShell({ children, hideMobileNav = false }: AppShellProps) {
  const { user } = useAuth()
  const { t } = useLanguage()
  const { openSheet, sheetOpen } = useQuickAction()
  const { openFeedback } = useFeedback()
  const { unreadCount, openDrawer, closeDrawer, foregroundToast, dismissForegroundToast } =
    useNotifications()
  const adminFeedbackUnreadCount = useAdminFeedbackUnreadCount()
  const adminPlusPendingCount = useAdminPlusPendingCount()
  const { totalBadgeCount: dmBadgeCount } = useDmUnreadCount()
  const location = useLocation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const handlePullRefresh = useCallback(async (): Promise<boolean> => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return false
    }
    try {
      const reloaded = await appUpdater.reloadIfUpdateAvailable({
        forceCheck: true,
        ignoreIdleCheck: true,
        cooldownMs: MANUAL_RELOAD_COOLDOWN_MS,
      })
      if (reloaded) {
        return true
      }
      await queryClient.refetchQueries({ type: 'active' }, { throwOnError: true })
      return true
    } catch {
      return false
    }
  }, [queryClient])

  const handleNavClick = useCallback(
    (event: MouseEvent<HTMLAnchorElement>, targetPath: string) => {
      if (
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        event.button !== 0
      ) {
        return
      }
      if (appUpdater.consumePendingUpdateForNavigation(targetPath)) {
        event.preventDefault()
      }
    },
    [],
  )

  return (
    <div className="min-h-screen bg-[var(--color-bg)]">
      {/* Desktop Left Sidebar (>= 768px) */}
      <aside className="print-hidden fixed inset-y-0 left-0 z-30 hidden w-64 flex-col justify-between border-r border-[var(--color-divider)] bg-white px-4 py-6 md:flex">
        <div>
          <div className="mb-8 flex items-center gap-2.5 px-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-[#FFA84C] to-[#F26B21] text-white shadow-sm">
              <PawPrint className="h-5 w-5" />
            </span>
            <p className="font-heading text-lg font-extrabold leading-tight text-[var(--color-text)]">
              Pet<span className="text-[var(--color-primary)]">Desk</span>
            </p>
          </div>

          <nav className="space-y-1.5">
            <NavLink
              to="/feed"
              onClick={(e) => handleNavClick(e, '/feed')}
              className={({ isActive }) =>
                `${NAV_LINK_BASE} ${
                  isActive
                    ? 'bg-[var(--color-primary-soft)] text-[var(--color-primary)]'
                    : 'text-[var(--color-text-soft)] hover:bg-[var(--color-bg)] hover:text-[var(--color-text)]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive ? (
                    <NavCommunityActiveIcon key="feed-active" className="motion-pop h-5 w-5 shrink-0" />
                  ) : (
                    <MessageSquareHeart className="h-5 w-5 shrink-0" />
                  )}
                  {t('nav.community')}
                </>
              )}
            </NavLink>

            <NavLink
              to="/calendar"
              onClick={(e) => handleNavClick(e, '/calendar')}
              className={({ isActive }) =>
                `${NAV_LINK_BASE} ${
                  isActive
                    ? 'bg-[var(--color-primary-soft)] text-[var(--color-primary)]'
                    : 'text-[var(--color-text-soft)] hover:bg-[var(--color-bg)] hover:text-[var(--color-text)]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive ? (
                    <NavCalendarActiveIcon key="cal-active" className="motion-pop h-5 w-5 shrink-0" />
                  ) : (
                    <CalendarDays className="h-5 w-5 shrink-0" />
                  )}
                  {t('nav.calendar')}
                </>
              )}
            </NavLink>

            <NavLink
              to="/messages"
              onClick={(e) => handleNavClick(e, '/messages')}
              className={({ isActive }) =>
                `${NAV_LINK_BASE} ${
                  isActive
                    ? 'bg-[var(--color-primary-soft)] text-[var(--color-primary)]'
                    : 'text-[var(--color-text-soft)] hover:bg-[var(--color-bg)] hover:text-[var(--color-text)]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive ? (
                    <NavMessagesActiveIcon key="msg-active" className="motion-pop h-5 w-5 shrink-0" />
                  ) : (
                    <MessageCircle className="h-5 w-5 shrink-0" />
                  )}
                  <span className="flex-1">{t('nav.messages')}</span>
                  {dmBadgeCount > 0 && (
                    <span className="rounded-full bg-[var(--color-primary)] px-2 py-0.5 text-[10px] font-extrabold text-white">
                      {dmBadgeCount > 99 ? '99+' : dmBadgeCount}
                    </span>
                  )}
                </>
              )}
            </NavLink>

            <NavLink
              to="/my-pets"
              onClick={(e) => handleNavClick(e, '/my-pets')}
              className={({ isActive }) =>
                `${NAV_LINK_BASE} ${
                  isActive
                    ? 'bg-[var(--color-primary-soft)] text-[var(--color-primary)]'
                    : 'text-[var(--color-text-soft)] hover:bg-[var(--color-bg)] hover:text-[var(--color-text)]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive ? (
                    <NavMyPetsActiveIcon key="pets-active" className="motion-pop h-5 w-5 shrink-0" />
                  ) : (
                    <PawPrint className="h-5 w-5 shrink-0" />
                  )}
                  {t('nav.myPets')}
                </>
              )}
            </NavLink>

            <NavLink
              to="/rewards"
              onClick={(e) => handleNavClick(e, '/rewards')}
              className={({ isActive }) =>
                `${NAV_LINK_BASE} ${
                  isActive
                    ? 'bg-[var(--color-primary-soft)] text-[var(--color-primary)]'
                    : 'text-[var(--color-text-soft)] hover:bg-[var(--color-bg)] hover:text-[var(--color-text)]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <Gift
                    className={`h-5 w-5 shrink-0 ${
                      isActive ? 'motion-pop text-[var(--color-primary)]' : ''
                    }`}
                  />
                  <span className="flex-1">{t('nav.rewards')}</span>
                  {(user?.pointsBalance ?? 0) > 0 && (
                    <span className="rounded-full bg-[var(--color-primary-soft)] px-2 py-0.5 text-[10px] font-extrabold text-[var(--color-primary)]">
                      {t('common.ptsValue', { count: user?.pointsBalance ?? 0 })}
                    </span>
                  )}
                </>
              )}
            </NavLink>

            <NavLink
              to="/profile"
              onClick={(e) => handleNavClick(e, '/profile')}
              className={({ isActive }) =>
                `${NAV_LINK_BASE} ${
                  isActive
                    ? 'bg-[var(--color-primary-soft)] text-[var(--color-primary)]'
                    : 'text-[var(--color-text-soft)] hover:bg-[var(--color-bg)] hover:text-[var(--color-text)]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive ? (
                    <NavProfileActiveIcon key="prof-active" className="motion-pop h-5 w-5 shrink-0" />
                  ) : (
                    <UserRound className="h-5 w-5 shrink-0" />
                  )}
                  {t('nav.profileSaved')}
                </>
              )}
            </NavLink>

            <button
              type="button"
              onClick={openDrawer}
              className={`${NAV_LINK_BASE} w-full justify-between text-[var(--color-text-soft)] hover:bg-[var(--color-bg)] hover:text-[var(--color-text)] cursor-pointer`}
            >
              <span className="flex items-center gap-3">
                <Bell className="h-5 w-5" />
                {t('nav.notifications')}
              </span>
              {unreadCount > 0 && (
                <span className="rounded-full bg-[var(--color-primary)] px-2 py-0.5 text-[11px] font-extrabold text-white">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={openFeedback}
              className={`${NAV_LINK_BASE} w-full text-[var(--color-text-soft)] hover:bg-[var(--color-bg)] hover:text-[var(--color-text)] cursor-pointer`}
            >
              <MessageSquarePlus className="h-5 w-5 shrink-0" />
              {t('nav.feedback')}
            </button>

            {user?.isAdmin && (
              <>
                <NavLink
                  to="/admin/broadcasts"
                  onClick={(e) => handleNavClick(e, '/admin/broadcasts')}
                  className={({ isActive }) =>
                    `${NAV_LINK_BASE} ${
                      isActive
                        ? 'bg-[var(--color-primary-soft)] text-[var(--color-primary)]'
                        : 'text-[var(--color-text-soft)] hover:bg-[var(--color-bg)] hover:text-[var(--color-text)]'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive ? (
                        <MegaphoneColorIcon key="admin-active" className="motion-pop h-5 w-5 shrink-0" />
                      ) : (
                        <Megaphone className="h-5 w-5 shrink-0" />
                      )}
                      Broadcast Studio
                    </>
                  )}
                </NavLink>
                <NavLink
                  to="/admin/referrals"
                  onClick={(e) => handleNavClick(e, '/admin/referrals')}
                  className={({ isActive }) =>
                    `${NAV_LINK_BASE} ${
                      isActive
                        ? 'bg-[var(--color-primary-soft)] text-[var(--color-primary)]'
                        : 'text-[var(--color-text-soft)] hover:bg-[var(--color-bg)] hover:text-[var(--color-text)]'
                    }`
                  }
                >
                  <Gift className="h-5 w-5 shrink-0" />
                  Referrals
                </NavLink>
                <NavLink
                  to="/admin/rewards"
                  onClick={(e) => handleNavClick(e, '/admin/rewards')}
                  className={({ isActive }) =>
                    `${NAV_LINK_BASE} ${
                      isActive
                        ? 'bg-[var(--color-primary-soft)] text-[var(--color-primary)]'
                        : 'text-[var(--color-text-soft)] hover:bg-[var(--color-bg)] hover:text-[var(--color-text)]'
                    }`
                  }
                >
                  <Gift className="h-5 w-5 shrink-0" />
                  Rewards Admin
                </NavLink>
                <NavLink
                  to="/admin/plus"
                  onClick={(e) => handleNavClick(e, '/admin/plus')}
                  className={({ isActive }) =>
                    `${NAV_LINK_BASE} justify-between ${
                      isActive
                        ? 'bg-[var(--color-primary-soft)] text-[var(--color-primary)]'
                        : 'text-[var(--color-text-soft)] hover:bg-[var(--color-bg)] hover:text-[var(--color-text)]'
                    }`
                  }
                >
                  <span className="flex items-center gap-3">
                    <Sparkles className="h-5 w-5 shrink-0" />
                    Plus Admin
                  </span>
                  {adminPlusPendingCount > 0 && (
                    <span className="rounded-full bg-[var(--color-primary)] px-2 py-0.5 text-[11px] font-extrabold text-[#ffffff]">
                      {adminPlusPendingCount > 99 ? '99+' : adminPlusPendingCount}
                    </span>
                  )}
                </NavLink>
                <NavLink
                  to="/admin/feedback"
                  onClick={(e) => handleNavClick(e, '/admin/feedback')}
                  className={({ isActive }) =>
                    `${NAV_LINK_BASE} justify-between ${
                      isActive
                        ? 'bg-[var(--color-primary-soft)] text-[var(--color-primary)]'
                        : 'text-[var(--color-text-soft)] hover:bg-[var(--color-bg)] hover:text-[var(--color-text)]'
                    }`
                  }
                >
                  <span className="flex items-center gap-3">
                    <Inbox className="h-5 w-5 shrink-0" />
                    Feedback Admin
                  </span>
                  {adminFeedbackUnreadCount > 0 && (
                    <span className="rounded-full bg-[var(--color-primary)] px-2 py-0.5 text-[11px] font-extrabold text-white">
                      {adminFeedbackUnreadCount > 99 ? '99+' : adminFeedbackUnreadCount}
                    </span>
                  )}
                </NavLink>
              </>
            )}
          </nav>

          <button
            type="button"
            onClick={() => openSheet({ initialView: 'quick-logs' })}
            className="petdesk-pill motion-press mt-6 flex w-full items-center justify-center gap-2 bg-[var(--color-primary)] px-4 py-3 text-sm font-bold text-white shadow-sm hover:bg-[var(--color-primary-hover)] cursor-pointer"
          >
            <Plus className="h-5 w-5" />
            {t('nav.quickLogReminder')}
          </button>
        </div>

        <p className="px-3 text-[11px] text-[var(--color-text-muted)]">
          {t('nav.footerVersion')}
        </p>
      </aside>

      {/* Main Content Area with smooth page-change entrance animation & mobile pull-to-refresh */}
      <PullToRefresh onRefresh={handlePullRefresh}>
        <main className={`md:pl-64 print:pl-0 print:pb-0 ${hideMobileNav ? '' : 'pb-24 md:pb-8'}`}>
          <div
            key={location.pathname}
            className="motion-page-enter mx-auto max-w-3xl px-3 py-4 sm:px-6 print:max-w-none print:p-0"
          >
            {children}
          </div>
        </main>
      </PullToRefresh>

      {/* Mobile 5-Slot Bottom Nav (< 768px) */}
      {!hideMobileNav && (
        <nav
          aria-label={t('nav.primaryNavAria')}
          className="print-hidden fixed inset-x-0 bottom-0 z-30 border-t border-[var(--color-divider)] bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
        >
          <div className="mx-auto grid max-w-lg grid-cols-5 items-center px-2 py-2">
            <NavLink
              to="/feed"
              onClick={(e) => handleNavClick(e, '/feed')}
              className={({ isActive }) =>
                `motion-press flex flex-col items-center gap-0.5 py-1 text-[11px] font-semibold ${
                  isActive ? 'text-[var(--color-primary)]' : 'text-[var(--color-text-muted)]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive ? (
                    <NavCommunityActiveIcon key="m-feed-active" className="motion-pop h-6 w-6" />
                  ) : (
                    <MessageSquareHeart className="h-5 w-5" />
                  )}
                  <span className="truncate">{t('nav.community')}</span>
                </>
              )}
            </NavLink>

            <NavLink
              to="/calendar"
              onClick={(e) => handleNavClick(e, '/calendar')}
              className={({ isActive }) =>
                `motion-press flex flex-col items-center gap-0.5 py-1 text-[11px] font-semibold ${
                  isActive ? 'text-[var(--color-primary)]' : 'text-[var(--color-text-muted)]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive ? (
                    <NavCalendarActiveIcon key="m-cal-active" className="motion-pop h-6 w-6" />
                  ) : (
                    <CalendarDays className="h-5 w-5" />
                  )}
                  <span className="truncate">{t('nav.calendar')}</span>
                </>
              )}
            </NavLink>

            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => openSheet({ initialView: 'quick-logs' })}
                aria-label={t('nav.openQuickLogsAria')}
                className="motion-press -mt-7 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-[#FFA84C] to-[#F26B21] text-white shadow-lg ring-4 ring-[var(--color-bg)] cursor-pointer"
              >
                <Plus
                  className={`h-7 w-7 transition-transform duration-300 ${
                    sheetOpen ? 'rotate-45' : 'rotate-0'
                  }`}
                />
              </button>
            </div>

            <NavLink
              to="/messages"
              onClick={(e) => handleNavClick(e, '/messages')}
              className={({ isActive }) =>
                `motion-press flex flex-col items-center gap-0.5 py-1 text-[11px] font-semibold ${
                  isActive ? 'text-[var(--color-primary)]' : 'text-[var(--color-text-muted)]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span className="relative inline-flex">
                    {isActive ? (
                      <NavMessagesActiveIcon key="m-msg-active" className="motion-pop h-6 w-6" />
                    ) : (
                      <MessageCircle className="h-5 w-5" />
                    )}
                    {dmBadgeCount > 0 && (
                      <span className="absolute -right-2 -top-1 flex min-w-[16px] items-center justify-center rounded-full bg-[var(--color-primary)] px-1 text-[9px] font-extrabold leading-4 text-white ring-2 ring-[var(--color-surface)]">
                        {dmBadgeCount > 99 ? '99+' : dmBadgeCount}
                      </span>
                    )}
                  </span>
                  <span className="truncate">{t('nav.messagesShort')}</span>
                </>
              )}
            </NavLink>

            <NavLink
              to="/profile"
              onClick={(e) => handleNavClick(e, '/profile')}
              className={({ isActive }) =>
                `motion-press flex flex-col items-center gap-0.5 py-1 text-[11px] font-semibold ${
                  isActive ? 'text-[var(--color-primary)]' : 'text-[var(--color-text-muted)]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive ? (
                    <NavProfileActiveIcon key="m-prof-active" className="motion-pop h-6 w-6" />
                  ) : (
                    <UserRound className="h-5 w-5" />
                  )}
                  <span className="truncate">{t('nav.profileShort')}</span>
                </>
              )}
            </NavLink>
          </div>
        </nav>
      )}

      {/* Live foreground FCM pop-out banner (always above drawers/sheets so users can tap immediately) */}
      {foregroundToast && (
        <div className="motion-dropdown-enter fixed right-3 top-[max(0.75rem,env(safe-area-inset-top))] left-3 z-[60] mx-auto max-w-sm rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3.5 shadow-xl sm:left-auto">
          <div className="flex items-start gap-3">
            <img
              src="/icons/icon-192.png"
              alt=""
              className="h-9 w-9 shrink-0 rounded-xl shadow-xs"
            />
            <button
              type="button"
              onClick={() => {
                const resolved = normalizeNotificationTargetUrl(foregroundToast.url)
                dismissForegroundToast()
                closeDrawer()
                if (resolved.externalUrl) {
                  window.open(resolved.externalUrl, '_blank', 'noopener,noreferrer')
                } else {
                  navigate(resolved.internalPath ?? '/feed')
                }
              }}
              className="motion-press min-w-0 flex-1 text-left cursor-pointer"
            >
              <div className="flex items-center gap-1">
                <p className="truncate text-xs font-extrabold text-[var(--color-text)]">
                  {foregroundToast.title}
                </p>
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--color-primary)]" />
              </div>
              {foregroundToast.body && (
                <p className="mt-0.5 line-clamp-2 text-xs text-[var(--color-text-soft)]">
                  {foregroundToast.body}
                </p>
              )}
            </button>
            <button
              type="button"
              onClick={dismissForegroundToast}
              aria-label={t('nav.dismissToastAria')}
              className="motion-press rounded-full p-1 text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      <QuickActionSheet />
      <FeedbackSheet />
      <NotificationDrawer />
      <PushOnboardingSheet />
    </div>
  )
}
