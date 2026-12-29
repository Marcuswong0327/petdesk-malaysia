import { lazy, Suspense, useEffect, type ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom'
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
import { dismissBootSplash } from './lib/loadingTips'
import { appUpdater } from './lib/appUpdate'
import { AppLoadingScreen } from './components/Common/AppLoadingScreen'
import { LoginPage } from './pages/LoginPage'
import { FeedPage } from './pages/FeedPage'

const PostDetailPage = lazy(() =>
  import('./pages/PostDetailPage').then((m) => ({ default: m.PostDetailPage })),
)
const CalendarPage = lazy(() =>
  import('./pages/CalendarPage').then((m) => ({ default: m.CalendarPage })),
)
const MyPetsPage = lazy(() =>
  import('./pages/MyPetsPage').then((m) => ({ default: m.MyPetsPage })),
)
const MessagesPage = lazy(() =>
  import('./pages/MessagesPage').then((m) => ({ default: m.MessagesPage })),
)
const ChatThreadPage = lazy(() =>
  import('./pages/ChatThreadPage').then((m) => ({ default: m.ChatThreadPage })),
)
const ProfilePage = lazy(() =>
  import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage })),
)
const RewardsPage = lazy(() =>
  import('./pages/RewardsPage').then((m) => ({ default: m.RewardsPage })),
)
const UserProfilePage = lazy(() =>
  import('./pages/UserProfilePage').then((m) => ({ default: m.UserProfilePage })),
)
const JoinPetPage = lazy(() =>
  import('./pages/JoinPetPage').then((m) => ({ default: m.JoinPetPage })),
)
const VetSummaryPage = lazy(() =>
  import('./pages/VetSummaryPage').then((m) => ({ default: m.VetSummaryPage })),
)
const PublicVetSummaryPage = lazy(() =>
  import('./pages/PublicVetSummaryPage').then((m) => ({ default: m.PublicVetSummaryPage })),
)
const PublicPetGalleryPage = lazy(() =>
  import('./pages/PublicPetGalleryPage').then((m) => ({ default: m.PublicPetGalleryPage })),
)
const VaultPage = lazy(() =>
  import('./pages/VaultPage').then((m) => ({ default: m.VaultPage })),
)
const PlusPage = lazy(() =>
  import('./pages/PlusPage').then((m) => ({ default: m.PlusPage })),
)
const AdminBroadcastPage = lazy(() =>
  import('./pages/AdminBroadcastPage').then((m) => ({ default: m.AdminBroadcastPage })),
)
const AdminReferralsPage = lazy(() =>
  import('./pages/AdminReferralsPage').then((m) => ({ default: m.AdminReferralsPage })),
)
const AdminRewardsPage = lazy(() =>
  import('./pages/AdminRewardsPage').then((m) => ({ default: m.AdminRewardsPage })),
)
const AdminFeedbackPage = lazy(() =>
  import('./pages/AdminFeedbackPage').then((m) => ({ default: m.AdminFeedbackPage })),
)
const AdminPlusPage = lazy(() =>
  import('./pages/AdminPlusPage').then((m) => ({ default: m.AdminPlusPage })),
)

function BootSplashDismissal({ ready }: { ready: boolean }) {
  // External DOM sync: fade out the pre-React index.html boot splash once auth & route are ready
  useEffect(() => {
    if (!ready) return
    const frame = window.requestAnimationFrame(() => {
      dismissBootSplash()
    })
    return () => {
      window.cancelAnimationFrame(frame)
    }
  }, [ready])

  return null
}

function ReferralCaptureRoute() {
  const { code } = useParams<{ code: string }>()
  const { user, isAuthenticated, isLoading } = useAuth()
  const normalized = normalizeReferralCode(code)
  const captured = isValidReferralCode(normalized) ? normalized : null

  if (isLoading) {
    return <AppLoadingScreen />
  }

  if (isAuthenticated) {
    const canOfferApply =
      Boolean(captured) &&
      !user?.referredById &&
      normalizeReferralCode(user?.referralCode) !== captured
    if (canOfferApply && captured) {
      return (
        <Navigate
          to={`/rewards?tab=referrals&applyRef=${encodeURIComponent(captured)}`}
          replace
        />
      )
    }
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
    return <AppLoadingScreen />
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

  // External browser lifecycle sync: auto-check & apply new deployed PWA versions
  useEffect(() => {
    return appUpdater.startLifecycleListeners()
  }, [])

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
    <Suspense fallback={<AppLoadingScreen />}>
      <BootSplashDismissal ready={!isLoading} />
      <Routes>
        <Route path="/r/:code" element={<ReferralCaptureRoute />} />
        <Route path="/vet-summary/:token" element={<PublicVetSummaryPage />} />
        <Route path="/gallery/public/:petId" element={<PublicPetGalleryPage />} />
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
          path="/messages"
          element={
            <ProtectedRoute>
              <MessagesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/messages/:conversationId"
          element={
            <ProtectedRoute>
              <ChatThreadPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/my-pets"
          element={
            <ProtectedRoute>
              <MyPetsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/gallery"
          element={
            <ProtectedRoute>
              <Navigate to="/my-pets" replace />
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
          path="/join-pet/:code"
          element={
            <ProtectedRoute>
              <JoinPetPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/pets/:petId/vet-summary"
          element={
            <ProtectedRoute>
              <VetSummaryPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/vault"
          element={
            <ProtectedRoute>
              <VaultPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/plus"
          element={
            <ProtectedRoute>
              <PlusPage />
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
        <Route
          path="/admin/feedback"
          element={
            <ProtectedRoute>
              <AdminFeedbackPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/plus"
          element={
            <ProtectedRoute>
              <AdminPlusPage />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<Navigate to="/feed" replace />} />
      </Routes>
    </Suspense>
  )
}
