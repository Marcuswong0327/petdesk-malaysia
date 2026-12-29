import { compressPhotoFile, type CompressionOptions } from './imageCompression'
import type { LanguageCode } from './i18n'
import type { ThemePreference } from './theme'

export interface UserProfile {
  id: string
  firebaseUid: string
  email: string | null
  displayName: string
  avatarUrl: string | null
  bio: string | null
  postsCount: number
  followersCount: number
  followingCount: number
  plan?: string
  planInterval?: string | null
  planExpiresAt?: string | null
  locale?: LanguageCode
  theme?: ThemePreference
  referralCode?: string | null
  referredById?: string | null
  pointsBalance?: number
  currentStreak?: number
  longestStreak?: number
  lastStreakDate?: string | null
  isAdmin?: boolean
  savedCount?: number
  likesAndCollectionsCount?: number
}

export type FraudFlagCode = 'SHARED_PUSH_DEVICE' | 'DISPOSABLE_EMAIL'

export interface RewardEarnedSummary {
  pointsAwarded: number
  habitKey?: 'CARE_LOG' | 'REMINDER'
  habitPoints: number
  streakPoints: number
  starterPoints: number
  currentStreak: number
  cycleDay: number
  pointsBalance: number
}

export interface StarterTaskItem {
  key: 'ADD_HOMESCREEN' | 'ENABLE_NOTIFICATIONS' | 'CREATE_PET' | 'FIRST_PHOTO_POST' | 'FIRST_LIKE'
  title: string
  description: string
  points: number
  completed: boolean
  subtasks?: {
    commented: boolean
    liked: boolean
  }
}

export interface DailyHabitItem {
  key: 'CARE_LOG' | 'REMINDER'
  title: string
  description: string
  points: number
  completedToday: boolean
}

export interface ReferralMilestoneItem {
  target: number
  bonusPoints: number
  label: string
  achieved: boolean
}

export type RewardCategory = 'CAT' | 'DOG' | 'UNIVERSAL'
export type RedemptionStatus = 'PENDING' | 'APPROVED' | 'SHIPPED' | 'REJECTED'

export interface RewardCatalogItem {
  id: string
  slug: string
  title: string
  description: string
  category: RewardCategory
  imageUrl: string | null
  pointsCost: number
  rmValue: number
  rmFormatted: string
  monthlyCap: number
  stockRemaining: number
  sortOrder: number
}

export interface UserRedemptionItem {
  id: string
  code: string
  pointsSpent: number
  status: RedemptionStatus
  trackingNumber: string | null
  adminNote: string | null
  createdAt: string
  reviewedAt: string | null
  item: {
    id: string
    slug: string
    title: string
    category: RewardCategory
  }
  whatsappUrl: string
}

export interface PointLedgerItem {
  id: string
  delta: number
  type: string
  metadata: Record<string, unknown> | null
  createdAt: string
}

export interface RewardsOverviewResponse {
  pointsBalance: number
  rmValue: number
  rmFormatted: string
  conversionRate: { points: number; rm: number }
  todayDateKey: string
  streak: {
    currentStreak: number
    longestStreak: number
    activeToday: boolean
    cycleDay: number
    cycleRewards: number[]
  }
  starterKit: {
    tasks: StarterTaskItem[]
    completedCount: number
    totalCount: number
    bonusPoints: number
    bonusAwarded: boolean
    totalPossiblePoints: number
  }
  dailyHabits: {
    dateKey: string
    items: DailyHabitItem[]
    completedCount: number
    totalCount: number
    maxDailyPoints: number
  }
  referralProgress: {
    referralCode: string | null
    qualifiedCount: number
    pointsPerQualified: number
    milestones: ReferralMilestoneItem[]
  }
  catalog: RewardCatalogItem[]
  redemptions: UserRedemptionItem[]
  recentLedger: PointLedgerItem[]
}

export interface AdminRewardCatalogItem extends Omit<RewardCatalogItem, 'rmFormatted'> {
  isActive: boolean
  shopeeReferenceUrl: string | null
  createdAt: string
  updatedAt: string
}

export interface AdminRewardsOverview {
  totals: {
    totalPointsIssued: number
    activeRedeemedPoints: number
    activeRedeemedRm: number
    pendingCount: number
    approvedCount: number
    shippedCount: number
    rejectedCount: number
  }
  items: AdminRewardCatalogItem[]
}

export interface AdminRedemptionRow {
  id: string
  code: string
  pointsSpent: number
  rmValue: number
  status: RedemptionStatus
  trackingNumber: string | null
  adminNote: string | null
  createdAt: string
  reviewedAt: string | null
  user: {
    id: string
    displayName: string
    email: string | null
    referralCode: string | null
    pointsBalance: number
    currentStreak: number
    fraudFlags: FraudFlagCode[]
    sharedDeviceUserNames: string[]
  }
  item: {
    id: string
    slug: string
    title: string
    category: RewardCategory
    shopeeReferenceUrl: string | null
  }
}

export interface ReferrerSummary {
  id: string
  displayName: string
  referralCode: string
}

export interface MyReferralSummary {
  referralCode: string | null
  referredBy: ReferrerSummary | null
  referredAt: string | null
  canApplyReferral: boolean
  stats: {
    signupsCount: number
    addedToHomeScreenCount: number
    notificationsOnCount: number
    createdPetCount: number
    sharedPostCount: number
    commentedAndLikedCount: number
    qualifiedCount: number
  }
}

export interface MyReferredUserItem {
  id: string
  displayName: string
  avatarUrl: string | null
  createdAt: string
  referredAt: string | null
  addedToHomeScreen: boolean
  notificationsOn: boolean
  createdPet: boolean
  sharedPost: boolean
  commentedPost: boolean
  likedPost: boolean
  commentedAndLikedPost: boolean
  completedTasksCount: number
  isQualified: boolean
}

export interface AdminReferrerRow {
  referrerId: string
  displayName: string
  email: string | null
  referralCode: string | null
  createdAt: string
  signupsCount: number
  addedToHomeScreenCount: number
  notificationsOnCount: number
  createdPetCount: number
  sharedPostCount: number
  commentedPostCount: number
  likedPostCount: number
  commentedAndLikedCount: number
  qualifiedCount: number
  fraudFlags: FraudFlagCode[]
  flaggedReferredCount: number
}

export interface AdminReferralOverview {
  totals: {
    totalReferrers: number
    totalReferredSignups: number
    totalAddedToHomeScreen: number
    totalNotificationsOn: number
    totalCreatedPet: number
    totalSharedPost: number
    totalCommentedAndLiked: number
    totalQualified: number
  }
  items: AdminReferrerRow[]
  totalCount: number
}

export interface AdminReferredUserDetail {
  id: string
  displayName: string
  email: string | null
  createdAt: string
  referredAt: string | null
  pwaInstalledAt: string | null
  pushEnabledAt: string | null
  pushPermission: string | null
  lastClientEnv: string | null
  addedToHomeScreen: boolean
  notificationsOn: boolean
  createdPet: boolean
  sharedPost: boolean
  commentedPost: boolean
  likedPost: boolean
  commentedAndLikedPost: boolean
  completedTasksCount: number
  isQualified: boolean
  fraudFlags: FraudFlagCode[]
  sharedDeviceUserNames: string[]
}

