/**
 * Short-TTL Tenant Context Cache with PostgreSQL LISTEN/NOTIFY + Supabase Realtime Invalidation
 *
 * - Short TTL (default 30s) avoids redundant DB round-trips across reads.
 * - Never used as sole source for mutations or security-sensitive actions (`bypassCache: true`).
 * - Immediately evicts affected entries when PostgreSQL emits `tenant_context_changed`.
 *
 * @module modules/tenant-context/services/tenant-context-cache.server
 */

import pg from 'pg'
import {
  DEFAULT_PG_KEEPALIVE_INITIAL_DELAY_MS,
  formatPgErrorDiagnostics,
  resolvePgConnectionTimeoutMs,
  resolvePgSslConfig,
} from '@/lib/db/pg-config.server'
import { getSupabaseAdmin } from '@/lib/supabase/admin'
import type { TenantContext } from '../types/tenant-context.types'

const DEFAULT_CACHE_TTL_MS = 30_000
const MAX_CACHE_ENTRIES = 2000

interface CacheEntry {
  context: TenantContext
  expiresAt: number
}

const userCache = new Map<string, CacheEntry>()
const tenantIndex = new Map<string, Set<string>>()

let listenClient: pg.Client | null = null
let listenerStarting = false
let reconnectTimer: ReturnType<typeof setTimeout> | null = null

function resolveCacheTtlMs(): number {
  const raw = Number(process.env.TENANT_CONTEXT_CACHE_TTL_MS)
  return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : DEFAULT_CACHE_TTL_MS
}

export function getCachedTenantContext(authUserId: string): TenantContext | null {
  const entry = userCache.get(authUserId)
  if (!entry) return null

  if (Date.now() > entry.expiresAt) {
    invalidateTenantContextByUser(authUserId)
    return null
  }

  return entry.context
}

export function setCachedTenantContext(
  authUserId: string,
  context: TenantContext,
  ttlMs = resolveCacheTtlMs(),
): void {
  // Never cache transient system errors or unauthenticated placeholders
  if (!context.access.authenticated || context.access.decisionCode === 'SYSTEM_ERROR') {
    return
  }

  if (userCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = userCache.keys().next().value
    if (oldestKey) {
      invalidateTenantContextByUser(oldestKey)
    }
  }

  userCache.set(authUserId, {
    context,
    expiresAt: Date.now() + ttlMs,
  })

  if (context.tenantId) {
    let users = tenantIndex.get(context.tenantId)
    if (!users) {
      users = new Set<string>()
      tenantIndex.set(context.tenantId, users)
    }
    users.add(authUserId)
  }
}

export function invalidateTenantContextByUser(authUserId: string): void {
  const existing = userCache.get(authUserId)
  userCache.delete(authUserId)
  if (existing?.context.tenantId) {
    const users = tenantIndex.get(existing.context.tenantId)
    users?.delete(authUserId)
    if (users && users.size === 0) {
      tenantIndex.delete(existing.context.tenantId)
    }
  }
}

export function invalidateTenantContextByTenant(tenantId: string): void {
  const users = tenantIndex.get(tenantId)
  if (!users) return
  for (const authUserId of users) {
    userCache.delete(authUserId)
  }
  tenantIndex.delete(tenantId)
}

export function clearTenantContextCache(): void {
  userCache.clear()
  tenantIndex.clear()
}

export function getTenantContextCacheSize(): number {
  return userCache.size
}

async function broadcastRealtimeInvalidation(payload: {
  tenant_id?: string | null
  auth_user_id?: string | null
  table?: string
}): Promise<void> {
  if (!payload.tenant_id) return
  try {
    const admin = getSupabaseAdmin()
    const channel = admin.channel(`tenant-context:${payload.tenant_id}`)
    await channel.httpSend('tenant_context_changed', {
      tenantId: payload.tenant_id,
      table: payload.table ?? 'unknown',
      at: new Date().toISOString(),
    })
  } catch {
    // Non-fatal: cache eviction already happened locally
  }
}

export function handlePgTenantChangePayload(rawPayload: string): void {
  try {
    const parsed = JSON.parse(rawPayload) as {
      tenant_id?: string | null
      auth_user_id?: string | null
      table?: string
    }
    if (parsed.auth_user_id) {
      invalidateTenantContextByUser(parsed.auth_user_id)
    }
    if (parsed.tenant_id) {
      invalidateTenantContextByTenant(parsed.tenant_id)
      void broadcastRealtimeInvalidation(parsed)
    }
  } catch {
    // Ignore malformed payload
  }
}

/**
 * Starts a single dedicated PG LISTEN connection for instant cache eviction.
 * Skipped automatically in Vitest / test environments so open sockets never block test exit.
 */
export async function ensureTenantContextListenerStarted(): Promise<void> {
  if (
    process.env.VITEST ||
    process.env.NODE_ENV === 'test' ||
    listenClient ||
    listenerStarting
  ) {
    return
  }

  const connStr = process.env.DIRECT_URL || process.env.DATABASE_URL
  if (!connStr) return

  listenerStarting = true
  try {
    const client = new pg.Client({
      connectionString: connStr,
      ssl: resolvePgSslConfig(),
      connectionTimeoutMillis: resolvePgConnectionTimeoutMs(),
      keepAlive: true,
      keepAliveInitialDelayMillis: DEFAULT_PG_KEEPALIVE_INITIAL_DELAY_MS,
    })
    client.on('notification', (msg) => {
      if (msg.channel === 'tenant_context_changed' && msg.payload) {
        handlePgTenantChangePayload(msg.payload)
      }
    })
    client.on('error', (err) => {
      console.warn(
        '[tenant-context-cache] PG LISTEN client error:',
        formatPgErrorDiagnostics(err, { connectionString: connStr }),
      )
      void stopTenantContextListener()
      if (!reconnectTimer) {
        reconnectTimer = setTimeout(() => {
          reconnectTimer = null
          void ensureTenantContextListenerStarted()
        }, 5000)
        reconnectTimer.unref?.()
      }
    })
    await client.connect()
    await client.query('LISTEN tenant_context_changed')
    listenClient = client
  } catch (err) {
    // Non-fatal: short TTL cache still bounds staleness
    console.warn(
      '[tenant-context-cache] PG LISTEN startup skipped:',
      formatPgErrorDiagnostics(err, { connectionString: connStr }),
    )
  } finally {
    listenerStarting = false
  }
}

export async function stopTenantContextListener(): Promise<void> {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer)
    reconnectTimer = null
  }
  if (listenClient) {
    const client = listenClient
    listenClient = null
    await client.end().catch(() => {})
  }
}
