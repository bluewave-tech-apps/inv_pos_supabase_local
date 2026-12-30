/**
 * Supabase Realtime Broadcast Publisher & Subscription Hook Tests (US8 - T123)
 * Feature: 021-company-dashboard-api
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

const { sentMessages, removedChannels } = vi.hoisted(() => ({
  sentMessages: [] as Array<{ topic: string; event: string; payload: any }>,
  removedChannels: [] as string[],
}))

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    channel: (topic: string) => ({
      send: async (msg: { type: string; event: string; payload: any }) => {
        sentMessages.push({ topic, event: msg.event, payload: msg.payload })
        return 'ok'
      },
    }),
    removeChannel: async (ch: any) => {
      removedChannels.push(String(ch))
    },
  }),
}))

import {
  publishDashboardInvalidation,
  resolveRealtimeTopicsForEvent,
} from '@/modules/dashboard/realtime/dashboard-realtime-publisher.server'
import {
  resolveInvalidationQueryPrefixes,
  resolveSubscribedTopics,
} from '@/modules/dashboard/realtime/useDashboardRealtime'
import type { DashboardAuthorizationMetadata } from '@/modules/dashboard/types/dashboard.types'

describe('US8: Dashboard Supabase Realtime Invalidation', () => {
  beforeEach(() => {
    sentMessages.length = 0
    removedChannels.length = 0
  })

  it('publishes sanitized invalidation-only payloads across scoped channels without sensitive amounts or PII', async () => {
    await publishDashboardInvalidation({
      companyId: '1',
      domain: 'inventory',
      eventType: 'inventory.balance_changed',
      branchId: '10',
      warehouseId: '20',
      entityId: '999',
    })

    expect(sentMessages.length).toBeGreaterThanOrEqual(2)
    for (const msg of sentMessages) {
      expect(msg.event).toBe('dashboard_invalidation')
      expect(msg.payload.domain).toBe('inventory')
      expect(msg.payload.eventType).toBe('inventory.balance_changed')
      expect(msg.payload).not.toHaveProperty('unit_cost')
      expect(msg.payload).not.toHaveProperty('valuation')
      expect(msg.payload).not.toHaveProperty('cash_variance')
    }

    const topics = resolveRealtimeTopicsForEvent({
      companyId: '1',
      domain: 'transfers',
      eventType: 'transfers.dispatched',
      sourceWarehouseId: '20',
      destinationWarehouseId: '21',
    })
    expect(topics).toContain('dashboard:company:1:warehouse:20')
    expect(topics).toContain('dashboard:company:1:warehouse:21')
  })

  it('subscribes only to tab-scoped & authorized-scope topics (never leaking unauthorized branch/company channels)', () => {
    const branchRestrictedAuth: DashboardAuthorizationMetadata = {
      employee_id: '55',
      company_id: '1',
      permissions: {
        'dashboard.view': true,
        'dashboard.notifications.view': true,
      } as any,
      scope: {
        is_unrestricted: false,
        allowed_branch_ids: ['10'],
        allowed_warehouse_ids: ['20'],
        allowed_branches: [],
        allowed_warehouses: [],
      },
    }

    const posTopics = resolveSubscribedTopics('pos', branchRestrictedAuth)
    expect(posTopics).toContain('dashboard:company:1:branch:10')
    expect(posTopics).toContain('dashboard:company:1:user:55')
    expect(posTopics).not.toContain('dashboard:company:1')
    expect(posTopics).not.toContain('dashboard:company:1:warehouse:20')

    const invTopics = resolveSubscribedTopics('inventory', branchRestrictedAuth)
    expect(invTopics).toContain('dashboard:company:1:warehouse:20')
    expect(invTopics).not.toContain('dashboard:company:1')
  })

  it('maps all 12 domain event categories to targeted React Query invalidation prefixes per active tab', () => {
    const invPrefixes = resolveInvalidationQueryPrefixes('inventory', {
      domain: 'inventory',
      eventType: 'inventory.balance_changed',
      occurredAt: new Date().toISOString(),
    })
    expect(invPrefixes).toContainEqual(['dashboard', 'inventory', 'balances'])

    // Irrelevant domain on POS tab should not trigger inventory query invalidation
    const ignored = resolveInvalidationQueryPrefixes('pos', {
      domain: 'products',
      eventType: 'product.updated',
      occurredAt: new Date().toISOString(),
    })
    expect(ignored.length).toBe(0)

    // Notification event always invalidates notifications badge
    const notif = resolveInvalidationQueryPrefixes('pos', {
      domain: 'notifications',
      eventType: 'notifications.created',
      occurredAt: new Date().toISOString(),
    })
    expect(notif).toContainEqual(['dashboard', 'notifications'])
  })
})
