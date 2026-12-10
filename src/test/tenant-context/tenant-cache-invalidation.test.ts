import { describe, it, expect, beforeEach } from 'vitest'
import {
  clearTenantContextCache,
  getCachedTenantContext,
  getTenantContextCacheSize,
  handlePgTenantChangePayload,
  invalidateTenantContextByTenant,
  invalidateTenantContextByUser,
  setCachedTenantContext,
} from '@/modules/tenant-context/services/tenant-context-cache.server'
import type { TenantContext } from '@/modules/tenant-context/types/tenant-context.types'

function makeContext(overrides: Partial<TenantContext> = {}): TenantContext {
  return {
    userId: 'user-1',
    userType: 'tenant_owner',
    tenantId: 'tenant-1',
    parentTenantId: 'tenant-1',
    tenantOwnerId: 'user-1',
    tenantCode: 'BW-T-1',
    tenantName: 'Tenant One',
    companyId: '336',
    schemaName: 'public',
    deploymentMode: 'shared_schema',
    accountStatus: 'active',
    accountStatusReason: null,
    provisioningStatus: 'active',
    provisioningError: null,
    notifyStaffOperationalAlerts: true,
    expiryWarningDays: [7, 3, 0],
    subscription: null,
    supportSession: null,
    platformRoles: [],
    platformPermissions: [],
    access: {
      authenticated: true,
      tenantValidated: true,
      schemaValidated: true,
      subscriptionValidated: true,
      canAccessApplication: true,
      decisionCode: 'ALLOWED',
      redirectPath: null,
      userMessage: 'Allowed',
    },
    resolvedAt: new Date().toISOString(),
    ...overrides,
  }
}

describe('Tenant Context Cache & Invalidation (Phase 10 & 11)', () => {
  beforeEach(() => {
    clearTenantContextCache()
  })

  it('stores and retrieves cached TenantContext within TTL and respects expiration', async () => {
    const ctx = makeContext()
    setCachedTenantContext('user-1', ctx, 500)
    expect(getCachedTenantContext('user-1')).toEqual(ctx)

    setCachedTenantContext('user-exp', makeContext({ userId: 'user-exp' }), 1)
    await new Promise((r) => setTimeout(r, 15))
    expect(getCachedTenantContext('user-exp')).toBeNull()
  })

  it('never caches unauthenticated or SYSTEM_ERROR contexts', () => {
    setCachedTenantContext(
      'err-user',
      makeContext({
        userId: 'err-user',
        access: {
          authenticated: true,
          tenantValidated: false,
          schemaValidated: false,
          subscriptionValidated: false,
          canAccessApplication: false,
          decisionCode: 'SYSTEM_ERROR',
          redirectPath: '/tenant/system-error',
          userMessage: 'Temporary error',
        },
      }),
    )
    expect(getTenantContextCacheSize()).toBe(0)
  })

  it('evicts all users of a tenant via invalidateTenantContextByTenant and PG notify payload', () => {
    setCachedTenantContext('user-a', makeContext({ userId: 'user-a', tenantId: 'tenant-alpha' }))
    setCachedTenantContext('user-b', makeContext({ userId: 'user-b', tenantId: 'tenant-alpha' }))
    setCachedTenantContext('user-c', makeContext({ userId: 'user-c', tenantId: 'tenant-beta' }))

    invalidateTenantContextByTenant('tenant-alpha')
    expect(getCachedTenantContext('user-a')).toBeNull()
    expect(getCachedTenantContext('user-b')).toBeNull()
    expect(getCachedTenantContext('user-c')).not.toBeNull()

    handlePgTenantChangePayload(
      JSON.stringify({ table: 'subscriptions', tenant_id: 'tenant-beta' }),
    )
    expect(getCachedTenantContext('user-c')).toBeNull()

    setCachedTenantContext('user-d', makeContext({ userId: 'user-d', tenantId: 'tenant-gamma' }))
    invalidateTenantContextByUser('user-d')
    expect(getCachedTenantContext('user-d')).toBeNull()
  })
})
