import { useQuery } from '@tanstack/react-query'
import { getAdminMetricsServerFn, getSystemAuditServerFn } from '../api/admin.server'

export const ADMIN_KEYS = {
  all: ['admin'] as const,
  metrics: () => [...ADMIN_KEYS.all, 'metrics'] as const,
  audit: () => [...ADMIN_KEYS.all, 'audit'] as const,
}

export function useAdminMetricsQuery() {
  return useQuery({
    queryKey: ADMIN_KEYS.metrics(),
    queryFn: async () => getAdminMetricsServerFn(),
    refetchInterval: 10000,
  })
}

export function useSystemAuditQuery() {
  return useQuery({
    queryKey: ADMIN_KEYS.audit(),
    queryFn: async () => getSystemAuditServerFn(),
  })
}
