/**
 * Supabase Realtime Authorization Invalidation Service
 * Feature: 003-auth-rbac-system
 * @module modules/rbac/services/realtime-invalidation
 */

import { useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase/client'
import { AUTH_PROFILE_QUERY_KEY, useAuthorization } from '../hooks/useAuthorization'

export const REALTIME_SECURITY_CHANNEL = 'system:security-authorization'

/**
 * Hook: Subscribes to Supabase Realtime broadcast channel for instant permission
 * changes and revocations, triggering reactive query cache invalidation.
 */
export function useSecurityRealtimeListener() {
  const queryClient = useQueryClient()
  const { profile } = useAuthorization()
  const currentEmployeeId = profile?.employeeId

  useEffect(() => {
    if (!supabase || !currentEmployeeId) return

    const channel = supabase
      .channel(REALTIME_SECURITY_CHANNEL)
      .on('broadcast', { event: 'permission_invalidated' }, (payload: any) => {
        const targetEmployeeId = payload?.payload?.employeeId
        // If target is global (undefined) or matches current employee, invalidate
        if (!targetEmployeeId || targetEmployeeId === currentEmployeeId) {
          queryClient.invalidateQueries({ queryKey: AUTH_PROFILE_QUERY_KEY })
          queryClient.invalidateQueries({ queryKey: ['security'] })
        }
      })
      .subscribe((status, err) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          // Log non-fatal warning so application continues working gracefully if Realtime is unreachable
          console.warn('[Realtime] Security channel notice:', status, err?.message || '')
        }
      })

    return () => {
      supabase.removeChannel(channel)
    }
  }, [currentEmployeeId, queryClient])
}

/**
 * Client helper to broadcast an authorization invalidation signal
 */
export async function broadcastPermissionInvalidation(targetEmployeeId?: string) {
  if (!supabase) return

  try {
    const channel = supabase.channel(REALTIME_SECURITY_CHANNEL)
    await channel.subscribe()
    await channel.send({
      type: 'broadcast',
      event: 'permission_invalidated',
      payload: { employeeId: targetEmployeeId, timestamp: new Date().toISOString() },
    })
  } catch (err: any) {
    console.warn('[Realtime] Failed to broadcast permission invalidation:', err?.message || err)
  }
}
