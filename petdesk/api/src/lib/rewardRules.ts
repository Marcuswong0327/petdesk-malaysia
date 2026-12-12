import crypto from 'node:crypto'

export const POINTS_PER_100_RM = 1.5
export const WHATSAPP_ADMIN_PHONE = '601116190327'

export type StarterTaskKey =
  | 'ADD_HOMESCREEN'
  | 'ENABLE_NOTIFICATIONS'
  | 'CREATE_PET'
  | 'FIRST_PHOTO_POST'
  | 'FIRST_LIKE'

export interface StarterTaskDefinition {
  key: StarterTaskKey
  title: string
  description: string
  points: number
}

export const STARTER_TASKS: readonly StarterTaskDefinition[] = [
  {
    key: 'ADD_HOMESCREEN',
    title: 'Add PetDesk to Home Screen',
    description: 'Install PetDesk as an app on your phone for instant one-tap access.',
    points: 20,
  },
  {
    key: 'ENABLE_NOTIFICATIONS',
    title: 'Enable Push Notifications',
    description: 'Turn on care reminder and community alerts on your device.',
    points: 20,
  },
  {
    key: 'CREATE_PET',
    title: 'Create Your First Pet Profile',
    description: 'Add your dog, cat, or furry buddy under Calendar or Gallery.',
    points: 15,
  },
  {
    key: 'FIRST_PHOTO_POST',
    title: 'Share Your First Pet Photo',
    description: 'Post a pet photo with a caption to the PetDesk Community feed.',
    points: 30,
  },
  {
    key: 'FIRST_LIKE',
    title: 'Like a Community Post',
    description: 'Tap the heart button on any community post to support fellow pet parents.',
    points: 15,
  },
] as const

export const STARTER_COMPLETE_BONUS_POINTS = 25
export const STARTER_TOTAL_POINTS =
  STARTER_TASKS.reduce((acc, item) => acc + item.points, 0) + STARTER_COMPLETE_BONUS_POINTS

export const REFERRAL_QUALIFIED_POINTS = 100

export interface ReferralMilestoneDefinition {
  target: number
  bonusPoints: number
  label: string
}

export const REFERRAL_MILESTONES: readonly ReferralMilestoneDefinition[] = [
  { target: 3, bonusPoints: 50, label: '3 Qualified Friends' },
  { target: 5, bonusPoints: 100, label: '5 Qualified Friends' },
  { target: 10, bonusPoints: 300, label: '10 Qualified Friends Jackpot' },
] as const

export type DailyHabitKey = 'CARE_LOG' | 'REMINDER' | 'COMMENT' | 'PHOTO_POST'

export interface DailyHabitDefinition {
  key: DailyHabitKey
  title: string
  description: string
  points: number
}

export const DAILY_HABITS: readonly DailyHabitDefinition[] = [
  {
    key: 'CARE_LOG',
    title: 'Log a Pet Care Entry',
    description: 'Record a meal, walk, medicine, or care moment in Calendar.',
    points: 5,
  },
  {
    key: 'REMINDER',
    title: 'Add or Complete a Reminder',
    description: 'Schedule a new care reminder or check off a due one.',
    points: 5,
  },
  {
    key: 'COMMENT',
    title: 'Comment on Another User’s Post',
    description: 'Leave a helpful or friendly comment (3+ chars) on another pet parent’s post.',
    points: 10,
  },
  {
    key: 'PHOTO_POST',
    title: 'Post a Pet Photo to Community',
    description: 'Share a photo + caption update of your pet on the feed.',
    points: 10,
  },
] as const

export const DAILY_HABIT_MAP: Readonly<Record<DailyHabitKey, DailyHabitDefinition>> = {
  CARE_LOG: DAILY_HABITS[0],
  REMINDER: DAILY_HABITS[1],
  COMMENT: DAILY_HABITS[2],
  PHOTO_POST: DAILY_HABITS[3],
}

export const DAILY_HABITS_MAX_POINTS = DAILY_HABITS.reduce((acc, item) => acc + item.points, 0)

/**
 * 7-day repeating habit-gated streak cycle (Day 1 -> Day 7, resets to Day 1 on Day 8).
 * Sum per week = 48 pts.
 */
export const STREAK_CYCLE_POINTS: readonly number[] = [2, 3, 4, 5, 6, 8, 20] as const

export type PointLedgerType =
  | 'ONBOARDING_TASK'
  | 'ONBOARDING_BONUS'
  | 'REFERRAL_QUALIFIED'
  | 'REFERRAL_MILESTONE'
  | 'DAILY_HABIT'
  | 'DAILY_STREAK'
  | 'REDEMPTION'
  | 'REDEMPTION_REFUND'
  | 'ADMIN_ADJUSTMENT'

export const REWARD_CATEGORIES = ['CAT', 'DOG', 'UNIVERSAL'] as const
export type RewardCategory = (typeof REWARD_CATEGORIES)[number]

export const REDEMPTION_STATUSES = ['PENDING', 'APPROVED', 'SHIPPED', 'REJECTED'] as const
export type RedemptionStatus = (typeof REDEMPTION_STATUSES)[number]

/**
 * Converts points to Malaysian Ringgit at 100 pts = RM 1.50.
 */
export function pointsToRm(points: number): number {
  return Math.round(((points / 100) * POINTS_PER_100_RM) * 100) / 100
}

export function formatPointsRm(points: number): string {
  return `RM ${pointsToRm(points).toFixed(2)}`
}

/**
 * Returns the calendar date string ('YYYY-MM-DD') in Malaysia time (Asia/Kuala_Lumpur, UTC+8).
 */
