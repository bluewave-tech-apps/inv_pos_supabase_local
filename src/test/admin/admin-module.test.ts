import { beforeEach, describe, expect, it, vi } from 'vitest'

const {
  mockRequireAuthenticatedContext,
  mockProductCount,
  mockSalesInvoiceAggregate,
  mockEventOutboxCount,
  mockQueryRaw,
  mockSecurityAuditFindMany,
  mockOrgListBranches,
  mockOrgListCompanies,
  mockOrgGetRelatedUsers,
} = vi.hoisted(() => ({
  mockRequireAuthenticatedContext: vi.fn(),
  mockProductCount: vi.fn(),
  mockSalesInvoiceAggregate: vi.fn(),
  mockEventOutboxCount: vi.fn(),
  mockQueryRaw: vi.fn(),
  mockSecurityAuditFindMany: vi.fn(),
  mockOrgListBranches: vi.fn(),
  mockOrgListCompanies: vi.fn(),
  mockOrgGetRelatedUsers: vi.fn(),
}))

vi.mock('@tanstack/react-start', () => ({
  createServerFn: () => {
    let validatorFn: ((input: unknown) => unknown) | undefined
    const builder = {
      validator(fn: (input: unknown) => unknown) {
        validatorFn = fn
        return builder
      },
      handler(fn: (ctx: { data: any }) => Promise<unknown>) {
        return async (opts?: { data?: unknown }) => {
          const data = validatorFn ? validatorFn(opts?.data) : opts?.data
          return fn({ data })
        }
      },
    }
    return builder
  },
}))

vi.mock('@/modules/auth/services/request-guard.server', () => {
  class AuthGuardError extends Error {
    status: number
    code: string
    constructor(message: string, status = 403, code = 'FORBIDDEN') {
      super(message)
      this.name = 'AuthGuardError'
      this.status = status
      this.code = code
    }
  }
  return {
    AuthGuardError,
    requireAuthenticatedContext: mockRequireAuthenticatedContext,
  }
})

vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    product: { count: mockProductCount },
    salesInvoice: { aggregate: mockSalesInvoiceAggregate },
    eventOutbox: { count: mockEventOutboxCount },
    $queryRaw: mockQueryRaw,
    securityAuditLog: { findMany: mockSecurityAuditFindMany },
  },
}))

vi.mock('@/modules/organization/services/organization.service', () => ({
  OrganizationService: {
    listBranches: mockOrgListBranches,
    listCompanies: mockOrgListCompanies,
    getCompanyRelatedUsers: mockOrgGetRelatedUsers,
  },
}))

vi.mock('@/modules/rbac/services/operation-authorizer.server', () => ({
  authorizeOperation: vi.fn(),
}))

import {
  getAdminMetricsServerFn,
  getSystemAuditServerFn,
} from '@/modules/admin/api/admin.server'
import {
  getCompanyRelatedUsersServerFn,
  listBranchesServerFn,
  listCompaniesServerFn,
} from '@/modules/organization/api/organization.server'

