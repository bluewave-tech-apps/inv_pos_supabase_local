import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const {
  queryBluewaveCoreMock,
  validateTenantSchemaMock,
  ensureListenerMock,
} = vi.hoisted(() => ({
  queryBluewaveCoreMock: vi.fn(),
  validateTenantSchemaMock: vi.fn(),
  ensureListenerMock: vi.fn(),
}))

vi.mock('@/lib/db/tenant-db.server', () => ({
  queryBluewaveCore: queryBluewaveCoreMock,
}))

vi.mock('@/modules/tenant-context/services/schema-validator.server', () => ({
  resolveAuthoritativeSchemaName: (params: {
    tenantSchemaName?: string | null
    deploymentSchemaName?: string | null
    databaseRef?: string | null
    deploymentMode?: string | null
  }) =>
    params.tenantSchemaName ??
    params.deploymentSchemaName ??
    params.databaseRef ??
    (params.deploymentMode === 'shared_schema' ? 'public' : null),
  validateTenantSchema: validateTenantSchemaMock,
}))

vi.mock('@/modules/tenant-context/services/tenant-context-cache.server', () => ({
  ensureTenantContextListenerStarted: ensureListenerMock,
  getCachedTenantContext: () => null,
  setCachedTenantContext: vi.fn(),
}))

vi.mock('@/modules/tenant-context/services/tenant-notification.server', () => ({
  evaluateAndDispatchContextNotifications: vi.fn().mockResolvedValue(undefined),
}))

import {
  describePgTarget,
  formatPgErrorDiagnostics,
  isTransientPgConnectionError,
  resolvePgSslConfig,
} from '@/lib/db/pg-config.server'
import {
  bindTenantContextToCurrentRequest,
  getRequestMemoizedTenantContext,
  runWithTenantRequestScope,
  setRequestMemoizedTenantContext,
} from '@/lib/db/tenant-request-store.server'
import { resolveTenantContext } from '@/modules/tenant-context/services/tenant-context-resolver.server'
import type { TenantContext } from '@/modules/tenant-context/types/tenant-context.types'

function makeConnectionTimeoutError(): Error {
  const cause = new Error('Connection terminated unexpectedly')
  return new Error('Connection terminated due to connection timeout', { cause })
}

function makeAllowedPayload(authUserId: string) {
  return {
    rows: [
      {
        ctx: {
          authenticated: true,
          platform_user: null,
          tenant_user: {
            id: 'tu-1',
            auth_user_id: authUserId,
            parent_tenant_id: 'tenant-1',
            user_type: 'tenant_owner' as const,
            external_employee_id: 1,
            email: 'owner@example.test',
            status: 'active',
          },
          tenant: {
            id: 'tenant-1',
            tenant_code: 'BW-T-1',
            slug: 'tenant-1',
            company_name: 'Moda Istanbul',
            owner_auth_user_id: authUserId,
            tenant_schema_name: 'tenant_moda_istanbul_1',
            status: 'active',
            deleted_at: null,
          },
          deployment: {
            deployment_mode: 'dedicated_schema',
            schema_name: 'tenant_moda_istanbul_1',
            database_ref: 'tenant_moda_istanbul_1',
            external_company_id: 1,
            provision_status: 'active',
            last_error: null,
          },
          settings: {
            notify_staff_operational_alerts: true,
            expiry_warning_days: [7, 3, 0],
          },
          latest_status_history: null,
          subscription: {
            id: 'sub-1',
            tenant_id: 'tenant-1',
            plan_id: 'plan-1',
            plan_code: 'PRO',
            plan_name: 'Pro',
            billing_interval_code: 'annual',
            status: 'active',
            current_period_start: new Date(Date.now() - 86_400_000).toISOString(),
            current_period_end: new Date(Date.now() + 86_400_000 * 30).toISOString(),
            created_at: new Date(Date.now() - 86_400_000).toISOString(),
          },
          latest_payment: null,
          latest_open_invoice: null,
          registration_request: null,
        },
      },
    ],
  }
}