export interface ClientStatusPayload {
  isStandalone?: boolean
  clientEnv?: 'ios-safari-browser' | 'ios-pwa' | 'android-browser' | 'android-pwa' | 'desktop' | 'unsupported'
  pushPermission?: 'default' | 'granted' | 'denied' | 'unsupported'
  pendingReferralCode?: string | null
  preferredLocale?: LanguageCode
  preferredTheme?: ThemePreference
}

export type NotificationType =
  | 'WELCOME'
  | 'POST_LIKE'
  | 'COMMENT_LIKE'
  | 'POST_COMMENT'
  | 'COMMENT_REPLY'
  | 'NEW_FOLLOWER'
  | 'REMINDER_DUE'
  | 'PET_FAMILY_JOINED'
  | 'DIRECT_MESSAGE'
  | 'PLUS_ACTIVATED'
  | 'PLUS_EXPIRING'
  | 'PROMO'
  | 'GIFT'
  | 'DEAL'
  | 'NEWS'

export type BroadcastCategory = 'PROMO' | 'GIFT' | 'DEAL' | 'NEWS'
export type BroadcastAudience =
  | 'TEST_SELF'
  | 'TEST_GROUP'
  | 'ALL_OPTED_IN'
  | 'INACTIVE_3D'
  | 'INACTIVE_7D'
export type BroadcastLocale = 'en' | 'zh' | 'ms'

export interface BroadcastLocalizedCopy {
  title: string
  body: string
}

export type BroadcastTranslations = Partial<Record<'zh' | 'ms', BroadcastLocalizedCopy>>

export interface BroadcastLocaleBreakdown {
  en: number
  zh: number
  ms: number
}

export interface NotificationItem {
  id: string
  type: NotificationType
  title: string
  body: string
  targetUrl: string
  imageUrl: string | null
  readAt: string | null
  createdAt: string
  actor: {
    id: string
    displayName: string
    avatarUrl: string | null
  } | null
}

export interface NotificationPreferences {
  notifyLikes: boolean
  notifyReplies: boolean
  notifyFollows: boolean
  notifyReminders: boolean
  notifyMessages: boolean
  notifyPromotions: boolean
}

export interface BroadcastCampaignItem {
  id: string
  category: BroadcastCategory
  title: string
  body: string
  targetUrl: string
  imageUrl: string | null
  audience: BroadcastAudience
  recipientCount: number
  pushAttemptedCount: number
  pushSentCount: number
  pushFailedCount: number
  createdAt: string
  createdBy?: {
    id: string
    displayName: string
    email: string | null
  }
}

export type PetAccessRole = 'OWNER' | 'CAREGIVER'

export interface PetQuota {
  ownedCount: number
  freeLimit: number
  plusLimit: number
  effectiveLimit: number
  plan: string
  canAddMore: boolean
}

export interface CustomLogTypeQuota {
  currentCount: number
  freeLimit: number
  plusLimit: number
  effectiveLimit: number
  plan: string
  canAddMore: boolean
}

export interface PetItem {
  id: string
  name: string
  species: string
  breed: string | null
  birthdate: string | null
  avatarUrl: string | null
  isGalleryPublic?: boolean
  createdAt: string
  accessRole?: PetAccessRole
  owner?: {
    id: string
    displayName: string
    avatarUrl: string | null
  }
  memberCount?: number
}

export interface PetFamilyMemberItem {
  id: string
  userId: string
  role: string
  joinedAt: string
  user: {
    id: string
    displayName: string
    avatarUrl: string | null
  }
}

export interface PetFamilyInviteItem {
  id: string
  code: string
  formattedCode: string
  label: string | null
  expiresAt: string
  createdAt: string
}

export interface PetFamilyQuota {
  currentCoParents: number
  freeLimit: number
  plusLimit: number
  effectiveLimit: number
  ownerPlan: string
  canInviteMore: boolean
}

export interface PetFamilyResponse {
  pet: {
    id: string
    name: string
    species: string
    breed: string | null
    birthdate: string | null
    avatarUrl: string | null
    accessRole: PetAccessRole
  }
  owner: {
    id: string
    displayName: string
    avatarUrl: string | null
  }
  members: PetFamilyMemberItem[]
  invites: PetFamilyInviteItem[]
  quota: PetFamilyQuota
}

export type PetInviteStatus = 'ACTIVE' | 'ACCEPTED' | 'REVOKED' | 'EXPIRED'

export interface PetInvitePreview {
  code: string
  formattedCode: string
  label: string | null
  status: PetInviteStatus
  expiresAt: string
  isOwner: boolean
  alreadyMember: boolean
  petAtCapacity: boolean
  pet: {
    id: string
    name: string
    species: string
    breed: string | null
    birthdate: string | null
    avatarUrl: string | null
  }
  owner: {
    id: string
    displayName: string
    avatarUrl: string | null
  }
}

export type VetSummaryRangeDays = 14 | 30 | 90 | 365

export interface VetSummaryCategoryBreakdownItem {
  categoryKey: string
  categoryLabel: string
  count: number
  isSymptom: boolean
}

export interface VetSummaryReminderItem {
  id: string
  category: ReminderCategory
  title: string
  note: string | null
  scheduleType: string
  repeatInterval: RepeatInterval | null
  dueAt: string
  completedAt: string | null
}

export interface VetSummaryCareLogItem {
  id: string
  categoryKey: string
  categoryLabel: string
  isSymptom: boolean
  loggedAt: string
  note: string | null
  loggedByName: string | null
  images: Array<{ id: string; url: string }>
}

export interface VetSummaryDocument {
  generatedAt: string
  rangeDays: number
  fromDate: string
  toDate: string
  includePhotos: boolean
  pet: {
    id: string
    name: string
    species: string
    breed: string | null
    birthdate: string | null
    avatarUrl: string | null
    ownerName: string
    careCircleCount: number
  }
  stats: {
    totalLogs: number
    symptomCount: number
    upcomingRemindersCount: number
    completedRemindersCount: number
  }
  categoryBreakdown: VetSummaryCategoryBreakdownItem[]
  upcomingReminders: VetSummaryReminderItem[]
  completedReminders: VetSummaryReminderItem[]
  careLogs: VetSummaryCareLogItem[]
}

export interface VetShareLinkItem {
  id: string
  token: string
  label: string | null
  rangeDays: number
  includePhotos: boolean
  expiresAt: string
  viewCount: number
  lastViewedAt: string | null
  createdAt: string
}

export interface VetSummaryQuota {
  plan: string
  freeMaxRangeDays: number
  plusMaxRangeDays: number
  effectiveMaxRangeDays: number
  freeActiveLinkLimit: number
  plusActiveLinkLimit: number
  effectiveActiveLinkLimit: number
  freeLinkTtlDays: number
  plusLinkTtlDays: number
  effectiveLinkTtlDays: number
  activeLinkCount: number
  canCreateMoreLinks: boolean
}

export interface VetSummaryResponse {
  summary: VetSummaryDocument
  activeLinks: VetShareLinkItem[]
  quota: VetSummaryQuota
}

export interface PublicVetSummaryResponse {
  shareMeta: {
    label: string | null
    expiresAt: string
    createdAt: string
  }
  summary: VetSummaryDocument
}

export type ExpenseCategory =
  | 'VET'
  | 'FOOD'
  | 'GROOMING'
  | 'MEDICATION'
  | 'SUPPLIES'
  | 'BOARDING'
  | 'INSURANCE'
  | 'OTHER'

