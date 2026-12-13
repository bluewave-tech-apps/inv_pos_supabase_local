/**
 * Client-Side Tenant Context Hook with TanStack Query & Realtime Invalidation
 * @module modules/tenant-context/hooks/useTenantContext
 */

import { useEffect } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase/client'
import { isBrowserOffline } from '@/lib/pwa/connectivity'
import { useAuth } from '@/modules/auth/hooks/useAuth'
import { getTenantContextServerFn } from '../api/tenant-context.server'
import type { TenantContext } from '../types/tenant-context.types'

export const TENANT_CONTEXT_QUERY_KEY = ['tenant-context'] as const

export function useTenantContextQuery() {
  const { isAuthenticated, user, tenantContext: storeContext } = useAuth()
  const queryClient = useQueryClient()

  const query = useQuery<TenantContext>({
    queryKey: [...TENANT_CONTEXT_QUERY_KEY, user?.id ?? 'anonymous'],
    queryFn: () => getTenantContextServerFn(),
    enabled: Boolean(isAuthenticated && user?.id && !isBrowserOffline()),
    staleTime: 30_000,
    refetchOnWindowFocus: true,
    initialData: storeContext ?? undefined,
  })

  const activeTenantId = query.data?.tenantId ?? storeContext?.tenantId ?? null

  // Subscribe to control-plane invalidation broadcasts via Supabase Realtime
  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      !isAuthenticated ||
      !activeTenantId ||
      isBrowserOffline()
    ) {
      return
    }

    const channel = supabase
      .channel(`tenant-context:${activeTenantId}`)
      .on('broadcast', { event: 'tenant_context_changed' }, () => {
        void queryClient.invalidateQueries({ queryKey: TENANT_CONTEXT_QUERY_KEY })
      })
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [isAuthenticated, activeTenantId, queryClient])

  return query
}