export function getMalaysiaDateKey(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kuala_Lumpur',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const year = parts.find((p) => p.type === 'year')?.value ?? '1970'
  const month = parts.find((p) => p.type === 'month')?.value ?? '01'
  const day = parts.find((p) => p.type === 'day')?.value ?? '01'
  return `${year}-${month}-${day}`
}

/**
 * Returns the previous calendar day ('YYYY-MM-DD') for a given 'YYYY-MM-DD' date key.
 */
export function getPreviousDateKey(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map((n) => Number(n))
  const utc = new Date(Date.UTC(y, (m || 1) - 1, d || 1))
  utc.setUTCDate(utc.getUTCDate() - 1)
  const yyyy = utc.getUTCFullYear()
  const mm = String(utc.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(utc.getUTCDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

export function getStreakCycleDay(streakCount: number): number {
  if (streakCount <= 0) return 0
  return ((streakCount - 1) % STREAK_CYCLE_POINTS.length) + 1
}

export function getStreakPointsForCount(streakCount: number): number {
  if (streakCount <= 0) return 0
  const idx = (streakCount - 1) % STREAK_CYCLE_POINTS.length
  return STREAK_CYCLE_POINTS[idx] ?? STREAK_CYCLE_POINTS[0]
}

export interface StreakComputationResult {
  alreadyCountedToday: boolean
  nextCurrentStreak: number
  nextLongestStreak: number
  cycleDay: number
  streakPoints: number
}

export function computeNextStreakState(params: {
  lastStreakDate: string | null
  currentStreak: number
  longestStreak: number
  todayDateKey: string
}): StreakComputationResult {
  const { lastStreakDate, currentStreak, longestStreak, todayDateKey } = params
  if (lastStreakDate === todayDateKey) {
    return {
      alreadyCountedToday: true,
      nextCurrentStreak: currentStreak,
      nextLongestStreak: longestStreak,
      cycleDay: getStreakCycleDay(currentStreak),
      streakPoints: 0,
    }
  }

  const yesterdayKey = getPreviousDateKey(todayDateKey)
  const nextCurrentStreak = lastStreakDate === yesterdayKey ? currentStreak + 1 : 1
  const nextLongestStreak = Math.max(longestStreak, nextCurrentStreak)
  const cycleDay = getStreakCycleDay(nextCurrentStreak)
  const streakPoints = getStreakPointsForCount(nextCurrentStreak)

  return {
    alreadyCountedToday: false,
    nextCurrentStreak,
    nextLongestStreak,
    cycleDay,
    streakPoints,
  }
}

/**
 * Returns the live displayed streak count (0 if user missed yesterday and hasn't done a habit today).
 */
export function getEffectiveCurrentStreak(params: {
  lastStreakDate: string | null
  currentStreak: number
  todayDateKey: string
}): number {
  const { lastStreakDate, currentStreak, todayDateKey } = params
  if (!lastStreakDate || currentStreak <= 0) return 0
  if (lastStreakDate === todayDateKey) return currentStreak
  if (lastStreakDate === getPreviousDateKey(todayDateKey)) return currentStreak
  return 0
}

/**
 * Generates a short human-readable redemption code (e.g., PD-4K9A2) excluding confusing O/0/I/1 chars.
 */
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export function generateRedemptionCode(): string {
  const bytes = crypto.randomBytes(5)
  let suffix = ''
  for (let i = 0; i < 5; i += 1) {
    suffix += CODE_ALPHABET[bytes[i]! % CODE_ALPHABET.length]
  }
  return `PD-${suffix}`
}

export interface WhatsAppRedemptionMessageInput {
  redemptionCode: string
  itemTitle: string
  pointsSpent: number
  displayName: string
  referralCode?: string | null
  email?: string | null
}

export function buildRedemptionWhatsAppMessage(input: WhatsAppRedemptionMessageInput): string {
  const accountDetail = input.referralCode
    ? `${input.displayName} (Code: ${input.referralCode})`
    : input.email
      ? `${input.displayName} (${input.email})`
      : input.displayName

  return [
    "Hi PetDesk Malaysia! 🐾 I'm from PetDesk and would like to exchange my points for a reward:",
    '',
    `• Redemption Code: ${input.redemptionCode}`,
    `• Gift: ${input.itemTitle}`,
    `• Points Redeemed: ${input.pointsSpent} pts (${formatPointsRm(input.pointsSpent)})`,
    `• PetDesk Account: ${accountDetail}`,
    '',
    'Please let me know what delivery / Touch \'n Go details you need!',
  ].join('\n')
}

export function buildRedemptionWhatsAppUrl(input: WhatsAppRedemptionMessageInput): string {
  const message = buildRedemptionWhatsAppMessage(input)
  return `https://wa.me/${WHATSAPP_ADMIN_PHONE}?text=${encodeURIComponent(message)}`
}

export function starterTaskIdempotencyKey(userId: string, key: StarterTaskKey): string {
  return `starter_task:${userId}:${key}`
}

export function starterBonusIdempotencyKey(userId: string): string {
  return `starter_bonus:${userId}`
}

export function referralQualifiedIdempotencyKey(referredUserId: string): string {
  return `referral_qualified:${referredUserId}`
}

export function referralMilestoneIdempotencyKey(referrerId: string, target: number): string {
  return `referral_milestone:${referrerId}:${target}`
}

export function dailyHabitIdempotencyKey(
  userId: string,
  habitKey: DailyHabitKey,
  dateKey: string,
): string {
  return `daily_habit:${userId}:${habitKey}:${dateKey}`
}

export function dailyStreakIdempotencyKey(userId: string, dateKey: string): string {
  return `daily_streak:${userId}:${dateKey}`
}

export function redemptionSpendIdempotencyKey(redemptionId: string): string {
  return `redemption_spend:${redemptionId}`
}

export function redemptionRefundIdempotencyKey(redemptionId: string): string {
  return `redemption_refund:${redemptionId}`
}