export interface PetExpenseItem {
  id: string
  petId: string
  category: ExpenseCategory
  title: string
  amountCents: number
  currency: string
  spentAt: string
  vendorName: string | null
  note: string | null
  receiptObjectKey: string | null
  receiptUrl: string | null
  createdAt: string
  createdBy: { id: string; displayName: string }
}

export interface ExpenseCategoryTotal {
  category: ExpenseCategory
  totalCents: number
  count: number
}

export interface PetExpensesQuota {
  monthKey: string
  currentMonthCount: number
  freeMonthlyLimit: number
  plusMonthlyLimit: number
  effectiveMonthlyLimit: number
  plan: string
  canAddMoreThisMonth: boolean
  canViewYearly: boolean
}

export interface PetExpensesResponse {
  period: 'month' | 'year'
  monthKey: string
  year: number
  currency: string
  totalCents: number
  count: number
  byCategory: ExpenseCategoryTotal[]
  items: PetExpenseItem[]
  quota: PetExpensesQuota
}

export type DmMessageKind = 'TEXT' | 'IMAGE' | 'PET_CARD'
export type DmParticipantStatus = 'ACTIVE' | 'REQUEST' | 'DECLINED'

export interface DmPeerUser {
  id: string
  displayName: string
  avatarUrl: string | null
}

export interface DmMessageImage {
  id: string
  objectKey: string
  url: string
  sortOrder: number
}

export interface DmPetCardMetadata {
  petId: string
  name: string
  species: string
  breed: string | null
  birthdate: string | null
  avatarUrl: string | null
}

export interface DmMessageItem {
  id: string
  conversationId: string
  senderId: string
  kind: DmMessageKind
  body: string | null
  metadata: DmPetCardMetadata | null
  createdAt: string
  sender: DmPeerUser
  images: DmMessageImage[]
  _optimistic?: boolean
}

export interface DmConversationSummary {
  id: string
  status: DmParticipantStatus
  peerStatus: DmParticipantStatus
  peer: DmPeerUser
  lastMessageAt: string | null
  lastMessagePreview: string | null
  lastMessageSenderId: string | null
  hasUnread: boolean
  otherLastReadAt: string | null
}

export interface DmConversationDetail {
  id: string
  status: DmParticipantStatus
  peerStatus: DmParticipantStatus
  peer: DmPeerUser
  isMutual: boolean
  isBlockedByMe: boolean
  isBlockedByPeer: boolean
  lastMessageAt?: string | null
  lastMessagePreview?: string | null
  lastMessageSenderId?: string | null
  otherLastReadAt: string | null
}

export interface DmUnreadCountResponse {
  unreadCount: number
  requestCount: number
  totalBadgeCount: number
}

export interface DmQuotaResponse {
  plan: string
  photoLimit: number
  freePhotoLimit: number
  plusPhotoLimit: number
  dailyRequestsUsed: number
  dailyRequestLimit: number
  freeDailyRequestLimit: number
  plusDailyRequestLimit: number
  canSendNewRequest: boolean
}

export interface DmUserSearchItem {
  id: string
  displayName: string
  avatarUrl: string | null
  bio: string | null
  isMutual: boolean
}

export interface OptimisticUploadState {
  tempId: string
  status: 'uploading' | 'failed'
  error?: string
}

export interface GalleryPhotoItem {
  id: string
  petId: string
  monthKey: string
  takenAt: string
  objectKey: string
  url: string
  caption: string | null
  createdAt: string
  _optimistic?: OptimisticUploadState
}

export interface GalleryQuota {
  freeLimit: number
  plusLimit: number
  effectiveLimit: number
  plan: string
}

export interface GalleryResponse {
  pet: {
    id: string
    name: string
    species: string
    breed: string | null
    birthdate: string | null
    avatarUrl: string | null
    isGalleryPublic?: boolean
  }
  photos: GalleryPhotoItem[]
  countsByMonth: Record<string, number>
  quota: GalleryQuota
  nextCursor: string | null
}

export interface PublicGalleryPetSummary {
  id: string
  name: string
  species: string
  breed: string | null
  birthdate: string | null
  avatarUrl: string | null
  photoCount: number
}

export interface PublicGalleryPhotoItem {
  id: string
  petId: string
  monthKey: string
  takenAt: string
  url: string
  caption: string | null
  createdAt: string
}

export interface PublicGalleryResponse {
  pet: {
    id: string
    name: string
    species: string
    breed: string | null
    birthdate: string | null
    avatarUrl: string | null
  }
  owner: {
    id: string
    displayName: string
    avatarUrl: string | null
  }
  photos: PublicGalleryPhotoItem[]
  totalPhotos: number
  nextCursor: string | null
}

export interface BuiltInLogType {
  key: string
  label: string
  iconKey: string
  color: string
}

export interface CustomLogTypeItem {
  id: string
  name: string
  iconKey: string
  color: string
  createdAt: string
}

export interface CareLogItem {
  id: string
  petId: string | null
  categoryKey: string
  categoryLabel: string
  customTypeId: string | null
  loggedAt: string
  note: string | null
  createdAt: string
  pet: { id: string; name: string; species: string; avatarUrl?: string | null } | null
  createdBy?: { id: string; displayName: string; avatarUrl: string | null } | null
  images: Array<{ id: string; objectKey: string; url: string; sortOrder: number }>
  _optimistic?: OptimisticUploadState
}

export type ReminderCategory = 'weight' | 'vaccine' | 'appointment' | 'medication'
export type RepeatInterval = 'DAILY' | 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY' | 'QUARTERLY' | 'YEARLY'

export interface ReminderItem {
  id: string
  petId: string | null
  category: ReminderCategory
  title: string
  note: string | null
  scheduleType: 'ONE_OFF' | 'REPEATING'
  repeatInterval: RepeatInterval | null
  dueAt: string
  completedAt: string | null
  createdAt: string
  pet: { id: string; name: string; species: string; avatarUrl?: string | null } | null
  createdBy?: { id: string; displayName: string; avatarUrl: string | null } | null
  notificationLabel: string
}

export interface CalendarRangeResponse {
  reminders: ReminderItem[]
  logs: CareLogItem[]
}

export interface PublicUserProfile {
  id: string
  displayName: string
  avatarUrl: string | null
  bio: string | null
  postsCount: number
  followersCount: number
  followingCount: number
  likesAndCollectionsCount?: number
  createdAt: string
  isMe: boolean
  isFollowing: boolean
  publicGalleryPets?: PublicGalleryPetSummary[]
}

export interface PostImageItem {
  id: string
  objectKey: string
  url: string
  sortOrder: number
  width: number | null
  height: number | null
}

export interface PostItem {
  id: string
  authorId: string
  content: string
  likeCount: number
  starCount: number
  commentCount: number
  createdAt: string
  author: {
    id: string
    displayName: string
    avatarUrl: string | null
  }
  images: PostImageItem[]
  isLiked: boolean
  isStarred: boolean
  isFollowingAuthor: boolean
  _optimistic?: OptimisticUploadState
}

export interface CommentItem {
  id: string
  postId: string
  authorId: string
  parentId: string | null
  replyToUserId: string | null
  content: string
  likeCount: number
  replyCount: number
  createdAt: string
  author: { id: string; displayName: string; avatarUrl: string | null }
  replyToUser: { id: string; displayName: string; avatarUrl: string | null } | null
  isLiked: boolean
  repliesPreview?: CommentItem[]
}