function makeTenantContext(
  decisionCode: TenantContext['access']['decisionCode'],
  userId = 'user-1',
): TenantContext {
  return {
    userId,
    userType: 'tenant_owner',
    tenantId: decisionCode === 'ALLOWED' ? 'tenant-1' : null,
    parentTenantId: decisionCode === 'ALLOWED' ? 'tenant-1' : null,
    tenantOwnerId: decisionCode === 'ALLOWED' ? userId : null,
    tenantCode: decisionCode === 'ALLOWED' ? 'BW-T-1' : null,
    tenantName: decisionCode === 'ALLOWED' ? 'Moda Istanbul' : null,
    companyId: decisionCode === 'ALLOWED' ? '1' : null,
    schemaName: decisionCode === 'ALLOWED' ? 'tenant_moda_istanbul_1' : null,
    deploymentMode: decisionCode === 'ALLOWED' ? 'dedicated_schema' : 'unknown',
    accountStatus: decisionCode === 'ALLOWED' ? 'active' : 'error',
    accountStatusReason: null,
    provisioningStatus: decisionCode === 'ALLOWED' ? 'active' : 'unknown',
    provisioningError: null,
    notifyStaffOperationalAlerts: true,
    expiryWarningDays: [7, 3, 0],
    subscription: null,
    supportSession: null,
    platformRoles: [],
    platformPermissions: [],
    access: {
      authenticated: true,
      tenantValidated: decisionCode === 'ALLOWED',
      schemaValidated: decisionCode === 'ALLOWED',
      subscriptionValidated: decisionCode === 'ALLOWED',
      canAccessApplication: decisionCode === 'ALLOWED',
      decisionCode,
      redirectPath: decisionCode === 'ALLOWED' ? null : '/tenant/system-error',
      userMessage: decisionCode,
    },
    resolvedAt: new Date().toISOString(),
  }
}

describe('PostgreSQL Config & Diagnostics Helper', () => {
  it('describes PG target safely without leaking credentials or query secrets', () => {
    const target = describePgTarget(
      'postgresql://postgres:super-secret-pass@supabase-db-abc:5432/postgres?pgbouncer=true&token=xyz',
      {
        PG_SSL: 'false',
        PG_CONNECTION_TIMEOUT_MS: '12000',
      } as unknown as NodeJS.ProcessEnv,
    )

    expect(target).toEqual({
      host: 'supabase-db-abc',
      port: '5432',
      database: 'postgres',
      sslMode: 'false',
      connectionTimeoutMs: 12000,
      hasPgBouncerParam: true,
    })
    expect(JSON.stringify(target)).not.toContain('super-secret-pass')
    expect(JSON.stringify(target)).not.toContain('xyz')

    const invalid = describePgTarget('not-a-url', {} as NodeJS.ProcessEnv)
    expect(invalid.host).toBe('unknown')
    expect(invalid.connectionTimeoutMs).toBe(10_000)
  })

  it('resolves PG_SSL modes accurately', () => {
    expect(resolvePgSslConfig({ PG_SSL: 'false' } as unknown as NodeJS.ProcessEnv)).toBeUndefined()
    expect(resolvePgSslConfig({ PG_SSL: 'disable' } as unknown as NodeJS.ProcessEnv)).toBeUndefined()
    expect(resolvePgSslConfig({ PG_SSL: 'off' } as unknown as NodeJS.ProcessEnv)).toBeUndefined()
    expect(resolvePgSslConfig({ PG_SSL: 'no-verify' } as unknown as NodeJS.ProcessEnv)).toEqual({
      rejectUnauthorized: false,
    })
    expect(resolvePgSslConfig({ PG_SSL: 'require' } as unknown as NodeJS.ProcessEnv)).toEqual({
      rejectUnauthorized: true,
    })
    expect(
      resolvePgSslConfig({
        PG_SSL: 'require',
        PG_SSL_REJECT_UNAUTHORIZED: 'false',
      } as unknown as NodeJS.ProcessEnv),
    ).toEqual({
      rejectUnauthorized: false,
    })
  })

  it('classifies transient connection errors vs non-transient SQL errors', () => {
    expect(isTransientPgConnectionError(makeConnectionTimeoutError())).toBe(true)
    expect(isTransientPgConnectionError({ code: 'ECONNRESET', message: 'reset' })).toBe(true)
    expect(isTransientPgConnectionError({ code: '57P01', message: 'admin shutdown' })).toBe(true)
    expect(isTransientPgConnectionError({ code: '08006', message: 'connection failure' })).toBe(true)

    expect(
      isTransientPgConnectionError({
        code: '42883',
        message: 'function bluewave_core.resolve_user_tenant_context_raw(uuid, text) does not exist',
      }),
    ).toBe(false)
    expect(
      isTransientPgConnectionError({
        code: '42501',
        message: 'permission denied for schema bluewave_core',
      }),
    ).toBe(false)
    expect(isTransientPgConnectionError(new Error('invalid input syntax for type uuid'))).toBe(false)
  })

  it('redacts embedded connection credentials in formatted diagnostics', () => {
    const diag = formatPgErrorDiagnostics(
      new Error('connect failed for postgresql://postgres:secret123@db.internal:5432/postgres'),
      {
        connectionString: 'postgresql://postgres:secret123@db.internal:5432/postgres',
        elapsedMs: 5002,
        attempt: 2,
      },
    )

    const serialized = JSON.stringify(diag)
    expect(serialized).not.toContain('secret123')
    expect(diag.elapsedMs).toBe(5002)
    expect(diag.attempt).toBe(2)
  })
})

