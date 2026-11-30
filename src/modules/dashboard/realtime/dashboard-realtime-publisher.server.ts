/**
 * Server-Side Supabase Realtime Broadcast Invalidation Publisher
 * Feature: 021-company-dashboard-api (T134)
 *
 * Emits invalidation-only signals (zero prices, costs, cash amounts, or PII)
 * across company, branch, warehouse, and employee-scoped Broadcast channels
 * covering all 12 operational event categories without Redis.
 *
 * @module modules/dashboard/realtime/dashboard-realtime-publisher.server
 */

import { getSupabaseAdmin } from '@/lib/supabase/admin'

export type DashboardRealtimeDomain =
  | 'products'
  | 'inventory'
  | 'purchasing'
  | 'receiving'
  | 'pos'
  | 'shifts'
  | 'cash'
  | 'stock_count'
  | 'transfers'
  | 'notifications'

export interface DashboardRealtimeInvalidationEvent {
  domain: DashboardRealtimeDomain
  eventType: string
  branchId?: string | null
  warehouseId?: string | null
  entityId?: string | null
  occurredAt: string
}

export interface PublishDashboardInvalidationInput {
  companyId: string | bigint
  domain: DashboardRealtimeDomain
  eventType: string
  branchId?: string | bigint | null
  warehouseId?: string | bigint | null
  sourceWarehouseId?: string | bigint | null
  destinationWarehouseId?: string | bigint | null
  recipientEmployeeId?: string | bigint | null
  entityId?: string | bigint | null
}

export function resolveRealtimeTopicsForEvent(
  input: PublishDashboardInvalidationInput,
): string[] {
  const companyId = String(input.companyId)
  const topics = new Set<string>()

  if (input.domain === 'products') {
    topics.add(`dashboard:company:${companyId}`)
  }

  if (input.domain === 'notifications') {
    if (input.recipientEmployeeId) {
      topics.add(`dashboard:company:${companyId}:user:${String(input.recipientEmployeeId)}`)
    } else if (input.branchId) {
      topics.add(`dashboard:company:${companyId}:branch:${String(input.branchId)}`)
    } else {
      topics.add(`dashboard:company:${companyId}`)
    }
  }

  if (input.branchId) {
    topics.add(`dashboard:company:${companyId}:branch:${String(input.branchId)}`)
  }
  if (input.warehouseId) {
    topics.add(`dashboard:company:${companyId}:warehouse:${String(input.warehouseId)}`)
  }
  if (input.sourceWarehouseId) {
    topics.add(`dashboard:company:${companyId}:warehouse:${String(input.sourceWarehouseId)}`)
  }
  if (input.destinationWarehouseId) {
    topics.add(`dashboard:company:${companyId}:warehouse:${String(input.destinationWarehouseId)}`)
  }

  // Unrestricted company viewers listen to company channel for inventory/operational rollups
  if (input.domain === 'inventory' || input.domain === 'purchasing' || input.domain === 'receiving') {
    topics.add(`dashboard:company:${companyId}`)
  }

  return Array.from(topics)
}

export async function publishDashboardInvalidation(
  input: PublishDashboardInvalidationInput,
): Promise<void> {
  try {
    const supabase = getSupabaseAdmin()
    const topics = resolveRealtimeTopicsForEvent(input)

    // Strictly sanitized invalidation payload (zero financial values or PII)
    const payload: DashboardRealtimeInvalidationEvent = {
      domain: input.domain,
      eventType: input.eventType,
      branchId: input.branchId ? String(input.branchId) : null,
      warehouseId: input.warehouseId ? String(input.warehouseId) : null,
      entityId: input.entityId ? String(input.entityId) : null,
      occurredAt: new Date().toISOString(),
    }

    await Promise.all(
      topics.map(async (topic) => {
        const channel = supabase.channel(topic)
        await channel.send({
          type: 'broadcast',
          event: 'dashboard_invalidation',
          payload,
        })
        await supabase.removeChannel(channel)
      }),
    )
  } catch (err) {
    console.warn('[DashboardRealtime] Non-fatal broadcast publish error:', err)
  }
}