export interface PaginatedResponse<T> {
  items: T[]
  nextCursor: string | null
  cached?: boolean
}

export interface PresignResponse {
  provider: 'cloudflare-r2' | 'local-dev'
  uploadUrl: string
  publicUrl: string
  objectKey: string
  expiresInSeconds: number
}

export type FeedbackCategory = 'BUG' | 'IDEA' | 'OTHER'
export type FeedbackStatus = 'UNREAD' | 'READ' | 'ARCHIVED'

export interface FeedbackSummary {
  total: number
  unread: number
  read: number
  archived: number
  bugs: number
  ideas: number
  other: number
}

export interface AdminFeedbackItem {
  id: string
  userId: string
  category: FeedbackCategory
  message: string
  screenshotObjectKey: string | null
  screenshotUrl: string | null
  pagePath: string | null
  locale: string | null
  clientEnv: string | null
  status: FeedbackStatus
  readAt: string | null
  archivedAt: string | null
  createdAt: string
  updatedAt: string
  user: {
    id: string
    displayName: string
    email: string | null
    avatarUrl: string | null
  }
}

export interface AdminFeedbackListResponse {
  summary: FeedbackSummary
  items: AdminFeedbackItem[]
  nextCursor: string | null
}

export type AuthHeaderProvider = () => Promise<Record<string, string>>

export const API_BASE = ((import.meta.env.VITE_API_BASE_URL as string | undefined) || '').replace(/\/+$/, '')

let authHeaderProvider: AuthHeaderProvider = async () => ({})

export function setAuthHeaderProvider(provider: AuthHeaderProvider) {
  authHeaderProvider = provider
}

export function getAuthHeaders(): Promise<Record<string, string>> {
  return authHeaderProvider()
}

async function requestPublicJson<T>(path: string): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    cache: 'no-store',
  })

  if (!res.ok) {
    let message = `Request failed (${res.status})`
    try {
      const errBody = (await res.json()) as { error?: string }
      if (errBody.error) message = errBody.error
    } catch {
      // ignore non-json error body
    }
    throw new Error(message)
  }

  return (await res.json()) as T
}

async function requestJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const authHeaders = await authHeaderProvider()
  const headers = new Headers(init.headers)
  for (const [k, v] of Object.entries(authHeaders)) {
    headers.set(k, v)
  }
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    cache: init.cache ?? 'no-store',
    headers,
  })

  if (!res.ok) {
    let message = `Request failed (${res.status})`
    try {
      const errBody = (await res.json()) as { error?: string }
      if (errBody.error) message = errBody.error
    } catch {
      // ignore non-json error body
    }
    throw new Error(message)
  }

  return (await res.json()) as T
}

