/**
 * Client-Side Debounced, Deduped, Tab-Scoped & Auth-Aware Realtime Invalidation Hook
 * Feature: 021-company-dashboard-api (T135)
 * @module modules/dashboard/realtime/useDashboardRealtime
 */

import { useEffect, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase/client'
import type { DashboardAuthorizationMetadata } from '../types/dashboard.types'
import type { DashboardRealtimeInvalidationEvent } from './dashboard-realtime-publisher.server'

export type DashboardTabKey =
  | 'overview'
  | 'products'
  | 'inventory'
  | 'purchasing'
  | 'receiving'
  | 'pos'
  | 'shifts'
  | 'stock-count'
  | 'transfers'
  | 'notifications'
  | 'analytics'

export const DASHBOARD_REALTIME_DEBOUNCE_MS = 500

export function resolveSubscribedTopics(
  activeTab: DashboardTabKey,
  authMeta: DashboardAuthorizationMetadata | null | undefined,
): string[] {
  if (!authMeta) return []

  const companyId = authMeta.company_id
  const employeeId = authMeta.employee_id
  const topics = new Set<string>()

  // Lightweight notification badge subscription for authorized viewers
  if (authMeta.permissions['dashboard.notifications.view']) {
    topics.add(`dashboard:company:${companyId}:user:${employeeId}`)
    if (authMeta.scope.is_unrestricted) {
      topics.add(`dashboard:company:${companyId}`)
    } else {
      for (const bId of authMeta.scope.allowed_branch_ids) {
        topics.add(`dashboard:company:${companyId}:branch:${bId}`)
      }
    }
  }

  // Tab-scoped operational channels (respecting authorized scope)
  if (activeTab === 'overview' || activeTab === 'products') {
    if (authMeta.scope.is_unrestricted) {
      topics.add(`dashboard:company:${companyId}`)
    }
  }

  if (
    activeTab === 'overview' ||
    activeTab === 'inventory' ||
    activeTab === 'purchasing' ||
    activeTab === 'receiving' ||
    activeTab === 'stock-count' ||
    activeTab === 'transfers'
  ) {
    if (authMeta.scope.is_unrestricted) {
      topics.add(`dashboard:company:${companyId}`)
    }
    for (const wId of authMeta.scope.allowed_warehouse_ids) {
      topics.add(`dashboard:company:${companyId}:warehouse:${wId}`)
    }
  }

  if (
    activeTab === 'overview' ||
    activeTab === 'purchasing' ||
    activeTab === 'receiving' ||
    activeTab === 'pos' ||
    activeTab === 'shifts'
  ) {
    for (const bId of authMeta.scope.allowed_branch_ids) {
      topics.add(`dashboard:company:${companyId}:branch:${bId}`)
    }
  }

  return Array.from(topics)
}

export function resolveInvalidationQueryPrefixes(
  activeTab: DashboardTabKey,
  evt: DashboardRealtimeInvalidationEvent,
): Array<readonly string[]> {
  const prefixes: Array<readonly string[]> = []

  if (evt.domain === 'notifications') {
    prefixes.push(['dashboard', 'notifications'])
    return prefixes
  }

  if (evt.domain === 'products' && (activeTab === 'overview' || activeTab === 'products')) {
    prefixes.push(['dashboard', 'products'], ['dashboard', 'overview', 'kpis'], ['dashboard', 'overview', 'summary'])
  } else if (evt.domain === 'inventory' && (activeTab === 'overview' || activeTab === 'inventory')) {
    if (evt.eventType.includes('reservation')) {
      prefixes.push(['dashboard', 'inventory', 'reserved'], ['dashboard', 'inventory', 'balances'], ['dashboard', 'inventory', 'summary'], ['dashboard', 'overview', 'kpis'])
    } else {
      prefixes.push(['dashboard', 'inventory', 'balances'], ['dashboard', 'inventory', 'low-stock'], ['dashboard', 'inventory', 'out-of-stock'], ['dashboard', 'inventory', 'summary'], ['dashboard', 'overview'])
    }
  } else if (evt.domain === 'purchasing' && (activeTab === 'overview' || activeTab === 'purchasing' || activeTab === 'inventory')) {
    prefixes.push(['dashboard', 'purchasing'], ['dashboard', 'inventory', 'incoming'], ['dashboard', 'overview', 'kpis'], ['dashboard', 'overview', 'attention'])
  } else if (evt.domain === 'receiving' && (activeTab === 'overview' || activeTab === 'receiving' || activeTab === 'purchasing' || activeTab === 'inventory')) {
    prefixes.push(['dashboard', 'receiving'], ['dashboard', 'purchasing'], ['dashboard', 'inventory', 'balances'], ['dashboard', 'inventory', 'incoming'], ['dashboard', 'overview'])
  } else if (evt.domain === 'pos' && (activeTab === 'overview' || activeTab === 'pos')) {
    prefixes.push(['dashboard', 'pos'], ['dashboard', 'overview', 'kpis'], ['dashboard', 'overview', 'attention'])
  } else if (evt.domain === 'shifts' && (activeTab === 'overview' || activeTab === 'shifts' || activeTab === 'pos')) {
    prefixes.push(['dashboard', 'shifts'], ['dashboard', 'pos', 'terminals'], ['dashboard', 'overview', 'kpis'])
  } else if (evt.domain === 'cash' && (activeTab === 'overview' || activeTab === 'pos' || activeTab === 'shifts')) {
    prefixes.push(['dashboard', 'pos', 'cash-variances'], ['dashboard', 'pos', 'awaiting-close'], ['dashboard', 'shifts', 'reconciliation'], ['dashboard', 'overview', 'attention'])
  } else if (evt.domain === 'stock_count' && (activeTab === 'overview' || activeTab === 'stock-count' || activeTab === 'inventory')) {
    if (evt.eventType.includes('approved') || evt.eventType.includes('posted')) {
      prefixes.push(['dashboard', 'stock-count'], ['dashboard', 'inventory', 'balances'], ['dashboard', 'inventory', 'summary'], ['dashboard', 'overview'])
    } else {
      prefixes.push(['dashboard', 'stock-count'], ['dashboard', 'overview', 'kpis'], ['dashboard', 'overview', 'attention'])
    }
  } else if (evt.domain === 'transfers' && (activeTab === 'overview' || activeTab === 'transfers' || activeTab === 'inventory')) {
    prefixes.push(['dashboard', 'transfers'], ['dashboard', 'inventory', 'balances'], ['dashboard', 'overview', 'attention'])
  }

  return prefixes
}

export function useDashboardRealtime(
  activeTab: DashboardTabKey,
  authMeta: DashboardAuthorizationMetadata | null | undefined,
) {
  const queryClient = useQueryClient()
  const debounceTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map())
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const retryAttemptRef = useRef<number>(0)

  useEffect(() => {
    if (!supabase || !authMeta || !authMeta.permissions['dashboard.view']) {
      return
    }

    const client = supabase
    const topics = resolveSubscribedTopics(activeTab, authMeta)
    if (topics.length === 0) return

    let disposed = false
    const activeChannels = new Map<string, ReturnType<typeof client.channel>>()

    const scheduleInvalidation = (prefix: readonly string[]) => {
      const key = prefix.join(':')
      const existing = debounceTimersRef.current.get(key)
      if (existing) clearTimeout(existing)

      const timer = setTimeout(() => {
        debounceTimersRef.current.delete(key)
        if (!disposed) {
          void queryClient.invalidateQueries({ queryKey: [...prefix] })
        }
      }, DASHBOARD_REALTIME_DEBOUNCE_MS)

      debounceTimersRef.current.set(key, timer)
    }

    const teardownAll = () => {
      for (const ch of activeChannels.values()) {
        void client.removeChannel(ch)
      }
      activeChannels.clear()
      for (const t of debounceTimersRef.current.values()) {
        clearTimeout(t)
      }
      debounceTimersRef.current.clear()
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current)
        reconnectTimerRef.current = null
      }
    }

    const connectAll = () => {
      if (disposed) return
      for (const topic of topics) {
        if (activeChannels.has(topic)) continue // Deduplication guard
        const channel = client
          .channel(topic)
          .on(
            'broadcast' as any,
            { event: 'dashboard_invalidation' } as any,
            (msg: { payload?: DashboardRealtimeInvalidationEvent }) => {
              if (!msg?.payload || disposed) return
              const prefixes = resolveInvalidationQueryPrefixes(activeTab, msg.payload)
              for (const p of prefixes) {
                scheduleInvalidation(p)
              }
            },
          )
          .subscribe((status) => {
            if (disposed) return
            if (status === 'SUBSCRIBED') {
              if (retryAttemptRef.current > 0) {
                retryAttemptRef.current = 0
                void queryClient.invalidateQueries({ queryKey: ['dashboard', activeTab] })
              }
            } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
              const attempt = retryAttemptRef.current + 1
              retryAttemptRef.current = attempt
              const delayMs = Math.min(30_000, 1000 * Math.pow(2, attempt - 1))
              if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current)
              reconnectTimerRef.current = setTimeout(() => {
                if (disposed) return
                teardownAll()
                connectAll()
              }, delayMs)
            }
          })

        activeChannels.set(topic, channel)
      }
    }

    connectAll()

    const { data: authListener } = client.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT' || event === 'USER_UPDATED') {
        if (event === 'SIGNED_OUT') {
          disposed = true
          teardownAll()
        }
      }
    })

    return () => {
      disposed = true
      authListener?.subscription?.unsubscribe()
      teardownAll()
    }
  }, [activeTab, authMeta, queryClient])
}
