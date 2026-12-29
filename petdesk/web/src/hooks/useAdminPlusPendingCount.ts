import { useQuery } from '@tanstack/react-query'
import { useAuth } from '../contexts/AuthContext'
import { api } from '../lib/api'

export const ADMIN_PLUS_PENDING_QUERY_KEY = ['admin', 'plus', 'pending-count'] as const

export function useAdminPlusPendingCount(): number {
  const { user } = useAuth()
  const isAdmin = Boolean(user?.isAdmin)

  const query = useQuery({
    queryKey: ADMIN_PLUS_PENDING_QUERY_KEY,
    queryFn: () => api.getAdminPlusPendingCount(),
    enabled: isAdmin,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  })

  return query.data?.pendingCount ?? 0
}