export const api = {
  syncAuth: (payload?: ClientStatusPayload) =>
    requestJson<{ user: UserProfile; isNewUser?: boolean; referralApplied?: boolean }>(
      '/api/auth/sync',
      {
        method: 'POST',
        ...(payload ? { body: JSON.stringify(payload) } : {}),
      },
    ),
  reportClientStatus: (payload: Omit<ClientStatusPayload, 'pendingReferralCode'>) =>
    requestJson<{
      status: {
        pwaInstalledAt: string | null
        pushEnabledAt: string | null
        pushPermission: string | null
        lastClientEnv: string | null
      }
    }>('/api/users/me/client-status', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getMe: () => requestJson<{ user: UserProfile }>('/api/users/me'),
  patchMe: (payload: {
    displayName?: string
    bio?: string | null
    avatarUrl?: string | null
    locale?: LanguageCode
    theme?: ThemePreference
  }) =>
    requestJson<{ user: UserProfile }>('/api/users/me', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  getMyPosts: (cursor?: string | null) =>
    requestJson<PaginatedResponse<PostItem>>(
      `/api/users/me/posts${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`,
    ),
  getMyStars: (cursor?: string | null) =>
    requestJson<PaginatedResponse<PostItem>>(
      `/api/users/me/stars${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`,
    ),
  getUserProfile: (userId: string) =>
    requestJson<{ user: PublicUserProfile }>(`/api/users/${userId}`),
  getUserPosts: (userId: string, cursor?: string | null) =>
    requestJson<PaginatedResponse<PostItem>>(
      `/api/users/${userId}/posts${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`,
    ),
  followUser: (userId: string) =>
    requestJson<{ isFollowing: boolean; followersCount: number; followingCount: number }>(
      `/api/users/${userId}/follow`,
      {
        method: 'POST',
      },
    ),
  unfollowUser: (userId: string) =>
    requestJson<{ isFollowing: boolean; followersCount: number; followingCount: number }>(
      `/api/users/${userId}/follow`,
      {
        method: 'DELETE',
      },
    ),

  getFeed: (params: { tab: 'all' | 'following'; q?: string; cursor?: string | null; limit?: number }) => {
    const qs = new URLSearchParams({ tab: params.tab, limit: String(params.limit ?? 20) })
    if (params.q?.trim()) qs.set('q', params.q.trim())
    if (params.cursor) qs.set('cursor', params.cursor)
    return requestJson<PaginatedResponse<PostItem>>(`/api/posts?${qs.toString()}`)
  },
  getPost: (postId: string) => requestJson<{ post: PostItem; cached?: boolean }>(`/api/posts/${postId}`),
  createPost: (payload: {
    content: string
    images: Array<{ objectKey: string; url: string; width?: number; height?: number }>
  }) =>
    requestJson<{
      post: PostItem
      starterPointsAwarded?: number
      rewardEarned?: RewardEarnedSummary | null
    }>('/api/posts', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deletePost: (postId: string) =>
    requestJson<{ ok: boolean }>(`/api/posts/${postId}`, { method: 'DELETE' }),
  likePost: (postId: string) =>
    requestJson<{ likeCount: number; isLiked: boolean; starterPointsAwarded?: number }>(
      `/api/posts/${postId}/like`,
      {
        method: 'POST',
      },
    ),
  unlikePost: (postId: string) =>
    requestJson<{ likeCount: number; isLiked: boolean }>(`/api/posts/${postId}/like`, {
      method: 'DELETE',
    }),
  starPost: (postId: string) =>
    requestJson<{ starCount: number; isStarred: boolean }>(`/api/posts/${postId}/star`, {
      method: 'POST',
    }),
  unstarPost: (postId: string) =>
    requestJson<{ starCount: number; isStarred: boolean }>(`/api/posts/${postId}/star`, {
      method: 'DELETE',
    }),

  getComments: (postId: string, cursor?: string | null) =>
    requestJson<PaginatedResponse<CommentItem>>(
      `/api/posts/${postId}/comments${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`,
    ),
  getCommentReplies: (commentId: string, cursor?: string | null) =>
    requestJson<PaginatedResponse<CommentItem>>(
      `/api/comments/${commentId}/replies${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`,
    ),
  createComment: (
    postId: string,
    payload: { content: string; parentId?: string; replyToUserId?: string },
  ) =>
    requestJson<{
      comment: CommentItem
      starterPointsAwarded?: number
      rewardEarned?: RewardEarnedSummary | null
    }>(`/api/posts/${postId}/comments`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  likeComment: (commentId: string) =>
    requestJson<{ likeCount: number; isLiked: boolean }>(`/api/comments/${commentId}/like`, {
      method: 'POST',
    }),
  unlikeComment: (commentId: string) =>
    requestJson<{ likeCount: number; isLiked: boolean }>(`/api/comments/${commentId}/like`, {
      method: 'DELETE',
    }),
  deleteComment: (commentId: string) =>
    requestJson<{ ok: boolean }>(`/api/comments/${commentId}`, { method: 'DELETE' }),

  presignUpload: (
    mimeType: string,
    sizeBytes: number,
    scope: PhotoUploadScope = 'posts',
  ) =>
    requestJson<PresignResponse>('/api/uploads/presign', {
      method: 'POST',
      body: JSON.stringify({ mimeType, sizeBytes, scope }),
    }),
  presignUploadBatch: (
    files: Array<{ mimeType: string; sizeBytes: number }>,
    scope: PhotoUploadScope = 'posts',
  ) =>
    requestJson<{ items: PresignResponse[] }>('/api/uploads/presign-batch', {
      method: 'POST',
      body: JSON.stringify({ scope, files }),
    }),

  getPets: () => requestJson<{ items: PetItem[]; quota?: PetQuota }>('/api/pets'),
  createPet: (payload: {
    name: string
    species: string
    breed?: string | null
    birthdate?: string | null
    avatarUrl?: string | null
    isGalleryPublic?: boolean
  }) =>
    requestJson<{ pet: PetItem; starterPointsAwarded?: number }>('/api/pets', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updatePet: (
    petId: string,
    payload: {
      name?: string
      species?: string
      breed?: string | null
      birthdate?: string | null
      avatarUrl?: string | null
      isGalleryPublic?: boolean
    },
  ) =>
    requestJson<{ pet: PetItem }>(`/api/pets/${petId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  getPetFamily: (petId: string) =>
    requestJson<PetFamilyResponse>(`/api/pets/${encodeURIComponent(petId)}/family`),
  createPetInvite: (petId: string, payload?: { label?: string | null }) =>
    requestJson<{ invite: PetFamilyInviteItem }>(
      `/api/pets/${encodeURIComponent(petId)}/invites`,
      {
        method: 'POST',
        body: JSON.stringify(payload ?? {}),
      },
    ),
  revokePetInvite: (petId: string, inviteId: string) =>
    requestJson<{ ok: boolean }>(
      `/api/pets/${encodeURIComponent(petId)}/invites/${encodeURIComponent(inviteId)}`,
      { method: 'DELETE' },
    ),
  lookupPetInvite: (code: string) =>
    requestJson<{ invite: PetInvitePreview }>(
      `/api/pets/invites/${encodeURIComponent(code)}`,
    ),
  acceptPetInvite: (code: string) =>
    requestJson<{
      pet: PetItem
      alreadyMember: boolean
      membership: { id: string; role: string; joinedAt: string }
    }>(`/api/pets/invites/${encodeURIComponent(code)}/accept`, {
      method: 'POST',
    }),
  removePetMember: (petId: string, memberUserId: string) =>
    requestJson<{ ok: boolean }>(
      `/api/pets/${encodeURIComponent(petId)}/members/${encodeURIComponent(memberUserId)}`,
      { method: 'DELETE' },
    ),

  getPetVetSummary: (
    petId: string,
    params?: { rangeDays?: VetSummaryRangeDays; includePhotos?: boolean },
  ) => {
    const qs = new URLSearchParams()
    if (params?.rangeDays) qs.set('rangeDays', String(params.rangeDays))
    if (params?.includePhotos === false) qs.set('includePhotos', 'false')
    const query = qs.toString()
    return requestJson<VetSummaryResponse>(
      `/api/vet-summary/pets/${encodeURIComponent(petId)}${query ? `?${query}` : ''}`,
    )
  },
  createVetShareLink: (
    petId: string,
    payload: {
      label?: string | null
      rangeDays?: VetSummaryRangeDays
      includePhotos?: boolean
    },
  ) =>
    requestJson<{ link: VetShareLinkItem }>(
      `/api/vet-summary/pets/${encodeURIComponent(petId)}/links`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),
  revokeVetShareLink: (petId: string, linkId: string) =>
    requestJson<{ ok: boolean }>(
      `/api/vet-summary/pets/${encodeURIComponent(petId)}/links/${encodeURIComponent(linkId)}`,
      { method: 'DELETE' },
    ),
  getPublicVetSummary: (token: string) =>
    requestPublicJson<PublicVetSummaryResponse>(
      `/api/vet-summary/public/${encodeURIComponent(token)}`,
    ),

  getPetExpenses: (
    petId: string,
    params?: { month?: string; period?: 'month' | 'year' },
  ) => {
    const qs = new URLSearchParams()
    if (params?.month) qs.set('month', params.month)
    if (params?.period) qs.set('period', params.period)
    const query = qs.toString()
    return requestJson<PetExpensesResponse>(
      `/api/vault/pets/${encodeURIComponent(petId)}/expenses${query ? `?${query}` : ''}`,
    )
  },
  createPetExpense: (
    petId: string,
    payload: {
      category: ExpenseCategory
      title: string
      amountCents: number
      spentAt: string
      vendorName?: string | null
      note?: string | null
      receipt?: { objectKey: string; url: string } | null
    },
  ) =>
    requestJson<{ expense: PetExpenseItem }>(
      `/api/vault/pets/${encodeURIComponent(petId)}/expenses`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),
  updatePetExpense: (
    petId: string,
    expenseId: string,
    payload: {
      category?: ExpenseCategory
      title?: string
      amountCents?: number
      spentAt?: string
      vendorName?: string | null
      note?: string | null
      receipt?: { objectKey: string; url: string } | null
    },
  ) =>
    requestJson<{ expense: PetExpenseItem }>(
      `/api/vault/pets/${encodeURIComponent(petId)}/expenses/${encodeURIComponent(expenseId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    ),
  deletePetExpense: (petId: string, expenseId: string) =>
    requestJson<{ ok: boolean }>(
      `/api/vault/pets/${encodeURIComponent(petId)}/expenses/${encodeURIComponent(expenseId)}`,
      { method: 'DELETE' },
    ),

  // 1-on-1 Direct Messages
  getDmUnreadCount: () => requestJson<DmUnreadCountResponse>('/api/messages/unread-count'),
  getDmQuota: () => requestJson<DmQuotaResponse>('/api/messages/quota'),
  searchDmUsers: (q: string) => {
    const qs = new URLSearchParams()
    if (q.trim()) qs.set('q', q.trim())
    const query = qs.toString()
    return requestJson<{ items: DmUserSearchItem[] }>(
      `/api/messages/users/search${query ? `?${query}` : ''}`,
    )
  },
  getDmConversations: (params: { tab: 'inbox' | 'requests'; cursor?: string | null; limit?: number }) => {
    const qs = new URLSearchParams({ tab: params.tab, limit: String(params.limit ?? 25) })
    if (params.cursor) qs.set('cursor', params.cursor)
    return requestJson<{ items: DmConversationSummary[]; nextCursor: string | null }>(
      `/api/messages/conversations?${qs.toString()}`,
    )
  },
  startDirectConversation: (targetUserId: string) =>
    requestJson<{ conversation: DmConversationDetail }>('/api/messages/conversations/direct', {
      method: 'POST',
      body: JSON.stringify({ targetUserId }),
    }),
  getDmConversation: (conversationId: string) =>
    requestJson<{ conversation: DmConversationDetail }>(
      `/api/messages/conversations/${encodeURIComponent(conversationId)}`,
    ),
  getDmMessages: (conversationId: string, cursor?: string | null, limit = 30) => {
    const qs = new URLSearchParams({ limit: String(limit) })
    if (cursor) qs.set('cursor', cursor)
    return requestJson<{ items: DmMessageItem[]; nextCursor: string | null }>(
      `/api/messages/conversations/${encodeURIComponent(conversationId)}/messages?${qs.toString()}`,
    )
  },
  sendDmMessage: (
    conversationId: string,
    payload: {
      body?: string | null
      petId?: string | null
      images?: Array<{ objectKey: string; url: string }>
    },
  ) =>
    requestJson<{ message: DmMessageItem }>(
      `/api/messages/conversations/${encodeURIComponent(conversationId)}/messages`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),
  markDmRead: (conversationId: string) =>
    requestJson<{ ok: boolean; readAt: string }>(
      `/api/messages/conversations/${encodeURIComponent(conversationId)}/read`,
      { method: 'POST' },
    ),
  sendDmTyping: (conversationId: string, isTyping: boolean) =>
    requestJson<{ ok: boolean }>(
      `/api/messages/conversations/${encodeURIComponent(conversationId)}/typing`,
      {
        method: 'POST',
        body: JSON.stringify({ isTyping }),
      },
    ),
  acceptDmRequest: (conversationId: string) =>
    requestJson<{ ok: boolean; status: DmParticipantStatus }>(
      `/api/messages/conversations/${encodeURIComponent(conversationId)}/accept`,
      { method: 'POST' },
    ),
  declineDmRequest: (conversationId: string) =>
    requestJson<{ ok: boolean; status: DmParticipantStatus }>(
      `/api/messages/conversations/${encodeURIComponent(conversationId)}/decline`,
      { method: 'POST' },
    ),
  blockDmUser: (targetUserId: string) =>
    requestJson<{ ok: boolean; blocked: boolean }>(
      `/api/messages/users/${encodeURIComponent(targetUserId)}/block`,
      { method: 'POST' },
    ),
  unblockDmUser: (targetUserId: string) =>
    requestJson<{ ok: boolean; blocked: boolean }>(
      `/api/messages/users/${encodeURIComponent(targetUserId)}/block`,
      { method: 'DELETE' },
    ),

  getGallery: (params: { petId: string; cursor?: string | null; limit?: number }) => {
    const qs = new URLSearchParams({ petId: params.petId, limit: String(params.limit ?? 60) })
    if (params.cursor) qs.set('cursor', params.cursor)
    return requestJson<GalleryResponse>(`/api/gallery?${qs.toString()}`)
  },
  getPublicGallery: (params: { petId: string; cursor?: string | null; limit?: number }) => {
    const qs = new URLSearchParams({ limit: String(params.limit ?? 60) })
    if (params.cursor) qs.set('cursor', params.cursor)
    return requestPublicJson<PublicGalleryResponse>(
      `/api/gallery/public/${encodeURIComponent(params.petId)}?${qs.toString()}`,
    )
  },
  createGalleryPhotos: (payload: {
    petId: string
    takenAt: string
    caption?: string | null
    photos: Array<{ objectKey: string; url: string }>
  }) =>
    requestJson<{ photos: GalleryPhotoItem[]; monthKey: string; monthCount: number }>(
      '/api/gallery',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),
  updateGalleryPhoto: (
    photoId: string,
    payload: { caption?: string | null; takenAt?: string },
  ) =>
    requestJson<{ photo: GalleryPhotoItem }>(`/api/gallery/${photoId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteGalleryPhoto: (photoId: string) =>
    requestJson<{ ok: boolean }>(`/api/gallery/${photoId}`, { method: 'DELETE' }),

  getCareLogTypes: () =>
    requestJson<{
      builtIn: BuiltInLogType[]
      custom: CustomLogTypeItem[]
      quota?: CustomLogTypeQuota
    }>('/api/care-logs/types'),
  createCustomLogType: (payload: { name: string; iconKey: string; color: string }) =>
    requestJson<{ type: CustomLogTypeItem }>('/api/care-logs/types', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteCustomLogType: (typeId: string) =>
    requestJson<{ ok: boolean }>(`/api/care-logs/types/${typeId}`, { method: 'DELETE' }),
  createCareLog: (payload: {
    categoryKey: string
    customTypeId?: string | null
    petId: string
    loggedAt?: string
    note?: string | null
    images?: Array<{ objectKey: string; url: string }>
  }) =>
    requestJson<{ log: CareLogItem; rewardEarned?: RewardEarnedSummary | null }>('/api/care-logs', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteCareLog: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/care-logs/${id}`, { method: 'DELETE' }),

  createReminder: (payload: {
    category: ReminderCategory
    title: string
    note?: string | null
    petId: string
    scheduleType: 'ONE_OFF' | 'REPEATING'
    repeatInterval?: RepeatInterval | null
    dueAt: string
  }) =>
    requestJson<{ reminder: ReminderItem; rewardEarned?: RewardEarnedSummary | null }>('/api/reminders', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  toggleReminder: (id: string) =>
    requestJson<{
      reminder: ReminderItem
      nextReminder: ReminderItem | null
      rewardEarned?: RewardEarnedSummary | null
    }>(`/api/reminders/${id}/toggle`, { method: 'PATCH' }),
  deleteReminder: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/reminders/${id}`, { method: 'DELETE' }),

  getCalendar: (params: { from: string; to: string; petId?: string | null }) => {
    const qs = new URLSearchParams({ from: params.from, to: params.to })
    if (params.petId) qs.set('petId', params.petId)
    return requestJson<CalendarRangeResponse>(`/api/calendar?${qs.toString()}`)
  },

  getNotifications: (cursor?: string, limit = 20) => {
    const qs = new URLSearchParams({ limit: String(limit) })
    if (cursor) qs.set('cursor', cursor)
    return requestJson<{
      items: NotificationItem[]
      unreadCount: number
      nextCursor: string | null
    }>(`/api/notifications?${qs.toString()}`)
  },
  getUnreadNotificationCount: () =>
    requestJson<{ unreadCount: number }>('/api/notifications/unread-count'),
  markNotificationRead: (notificationId: string) =>
    requestJson<{ id: string; readAt: string; unreadCount: number }>(
      `/api/notifications/${notificationId}/read`,
      { method: 'POST' },
    ),
  markAllNotificationsRead: () =>
    requestJson<{ updatedCount: number; unreadCount: number }>('/api/notifications/read-all', {
      method: 'POST',
    }),
  getNotificationPreferences: () =>
    requestJson<{ preferences: NotificationPreferences; registeredDeviceCount: number }>(
      '/api/notifications/preferences',
    ),
  updateNotificationPreferences: (payload: Partial<NotificationPreferences>) =>
    requestJson<{ preferences: NotificationPreferences; registeredDeviceCount: number }>(
      '/api/notifications/preferences',
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    ),
  registerPushDevice: (payload: {
    token: string
    platform: 'web-ios' | 'web-android' | 'web-desktop' | 'web'
    userAgent?: string
  }) =>
    requestJson<{
      device: { id: string; platform: string; lastSeenAt: string }
      registeredDeviceCount: number
    }>('/api/notifications/devices', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  unregisterPushDevice: (token: string) =>
    requestJson<{ removed: boolean; registeredDeviceCount: number }>('/api/notifications/devices', {
      method: 'DELETE',
      body: JSON.stringify({ token }),
    }),

  getAdminBroadcasts: (cursor?: string, limit = 20) => {
    const qs = new URLSearchParams({ limit: String(limit) })
    if (cursor) qs.set('cursor', cursor)
    return requestJson<{ items: BroadcastCampaignItem[]; nextCursor: string | null }>(
      `/api/admin/broadcasts?${qs.toString()}`,
    )
  },
  getBroadcastAudiencePreview: (audience: BroadcastAudience, testEmails?: readonly string[]) => {
    const qs = new URLSearchParams({ audience })
    if (audience === 'TEST_GROUP' && testEmails && testEmails.length > 0) {
      qs.set('testEmails', testEmails.join(','))
    }
    return requestJson<{
      audience: BroadcastAudience
      userCount: number
      pushDeviceCount: number
      localeBreakdown: BroadcastLocaleBreakdown
      unmatchedEmails: string[]
    }>(`/api/admin/broadcasts/audience-preview?${qs.toString()}`)
  },
  sendAdminBroadcast: (payload: {
    category: BroadcastCategory
    title: string
    body: string
    translations?: BroadcastTranslations
    testLocale?: BroadcastLocale
    testEmails?: string[]
    targetUrl: string
    imageUrl?: string | null
    audience: BroadcastAudience
  }) =>
    requestJson<{ campaign: BroadcastCampaignItem }>('/api/admin/broadcasts', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  dispatchDueRemindersNow: () =>
    requestJson<{
      claimedCount: number
      notifiedCount: number
      pushAttemptedCount: number
      pushSentCount: number
    }>('/api/admin/reminders/dispatch', { method: 'POST' }),

  lookupReferralCode: (code: string) =>
    requestJson<{ code: string; referrerName: string }>(
      `/api/referrals/lookup/${encodeURIComponent(code)}`,
    ),
  getMyReferral: () => requestJson<MyReferralSummary>('/api/referrals/me'),
  getMyReferredUsers: (limit = 100) =>
    requestJson<{ users: MyReferredUserItem[] }>(
      `/api/referrals/me/users?limit=${encodeURIComponent(String(limit))}`,
    ),
  generateReferralCode: () =>
    requestJson<{ referralCode: string; created: boolean }>('/api/referrals/generate', {
      method: 'POST',
    }),
  applyReferralCode: (code: string) =>
    requestJson<{ referredBy: ReferrerSummary; referredAt: string }>('/api/referrals/apply', {
      method: 'POST',
      body: JSON.stringify({ code }),
    }),
  getAdminReferrals: (params?: {
    q?: string
    onlyWithReferrals?: boolean
    limit?: number
    offset?: number
  }) => {
    const qs = new URLSearchParams()
    if (params?.q?.trim()) qs.set('q', params.q.trim())
    if (params?.onlyWithReferrals) qs.set('onlyWithReferrals', 'true')
    if (params?.limit) qs.set('limit', String(params.limit))
    if (params?.offset) qs.set('offset', String(params.offset))
    const query = qs.toString()
    return requestJson<AdminReferralOverview>(`/api/admin/referrals${query ? `?${query}` : ''}`)
  },
  getAdminReferrerUsers: (referrerId: string) =>
    requestJson<{
      referrer: {
        id: string
        displayName: string
        email: string | null
        referralCode: string | null
      }
      users: AdminReferredUserDetail[]
    }>(`/api/admin/referrals/${encodeURIComponent(referrerId)}/users`),
  downloadAdminReferralsCsv: async (params?: { q?: string; onlyWithReferrals?: boolean }) => {
    const qs = new URLSearchParams()
    if (params?.q?.trim()) qs.set('q', params.q.trim())
    if (params?.onlyWithReferrals) qs.set('onlyWithReferrals', 'true')
    const query = qs.toString()
    const authHeaders = await authHeaderProvider()
    const res = await fetch(`${API_BASE}/api/admin/referrals/export.csv${query ? `?${query}` : ''}`, {
      headers: authHeaders,
    })
    if (!res.ok) {
      throw new Error(`Failed to export CSV (${res.status})`)
    }
    const blob = await res.blob()
    const objectUrl = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = objectUrl
    link.download = `petdesk-referrals-${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(objectUrl)
  },

  getRewardsOverview: () => requestJson<RewardsOverviewResponse>('/api/rewards/overview'),
  getRewardsLedger: (cursor?: string, limit = 25) => {
    const qs = new URLSearchParams({ limit: String(limit) })
    if (cursor) qs.set('cursor', cursor)
    return requestJson<{ items: PointLedgerItem[]; nextCursor: string | null }>(
      `/api/rewards/ledger?${qs.toString()}`,
    )
  },
  redeemReward: (rewardItemId: string) =>
    requestJson<{
      redemption: UserRedemptionItem
      whatsappUrl: string
      pointsBalance: number
      stockRemaining: number
    }>('/api/rewards/redeem', {
      method: 'POST',
      body: JSON.stringify({ rewardItemId }),
    }),

  getAdminRewardsOverview: () => requestJson<AdminRewardsOverview>('/api/admin/rewards/overview'),
  createAdminRewardItem: (payload: {
    slug: string
    title: string
    description: string
    category: RewardCategory
    imageUrl?: string | null
    pointsCost: number
    monthlyCap: number
    stockRemaining?: number
    isActive?: boolean
    sortOrder?: number
    shopeeReferenceUrl?: string | null
  }) =>
    requestJson<{ item: AdminRewardCatalogItem }>('/api/admin/rewards/items', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateAdminRewardItem: (
    itemId: string,
    payload: {
      title?: string
      description?: string
      category?: RewardCategory
      imageUrl?: string | null
      pointsCost?: number
      monthlyCap?: number
      stockRemaining?: number
      isActive?: boolean
      sortOrder?: number
      shopeeReferenceUrl?: string | null
    },
  ) =>
    requestJson<{ item: AdminRewardCatalogItem }>(
      `/api/admin/rewards/items/${encodeURIComponent(itemId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    ),
  resetAdminMonthlyRewardStock: () =>
    requestJson<{ updatedCount: number }>('/api/admin/rewards/items/reset-monthly-stock', {
      method: 'POST',
    }),
  getAdminRedemptions: (status: 'ALL' | RedemptionStatus = 'ALL', limit = 100) => {
    const qs = new URLSearchParams({ status, limit: String(limit) })
    return requestJson<{ items: AdminRedemptionRow[] }>(
      `/api/admin/rewards/redemptions?${qs.toString()}`,
    )
  },
  reviewAdminRedemption: (
    redemptionId: string,
    payload: {
      status: Exclude<RedemptionStatus, 'PENDING'>
      trackingNumber?: string | null
      adminNote?: string | null
    },
  ) =>
    requestJson<{
      redemption: {
        id: string
        code: string
        status: RedemptionStatus
        trackingNumber: string | null
        adminNote: string | null
        refunded: boolean
      }
    }>(`/api/admin/rewards/redemptions/${encodeURIComponent(redemptionId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  submitFeedback: (payload: {
    category: FeedbackCategory
    message: string
    screenshot?: { objectKey: string; url: string } | null
    pagePath?: string | null
    locale?: string | null
    clientEnv?: string | null
  }) =>
    requestJson<{
      feedback: {
        id: string
        category: FeedbackCategory
        message: string
        screenshotUrl: string | null
        status: FeedbackStatus
        createdAt: string
      }
    }>('/api/feedback', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getAdminFeedbackUnreadCount: () =>
    requestJson<{ unreadCount: number }>('/api/admin/feedback/unread-count'),

  getAdminFeedback: (params?: {
    status?: 'ALL' | FeedbackStatus
    category?: 'ALL' | FeedbackCategory
    cursor?: string
    limit?: number
  }) => {
    const qs = new URLSearchParams()
    if (params?.status) qs.set('status', params.status)
    if (params?.category) qs.set('category', params.category)
    if (params?.cursor) qs.set('cursor', params.cursor)
    if (params?.limit) qs.set('limit', String(params.limit))
    const query = qs.toString()
    return requestJson<AdminFeedbackListResponse>(`/api/admin/feedback${query ? `?${query}` : ''}`)
  },

  updateAdminFeedbackStatus: (feedbackId: string, status: FeedbackStatus) =>
    requestJson<{ feedback: AdminFeedbackItem; unreadCount: number }>(
      `/api/admin/feedback/${encodeURIComponent(feedbackId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      },
    ),

  // PetDesk Plus Billing
  getBillingSummary: () => requestJson<BillingSummaryResponse>('/api/billing/me'),

  submitPlusPaymentRequest: (body: {
    interval: BillingInterval
    receipt: { objectKey: string; url: string }
    note?: string | null
  }) =>
    requestJson<{ request: UserPaymentRequestItem }>('/api/billing/payment-requests', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  getAdminPlusPendingCount: () =>
    requestJson<{ pendingCount: number }>('/api/admin/plus/pending-count'),

  getAdminPlusPaymentRequests: (params?: {
    status?: 'ALL' | PaymentRequestStatus
    limit?: number
  }) => {
    const qs = new URLSearchParams()
    if (params?.status) qs.set('status', params.status)
    if (params?.limit) qs.set('limit', String(params.limit))
    const query = qs.toString()
    return requestJson<AdminPaymentRequestsResponse>(
      `/api/admin/plus/requests${query ? `?${query}` : ''}`,
    )
  },

  approveAdminPlusPaymentRequest: (
    requestId: string,
    body?: { bonusDays?: number; adminNote?: string | null },
  ) =>
    requestJson<{
      request: UserPaymentRequestItem
      user: AdminPlusUserItem
      daysGranted: number
    }>(`/api/admin/plus/requests/${encodeURIComponent(requestId)}/approve`, {
      method: 'POST',
      body: JSON.stringify(body ?? {}),
    }),

  rejectAdminPlusPaymentRequest: (
    requestId: string,
    body?: { adminNote?: string | null },
  ) =>
    requestJson<{ request: UserPaymentRequestItem }>(
      `/api/admin/plus/requests/${encodeURIComponent(requestId)}/reject`,
      {
        method: 'POST',
        body: JSON.stringify(body ?? {}),
      },
    ),

  getAdminPlusUsers: (params?: { q?: string; filter?: 'all' | 'plus'; limit?: number }) => {
    const qs = new URLSearchParams()
    if (params?.q) qs.set('q', params.q)
    if (params?.filter) qs.set('filter', params.filter)
    if (params?.limit) qs.set('limit', String(params.limit))
    const query = qs.toString()
    return requestJson<AdminPlusUsersResponse>(`/api/admin/plus/users${query ? `?${query}` : ''}`)
  },

  grantAdminPlus: (userId: string, body: { interval: BillingInterval; bonusDays?: number }) =>
    requestJson<{ user: AdminPlusUserItem; daysGranted: number }>(
      `/api/admin/plus/users/${encodeURIComponent(userId)}/grant`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
    ),

  revokeAdminPlus: (userId: string) =>
    requestJson<{ user: AdminPlusUserItem }>(
      `/api/admin/plus/users/${encodeURIComponent(userId)}/revoke`,
      {
        method: 'POST',
      },
    ),
}

export type BillingInterval = 'MONTHLY' | 'YEARLY'
export type PaymentRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED'

export interface UserPaymentRequestItem {
  id: string
  interval: BillingInterval
  amountCents: number
  currency: string
  receiptUrl: string
  note: string | null
  status: PaymentRequestStatus
  adminNote: string | null
  reviewedAt: string | null
  createdAt: string
}

export interface AdminPaymentRequestItem extends UserPaymentRequestItem {
  user: {
    id: string
    displayName: string
    email: string | null
    avatarUrl: string | null
    referralCode: string | null
    plan: 'FREE' | 'PLUS'
    isPlus: boolean
    planExpiresAt: string | null
  }
}

export interface AdminPaymentRequestsResponse {
  items: AdminPaymentRequestItem[]
  pendingCount: number
}

export interface BillingPlanInfo {
  interval: BillingInterval
  amountCents: number
  amountDecimal: string
  currency: 'MYR'
  durationDays: number
  effectiveMonthlyCents: number
  savingsPercent: number
}

export interface BillingSubscriptionStatus {
  plan: 'FREE' | 'PLUS'
  isPlus: boolean
  interval: BillingInterval | null
  expiresAt: string | null
  daysRemaining: number | null
}

export interface BillingSummaryResponse {
  subscription: BillingSubscriptionStatus
  paymentRequests: UserPaymentRequestItem[]
  catalog: {
    currency: 'MYR'
    checkoutEnabled: boolean
    whatsappPhone?: string
    plans: {
      MONTHLY: BillingPlanInfo
      YEARLY: BillingPlanInfo
    }
  }
}

export interface AdminPlusUserItem {
  id: string
  displayName: string
  email: string | null
  avatarUrl: string | null
  referralCode: string | null
  plan: 'FREE' | 'PLUS'
  isPlus: boolean
  planInterval: BillingInterval | null
  planExpiresAt: string | null
  daysRemaining: number | null
  createdAt: string
  lastActiveAt: string | null
}

export interface AdminPlusUsersResponse {
  items: AdminPlusUserItem[]
  activePlusCount: number
}

export interface UploadedPhotoResult {
  objectKey: string
  url: string
  width?: number
  height?: number
}

export type PhotoUploadScope =
  | 'posts'
  | 'logs'
  | 'gallery'
  | 'feedback'
  | 'vault'
  | 'messages'
  | 'avatars'
  | 'billing'

export async function uploadPhotoFiles(
  files: File[],
  scope: PhotoUploadScope = 'posts',
  compressionOptions?: CompressionOptions,
): Promise<UploadedPhotoResult[]> {
  if (files.length === 0) return []

  const compressed = await Promise.all(
    files.map((file) => compressPhotoFile(file, compressionOptions)),
  )

  const { items: presigned } = await api.presignUploadBatch(
    compressed.map((c) => ({ mimeType: c.file.type, sizeBytes: c.file.size })),
    scope,
  )

  await Promise.all(
    compressed.map(async (item, index) => {
      const target = presigned[index]
      const putRes = await fetch(target.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': item.file.type },
        body: item.file,
      })
      if (!putRes.ok) {
        throw new Error('Failed to upload photo to storage.')
      }
    }),
  )

  return compressed.map((item, index) => ({
    objectKey: presigned[index].objectKey,
    url: presigned[index].publicUrl,
    ...(item.width > 0 && item.height > 0 ? { width: item.width, height: item.height } : {}),
  }))
}

export async function uploadPhotoFile(
  file: File,
  scope: PhotoUploadScope = 'posts',
  compressionOptions?: CompressionOptions,
): Promise<UploadedPhotoResult> {
  const [uploaded] = await uploadPhotoFiles([file], scope, compressionOptions)
  return uploaded
}
