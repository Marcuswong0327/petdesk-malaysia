import type { QueryClient } from '@tanstack/react-query'
import type { ToastInput } from '../contexts/ToastContext'
import type { RewardEarnedSummary } from './api'
import { readStoredLanguage, type LanguageCode } from './i18n'
import { translate } from '../i18n'

export function formatRewardEarnedToast(
  reward: RewardEarnedSummary,
  language: LanguageCode = readStoredLanguage(),
): string | null {
  if (!reward || reward.pointsAwarded <= 0) return null
  if (reward.streakPoints > 0 && reward.currentStreak > 0) {
    return translate(language, 'toast.rewardWithStreak', {
      points: reward.pointsAwarded,
      streak: reward.currentStreak,
      bonus: reward.streakPoints,
    })
  }
  return translate(language, 'toast.rewardEarned', { points: reward.pointsAwarded })
}

export function notifyRewardEarned(params: {
  reward?: RewardEarnedSummary | null
  starterPointsAwarded?: number
  showToast: (input: ToastInput | string) => void
  queryClient: QueryClient
  language?: LanguageCode
}): void {
  const { reward, starterPointsAwarded, showToast, queryClient, language } = params
  const activeLanguage = language ?? readStoredLanguage()

  const toastText = reward
    ? formatRewardEarnedToast(reward, activeLanguage)
    : starterPointsAwarded && starterPointsAwarded > 0
      ? translate(activeLanguage, 'toast.starterEarned', { points: starterPointsAwarded })
      : null

  if (!toastText) return

  showToast({ message: toastText, tone: 'success', durationMs: 4000 })
  void Promise.all([
    queryClient.invalidateQueries({ queryKey: ['rewards', 'overview'] }),
    queryClient.invalidateQueries({ queryKey: ['auth', 'me'] }),
  ])
}