describe('Request-Scoped Memoization Guard', () => {
  it('never memoizes SYSTEM_ERROR contexts while memoizing ALLOWED contexts', async () => {
    await runWithTenantRequestScope(async () => {
      const errorCtx = makeTenantContext('SYSTEM_ERROR', 'user-err')
      bindTenantContextToCurrentRequest(errorCtx)
      setRequestMemoizedTenantContext('user-err', errorCtx)
      expect(getRequestMemoizedTenantContext('user-err')).toBeUndefined()

      const allowedCtx = makeTenantContext('ALLOWED', 'user-ok')
      bindTenantContextToCurrentRequest(allowedCtx)
      expect(getRequestMemoizedTenantContext('user-ok')).toEqual(allowedCtx)
    })
  })
})

describe('Tenant Context Resolver Resilience', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    validateTenantSchemaMock.mockResolvedValue({
      schemaValidated: true,
      schemaName: 'tenant_moda_istanbul_1',
      decisionCode: 'ALLOWED',
      redirectPath: null,
      userMessage: 'Workspace schema validated.',
      missingTables: [],
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('recovers when a transient connection timeout succeeds on retry', async () => {
    queryBluewaveCoreMock
      .mockRejectedValueOnce(makeConnectionTimeoutError())
      .mockResolvedValueOnce(makeAllowedPayload('user-retry-ok'))

    const ctx = await resolveTenantContext({
      authUserId: 'user-retry-ok',
      email: 'owner@example.test',
      bypassCache: true,
      skipNotifications: true,
    })

    expect(queryBluewaveCoreMock).toHaveBeenCalledTimes(2)
    expect(ctx.access.canAccessApplication).toBe(true)
    expect(ctx.access.decisionCode).toBe('ALLOWED')
    expect(ctx.schemaName).toBe('tenant_moda_istanbul_1')
  })

  it('returns SYSTEM_ERROR and logs sanitized diagnostics on persistent connection timeout', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    queryBluewaveCoreMock.mockRejectedValue(makeConnectionTimeoutError())

    const ctx = await resolveTenantContext({
      authUserId: 'user-timeout',
      email: 'owner@example.test',
      bypassCache: true,
      skipNotifications: true,
    })

    expect(queryBluewaveCoreMock).toHaveBeenCalledTimes(2)
    expect(ctx.access.canAccessApplication).toBe(false)
    expect(ctx.access.decisionCode).toBe('SYSTEM_ERROR')
    expect(ctx.access.redirectPath).toBe('/tenant/system-error')
    expect(errorSpy).toHaveBeenCalledWith(
      '[tenant-context-resolver] Control-plane resolution failed:',
      expect.objectContaining({
        transient: true,
        attempt: 2,
        target: expect.objectContaining({
          host: expect.any(String),
          port: expect.any(String),
        }),
      }),
    )
  })

  it('fails fast without retrying on non-transient SQL errors (e.g. 42883)', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    queryBluewaveCoreMock.mockRejectedValue(
      Object.assign(
        new Error('function bluewave_core.resolve_user_tenant_context_raw(uuid, text) does not exist'),
        { code: '42883' },
      ),
    )

    const ctx = await resolveTenantContext({
      authUserId: 'user-missing-fn',
      email: 'owner@example.test',
      bypassCache: true,
      skipNotifications: true,
    })

    expect(queryBluewaveCoreMock).toHaveBeenCalledTimes(1)
    expect(ctx.access.decisionCode).toBe('SYSTEM_ERROR')
    expect(ctx.access.redirectPath).toBe('/tenant/system-error')
    expect(errorSpy).toHaveBeenCalledWith(
      '[tenant-context-resolver] Control-plane resolution failed:',
      expect.objectContaining({
        code: '42883',
        transient: false,
        attempt: 1,
      }),
    )
  })

  it('catches database errors thrown inside validateTenantSchema and returns SYSTEM_ERROR', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    queryBluewaveCoreMock.mockResolvedValueOnce(makeAllowedPayload('user-schema-err'))
    validateTenantSchemaMock.mockRejectedValue(makeConnectionTimeoutError())

    const ctx = await resolveTenantContext({
      authUserId: 'user-schema-err',
      email: 'owner@example.test',
      bypassCache: true,
      skipNotifications: true,
    })

    expect(validateTenantSchemaMock).toHaveBeenCalledTimes(2)
    expect(ctx.access.canAccessApplication).toBe(false)
    expect(ctx.access.decisionCode).toBe('SYSTEM_ERROR')
    expect(ctx.access.redirectPath).toBe('/tenant/system-error')
    expect(errorSpy).toHaveBeenCalledWith(
      '[tenant-context-resolver] Schema readiness validation failed:',
      expect.objectContaining({
        transient: true,
        attempt: 2,
      }),
    )
  })
})
