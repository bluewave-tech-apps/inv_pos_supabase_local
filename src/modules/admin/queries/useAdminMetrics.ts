import { useQuery } from '@tanstack/react-query'
import { getAdminMetricsServerFn, getSystemAuditServerFn } from '../api/admin.server'

export const ADMIN_KEYS = {
  all: ['admin'] as const,
  metrics: () => [...ADMIN_KEYS.all, 'metrics'] as const,
  audit: () => [...ADMIN_KEYS.all, 'audit'] as const,
}

function shouldRetryAuthError(failureCount: number, error: unknown): boolean {
  if (error instanceof Error) {
    const msg = error.message.toUpperCase()
    if (msg.includes('UNAUTHORIZED') || msg.includes('FORBIDDEN') || msg.includes('401') || msg.includes('403')) {
      return false
    }
  }
  return failureCount < 2
}

export function useAdminMetricsQuery(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: ADMIN_KEYS.metrics(),
    queryFn: async () => getAdminMetricsServerFn(),
    enabled: options?.enabled ?? true,
    refetchInterval: 10000,
    retry: shouldRetryAuthError,
  })
}

export function useSystemAuditQuery(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: ADMIN_KEYS.audit(),
    queryFn: async () => getSystemAuditServerFn(),
    enabled: options?.enabled ?? true,
    retry: shouldRetryAuthError,
  })
}
