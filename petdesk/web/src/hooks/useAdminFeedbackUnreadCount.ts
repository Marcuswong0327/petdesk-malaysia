import { useQuery } from '@tanstack/react-query'
import { useAuth } from '../contexts/AuthContext'
import { api } from '../lib/api'

export const ADMIN_FEEDBACK_UNREAD_QUERY_KEY = ['admin', 'feedback', 'unread-count'] as const

export function useAdminFeedbackUnreadCount(): number {
  const { user } = useAuth()
  const isAdmin = Boolean(user?.isAdmin)

  const query = useQuery({
    queryKey: ADMIN_FEEDBACK_UNREAD_QUERY_KEY,
    queryFn: () => api.getAdminFeedbackUnreadCount(),
    enabled: isAdmin,
    staleTime: 60_000,
    refetchOnWindowFocus: true,
  })

  return query.data?.unreadCount ?? 0
}
