import type { QueryClient } from '@tanstack/react-query'
import type { ToastInput } from '../contexts/ToastContext'
import type { RewardEarnedSummary } from './api'

export function formatRewardEarnedToast(reward: RewardEarnedSummary): string | null {
  if (!reward || reward.pointsAwarded <= 0) return null
  if (reward.streakPoints > 0 && reward.currentStreak > 0) {
    return `🎉 +${reward.pointsAwarded} pts earned! 🔥 ${reward.currentStreak}-day streak (+${reward.streakPoints} bonus)`
  }
  return `🎉 +${reward.pointsAwarded} PetDesk pts earned!`
}

export function notifyRewardEarned(params: {
  reward?: RewardEarnedSummary | null
  starterPointsAwarded?: number
  showToast: (input: ToastInput | string) => void
  queryClient: QueryClient
}): void {
  const { reward, starterPointsAwarded, showToast, queryClient } = params

  const toastText = reward
    ? formatRewardEarnedToast(reward)
    : starterPointsAwarded && starterPointsAwarded > 0
      ? `🎉 +${starterPointsAwarded} Starter Quest pts earned!`
      : null

  if (!toastText) return

  showToast({ message: toastText, tone: 'success', durationMs: 4000 })
  void Promise.all([
    queryClient.invalidateQueries({ queryKey: ['rewards', 'overview'] }),
    queryClient.invalidateQueries({ queryKey: ['auth', 'me'] }),
  ])
}
