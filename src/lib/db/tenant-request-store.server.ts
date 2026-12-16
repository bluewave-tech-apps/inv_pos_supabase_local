/**
 * Request-Scoped AsyncLocalStorage Store & Strict Schema Validator
 * Zero dependency on prisma.ts so module loading stays acyclic.
 *
 * @module lib/db/tenant-request-store.server
 */

import { AsyncLocalStorage } from 'node:async_hooks'
import type { TenantContext } from '@/modules/tenant-context/types/tenant-context.types'

/**
 * Allowed PostgreSQL schema names for tenant data access:
 * - 'public' (shared_schema mode)
 * - 'tenant_<slug>' (dedicated_schema mode, max 63 bytes PostgreSQL identifier limit)
 */
export const VALID_TENANT_SCHEMA_REGEX = /^(public|tenant_[a-z0-9][a-z0-9_]{2,55})$/

export class TenantSchemaError extends Error {
  readonly code = 'INVALID_TENANT_SCHEMA' as const

  constructor(message: string) {
    super(message)
    this.name = 'TenantSchemaError'
  }
}

export function isValidTenantSchemaName(schemaName: string | null | undefined): schemaName is string {
  if (typeof schemaName !== 'string') return false
  const trimmed = schemaName.trim()
  if (trimmed.length === 0 || trimmed.length > 63) return false
  return VALID_TENANT_SCHEMA_REGEX.test(trimmed)
}

export function assertValidSchemaName(schemaName: string | null | undefined): string {
  if (!isValidTenantSchemaName(schemaName)) {
    throw new TenantSchemaError(
      'Invalid or untrusted tenant schema identifier rejected by strict validator.',
    )
  }
  return schemaName.trim()
}

export interface TenantRequestStore {
  tenantContext: TenantContext | null
  schemaName: string | null
  authUserId: string | null
  memoizedContexts: Map<string, TenantContext>
}

const tenantRequestStorage = new AsyncLocalStorage<TenantRequestStore>()

export function runWithTenantRequestScope<T>(fn: () => Promise<T>): Promise<T> {
  return tenantRequestStorage.run(
    {
      tenantContext: null,
      schemaName: null,
      authUserId: null,
      memoizedContexts: new Map<string, TenantContext>(),
    },
    fn,
  )
}

export function getActiveTenantRequestStore(): TenantRequestStore | undefined {
  return tenantRequestStorage.getStore()
}

export function bindTenantContextToCurrentRequest(ctx: TenantContext): void {
  const store = tenantRequestStorage.getStore()
  if (!store) return

  store.tenantContext = ctx
  store.authUserId = ctx.userId || null
  if (ctx.access.canAccessApplication && ctx.access.schemaValidated && ctx.schemaName) {
    store.schemaName = assertValidSchemaName(ctx.schemaName)
  } else {
    store.schemaName = null
  }
  if (
    ctx.userId &&
    ctx.access.authenticated &&
    ctx.access.decisionCode !== 'SYSTEM_ERROR'
  ) {
    store.memoizedContexts.set(ctx.userId, ctx)
  }
}

export function getRequestMemoizedTenantContext(authUserId: string): TenantContext | undefined {
  return tenantRequestStorage.getStore()?.memoizedContexts.get(authUserId)
}

export function setRequestMemoizedTenantContext(authUserId: string, ctx: TenantContext): void {
  if (!ctx.access.authenticated || ctx.access.decisionCode === 'SYSTEM_ERROR') {
    return
  }
  const store = tenantRequestStorage.getStore()
  if (!store) return
  store.memoizedContexts.set(authUserId, ctx)
}

export function clearRequestMemoizedTenantContext(): void {
  const store = tenantRequestStorage.getStore()
  if (!store) return
  store.memoizedContexts.clear()
  store.tenantContext = null
  store.schemaName = null
  store.authUserId = null
}
