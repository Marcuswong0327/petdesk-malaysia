import { useEffect, type ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { useAuth } from './contexts/AuthContext'
import {
  capturePendingReferralCode,
  extractReferralCodeFromUrl,
  isValidReferralCode,
  normalizeReferralCode,
} from './lib/referral'
import {
  capturePendingAuthRedirect,
  clearPendingAuthRedirect,
} from './lib/quickActionDeepLink'
import { LoginPage } from './pages/LoginPage'
import { FeedPage } from './pages/FeedPage'
import { PostDetailPage } from './pages/PostDetailPage'
import { CalendarPage } from './pages/CalendarPage'
import { GalleryPage } from './pages/GalleryPage'
import { ProfilePage } from './pages/ProfilePage'
import { RewardsPage } from './pages/RewardsPage'
import { UserProfilePage } from './pages/UserProfilePage'
import { AdminBroadcastPage } from './pages/AdminBroadcastPage'
import { AdminReferralsPage } from './pages/AdminReferralsPage'
import { AdminRewardsPage } from './pages/AdminRewardsPage'

function ReferralCaptureRoute() {
  const { code } = useParams<{ code: string }>()
  const { isAuthenticated, isLoading } = useAuth()
  const normalized = normalizeReferralCode(code)
  const captured = isValidReferralCode(normalized) ? normalized : null

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--color-bg)]">
        <Loader2 className="h-7 w-7 animate-spin text-[var(--color-primary)]" />
      </div>
    )
  }

  if (isAuthenticated) {
    return <Navigate to="/feed" replace />
  }

  return (
    <Navigate
      to={captured ? `/login?ref=${encodeURIComponent(captured)}` : '/login'}
      replace
    />
  )
}

function ProtectedRoute({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth()
  const location = useLocation()

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--color-bg)]">
        <Loader2 className="h-7 w-7 animate-spin text-[var(--color-primary)]" />
      </div>
    )
  }

  if (!isAuthenticated) {
    capturePendingAuthRedirect(`${location.pathname}${location.search}`)
    const refCode = extractReferralCodeFromUrl(location.pathname, location.search)
    return (
      <Navigate
        to={refCode ? `/login?ref=${encodeURIComponent(refCode)}` : '/login'}
        replace
      />
    )
  }

  return <>{children}</>
}

export default function App() {
  const location = useLocation()
  const { isAuthenticated, isLoading } = useAuth()

  // External sync: clear any consumed post-login redirect once on an authenticated route
  useEffect(() => {
    if (isLoading || !isAuthenticated || location.pathname === '/login') return
    clearPendingAuthRedirect()
  }, [isAuthenticated, isLoading, location.pathname])

  // External sync: capture ?ref=CODE on any landing URL for signed-out visitors only
  useEffect(() => {
    if (isLoading || isAuthenticated) return
    const code = extractReferralCodeFromUrl(location.pathname, location.search)
    if (code) {
      capturePendingReferralCode(code)
    }
  }, [isAuthenticated, isLoading, location.pathname, location.search])

  return (
    <Routes>
      <Route path="/r/:code" element={<ReferralCaptureRoute />} />
      <Route path="/login" element={<LoginPage />} />
      <Route
        path="/feed"
        element={
          <ProtectedRoute>
            <FeedPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/posts/:postId"
        element={
          <ProtectedRoute>
            <PostDetailPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/calendar"
        element={
          <ProtectedRoute>
            <CalendarPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/gallery"
        element={
          <ProtectedRoute>
            <GalleryPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/rewards"
        element={
          <ProtectedRoute>
            <RewardsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/profile"
        element={
          <ProtectedRoute>
            <ProfilePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/users/:userId"
        element={
          <ProtectedRoute>
            <UserProfilePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/broadcasts"
        element={
          <ProtectedRoute>
            <AdminBroadcastPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/referrals"
        element={
          <ProtectedRoute>
            <AdminReferralsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/rewards"
        element={
          <ProtectedRoute>
            <AdminRewardsPage />
          </ProtectedRoute>
        }
      />
      <Route path="*" element={<Navigate to="/feed" replace />} />
    </Routes>
  )
}