describe('Admin & Organization Server Guards', () => {
  const tenantCtx = {
    companyId: 7n,
    employeeId: 99n,
    authUserId: 'user-1',
    tenantContext: { userType: 'employee' },
  }

  const sysAdminCtx = {
    companyId: 7n,
    employeeId: 1n,
    authUserId: 'sys-1',
    tenantContext: { userType: 'system_admin' },
  }

  beforeEach(() => {
    vi.clearAllMocks()
    mockRequireAuthenticatedContext.mockResolvedValue(tenantCtx)
    mockProductCount.mockResolvedValue(42)
    mockSalesInvoiceAggregate.mockResolvedValue({
      _count: { _all: 15 },
      _sum: { grandTotal: 12500.5 },
    })
    mockEventOutboxCount.mockResolvedValue(3)
    mockQueryRaw.mockResolvedValue([{ '?column?': 1 }])
  })

  it('getAdminMetricsServerFn enforces RBAC permissions and aggregates real Prisma metrics', async () => {
    const metrics = await getAdminMetricsServerFn()

    expect(mockRequireAuthenticatedContext).toHaveBeenCalledWith({
      requiredPermission: ['system.settings.view', 'security.overview.view'],
    })
    expect(mockProductCount).toHaveBeenCalledWith({
      where: { companyId: 7n, status: 'ACTIVE', deletedAt: null },
    })
    expect(mockSalesInvoiceAggregate).toHaveBeenCalledWith({
      where: { companyId: 7n, status: 'POSTED' },
      _count: { _all: true },
      _sum: { grandTotal: true },
    })
    expect(mockEventOutboxCount).toHaveBeenCalledWith({ where: { status: 'PENDING' } })
    expect(metrics).toEqual({
      totalRevenue: 12500.5,
      totalOrders: 15,
      activeStockSKUs: 42,
      pendingOutboxEvents: 3,
      systemHealth: 'HEALTHY',
      postgresPoolConnections: 1,
    })
  })

  it('getAdminMetricsServerFn reports DEGRADED when pending outbox events exceed 100 and CRITICAL on DB failure', async () => {
    mockEventOutboxCount.mockResolvedValueOnce(150)
    const degraded = await getAdminMetricsServerFn()
    expect(degraded.systemHealth).toBe('DEGRADED')

    mockQueryRaw.mockRejectedValueOnce(new Error('DB connection dropped'))
    const critical = await getAdminMetricsServerFn()
    expect(critical.systemHealth).toBe('CRITICAL')
    expect(critical.postgresPoolConnections).toBe(0)
  })

  it('getSystemAuditServerFn enforces RBAC permissions, scopes by companyId, and maps DTOs', async () => {
    const createdAt = new Date('2026-01-15T10:30:00.000Z')
    mockSecurityAuditFindMany.mockResolvedValueOnce([
      {
        id: 101n,
        eventType: 'LOGIN_SUCCESS',
        actorAuthId: 'user-1',
        actorEmployeeId: 99n,
        targetEntityType: 'EMPLOYEE',
        targetEntityId: '99',
        reason: null,
        createdAt,
      },
    ])

    const logs = await getSystemAuditServerFn()

    expect(mockRequireAuthenticatedContext).toHaveBeenCalledWith({
      requiredPermission: [
        'security.audit_logs.view',
        'system.settings.view',
        'security.overview.view',
      ],
    })
    expect(mockSecurityAuditFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          OR: [
            { actorEmployee: { primaryBranch: { companyId: 7n } } },
            { targetEmployee: { primaryBranch: { companyId: 7n } } },
          ],
        },
        take: 50,
      })
    )
    expect(logs).toEqual([
      {
        id: '101',
        action: 'LOGIN_SUCCESS',
        userId: '99',
        details: 'EMPLOYEE #99',
        createdAt: createdAt.toISOString(),
      },
    ])
  })

  it('organization.server.ts enforces tenant isolation for listBranches, listCompanies, and getCompanyRelatedUsers', async () => {
    mockOrgListBranches.mockResolvedValue([])
    mockOrgListCompanies.mockResolvedValue([])
    mockOrgGetRelatedUsers.mockResolvedValue({ users: [], total: 0 })

    // Cross-tenant branch listing blocked for non-system_admin
    await expect(listBranchesServerFn({ data: '88' })).rejects.toMatchObject({
      code: 'FORBIDDEN',
      status: 403,
    })

    // Same-tenant branch listing succeeds
    await listBranchesServerFn({ data: '7' })
    expect(mockOrgListBranches).toHaveBeenCalledWith('7')

    // listCompanies scopes non-system_admin to ctx.companyId
    await listCompaniesServerFn()
    expect(mockOrgListCompanies).toHaveBeenCalledWith(7n)

    // Cross-tenant directory lookup blocked for non-system_admin
    await expect(
      getCompanyRelatedUsersServerFn({ data: { companyId: '88' } })
    ).rejects.toMatchObject({
      code: 'FORBIDDEN',
      status: 403,
    })

    // system_admin can query across tenants
    mockRequireAuthenticatedContext.mockResolvedValue(sysAdminCtx)
    await listBranchesServerFn({ data: '88' })
    expect(mockOrgListBranches).toHaveBeenCalledWith('88')

    await listCompaniesServerFn()
    expect(mockOrgListCompanies).toHaveBeenCalledWith(undefined)

    await getCompanyRelatedUsersServerFn({ data: { companyId: '88' } })
    expect(mockOrgGetRelatedUsers).toHaveBeenCalledWith(
      expect.objectContaining({ companyId: '88' })
    )
  })
})
