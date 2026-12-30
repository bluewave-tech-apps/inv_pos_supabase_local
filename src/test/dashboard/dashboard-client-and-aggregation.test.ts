/**
 * Client Hooks/Store & Backend Aggregation Regression Tests
 * Feature: 021-company-dashboard-api
 */

import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { extractDashboardRows } from '@/modules/dashboard/hooks/useDashboardApi'
import {
  parseDashboardTargetUrl,
  useDashboardFilterStore,
} from '@/modules/dashboard/stores/dashboard-filter.store'
import {
  type DashboardTestUniverse,
  invokeDashboardRoute,
  setupDashboardTestUniverse,
} from './helpers/dashboard-test-fixtures'

const { tokenUserMap } = vi.hoisted(() => ({
  tokenUserMap: new Map<string, { id: string; email: string }>(),
}))

vi.mock('@/modules/auth/services/auth-session.server', async () => {
  const actual = await vi.importActual<
    typeof import('@/modules/auth/services/auth-session.server')
  >('@/modules/auth/services/auth-session.server')
  return {
    ...actual,
    resolveAuthenticatedUser: vi.fn(async (explicitToken?: string) => {
      if (!explicitToken) return null
      const u = tokenUserMap.get(explicitToken)
      return u
        ? {
            id: u.id,
            email: u.email,
            app_metadata: {},
            user_metadata: {},
            aud: 'authenticated',
            created_at: '',
          }
        : null
    }),
  }
})

vi.mock('@/modules/tenant-context/services/tenant-context-resolver.server', async () => {
  const actual = await vi.importActual<
    typeof import('@/modules/tenant-context/services/tenant-context-resolver.server')
  >('@/modules/tenant-context/services/tenant-context-resolver.server')
  return {
    ...actual,
    resolveTenantContext: vi.fn(async (input: { authUserId?: string }) => ({
      userId: input.authUserId ?? 'test-user',
      userType: 'tenant_admin' as const,
      tenantId: 'test-tenant',
      parentTenantId: null,
      tenantOwnerId: null,
      tenantCode: 'TEST',
      tenantName: 'Test Tenant',
      companyId: null,
      schemaName: 'public',
      deploymentMode: 'shared_schema' as const,
      accountStatus: 'ACTIVE',
      accountStatusReason: null,
      provisioningStatus: 'READY',
      provisioningError: null,
      notifyStaffOperationalAlerts: false,
      expiryWarningDays: [],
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
        decisionCode: 'ALLOWED' as const,
        redirectPath: null,
        userMessage: '',
      },
      resolvedAt: new Date().toISOString(),
    })),
  }
})

import * as doiRoute from '@/routes/api/dashboard/analytics/days-of-inventory'
import * as overviewActivityRoute from '@/routes/api/dashboard/overview/activity'
import * as posSummaryRoute from '@/routes/api/dashboard/pos/summary'
import * as posTerminalsRoute from '@/routes/api/dashboard/pos/terminals'

describe('Dashboard Client Helpers & Filter Store', () => {
  beforeEach(() => {
    useDashboardFilterStore.setState({
      activeTab: 'overview',
      activeSubView: '',
      branchId: '',
      warehouseId: '',
      dateFrom: '',
      dateTo: '',
      search: '',
      status: '',
      page: 1,
      pageSize: 20,
      hiddenWidgets: {},
      exportDialogOpen: false,
    })
  })

  it('extractDashboardRows unwraps direct arrays, items, rows, issues, and nullish values', () => {
    expect(extractDashboardRows([{ id: 1 }])).toEqual([{ id: 1 }])
    expect(extractDashboardRows({ items: [{ id: 2 }] })).toEqual([{ id: 2 }])
    expect(extractDashboardRows({ rows: [{ id: 3 }] })).toEqual([{ id: 3 }])
    expect(extractDashboardRows({ issues: [{ id: 4 }] })).toEqual([{ id: 4 }])
    expect(extractDashboardRows(undefined)).toEqual([])
    expect(extractDashboardRows(null)).toEqual([])
  })

  it('parseDashboardTargetUrl extracts valid tab, view, branchId, and warehouseId', () => {
    const parsed = parseDashboardTargetUrl(
      '/?tab=inventory&view=out-of-stock&warehouse_id=42&branch_id=7',
    )
    expect(parsed).toEqual({
      tab: 'inventory',
      view: 'out-of-stock',
      branchId: '7',
      warehouseId: '42',
    })

    const bad = parseDashboardTargetUrl('/?tab=invalid&warehouse_id=abc')
    expect(bad).toEqual({
      tab: undefined,
      view: undefined,
      branchId: undefined,
      warehouseId: undefined,
    })
  })

  it('navigateToTarget respects user scope and resets page to 1', () => {
    const store = useDashboardFilterStore.getState()
    store.setPage(4)

    store.navigateToTarget('/?tab=inventory&view=low-stock&warehouse_id=10', {
      is_unrestricted: false,
      allowed_branch_ids: ['1'],
      allowed_warehouse_ids: ['10'],
    })

    let next = useDashboardFilterStore.getState()
    expect(next.activeTab).toBe('inventory')
    expect(next.activeSubView).toBe('low-stock')
    expect(next.warehouseId).toBe('10')
    expect(next.page).toBe(1)

    // Out-of-scope warehouse must NOT be applied
    store.navigateToTarget('/?tab=purchasing&view=overdue&warehouse_id=999', {
      is_unrestricted: false,
      allowed_branch_ids: ['1'],
      allowed_warehouse_ids: ['10'],
    })
    next = useDashboardFilterStore.getState()
    expect(next.activeTab).toBe('purchasing')
    expect(next.activeSubView).toBe('overdue')
    expect(next.warehouseId).toBe('10')
  })

  it('setActiveTab and setActiveSubView reset pagination to page 1', () => {
    const store = useDashboardFilterStore.getState()
    store.setPage(5)
    store.setActiveSubView('valuation')
    expect(useDashboardFilterStore.getState().page).toBe(1)
    expect(useDashboardFilterStore.getState().activeSubView).toBe('valuation')

    store.setPage(3)
    store.setActiveTab('transfers', 'exceptions')
    expect(useDashboardFilterStore.getState().activeTab).toBe('transfers')
    expect(useDashboardFilterStore.getState().activeSubView).toBe('exceptions')
    expect(useDashboardFilterStore.getState().page).toBe(1)
  })
})

describe('Backend Aggregation & Filter Regressions', () => {
  let u: DashboardTestUniverse
  let uniq: string
  let productId: bigint
  let variantId: bigint
  let inventoryItemId: bigint
  let storeId: string
  let terminalId: string
  let refundId: bigint

  beforeAll(async () => {
    uniq = randomUUID().slice(0, 8)
    u = await setupDashboardTestUniverse(`reg-${uniq}`)
    for (const [k, v] of u.tokenToUser.entries()) tokenUserMap.set(k, v)

    const uom = await prisma.unitOfMeasure.findFirstOrThrow({
      orderBy: { id: 'asc' },
    })
    const cat = await prisma.productCategory.findFirstOrThrow({
      where: { companyId: u.companyId },
      orderBy: { id: 'asc' },
    })

    const prod = await prisma.product.create({
      data: {
        companyId: u.companyId,
        productCode: `REG-PRD-${uniq}`,
        name: `Regression Product ${uniq}`,
        categoryId: cat.id,
        baseUomId: uom.id,
        primarySku: `REG-SKU-${uniq}`,
        status: 'ACTIVE',
      },
    })
    productId = prod.id

    const variant = await prisma.productVariant.create({
      data: {
        companyId: u.companyId,
        productId,
        variantCode: `REG-VC-${uniq}`,
        sku: `REG-VAR-${uniq}`,
        variantName: 'Default',
        isActive: true,
      },
    })
    variantId = variant.id

    const inv = await prisma.inventoryItem.create({
      data: {
        companyId: u.companyId,
        productVariantId: variantId,
        inventoryCode: `REG-INV-${uniq}`,
        stockUomId: uom.id,
        status: 'ACTIVE',
      },
    })
    inventoryItemId = inv.id

    // 50 on_hand, 20 reserved => available_stock MUST be 30 (not 50)
    await prisma.stockBalance.create({
      data: {
        companyId: u.companyId,
        inventoryItemId,
        warehouseId: u.warehouseA1Id,
        stockStatus: 'AVAILABLE',
        quantityOnHand: 50,
        quantityReserved: 20,
      },
    })

    const store = await prisma.store.create({
      data: {
        branchId: u.branchAId,
        storeCode: `STR-REG-${uniq}`,
        name: `Reg Store ${uniq}`,
        currencyId: u.currencyId,
      },
    })
    storeId = store.id

    const terminal = await prisma.posTerminal.create({
      data: {
        companyId: u.companyId,
        branchId: u.branchAId,
        storeId,
        assignedWarehouseId: u.warehouseA1Id,
        terminalCode: `TRM-REG-${uniq}`,
        name: `Reg Terminal ${uniq}`,
        status: 'ACTIVE',
        isActive: true,
      },
    })
    terminalId = terminal.id

    const rr = await prisma.refundRequest.create({
      data: {
        companyId: u.companyId,
        branchId: u.branchAId,
        posTerminalId: terminalId,
        refundNumber: `REF-REG-${uniq}`,
        refundType: 'FULL_REFUND',
        refundSource: 'POS',
        status: 'COMPLETED',
        paymentStatus: 'REFUNDED',
        currencyId: u.currencyId,
        exchangeRate: 1,
        totalAmount: 125,
        subtotal: 125,
        taxAmount: 0,
        createdBy: u.personas.companyAdmin.employeeId,
        createdAt: new Date('2026-11-15T10:00:00Z'),
      },
    })
    refundId = rr.id
  })

  afterAll(async () => {
    if (!u) return
    await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(`SET LOCAL session_replication_role = 'replica'`)
      await tx.refundRequest.deleteMany({ where: { id: refundId } })
      await tx.posTerminal.deleteMany({ where: { id: terminalId } })
      await tx.store.deleteMany({ where: { id: storeId } })
      await tx.stockBalance.deleteMany({ where: { inventoryItemId } })
      await tx.inventoryItem.deleteMany({ where: { id: inventoryItemId } })
      await tx.productVariant.deleteMany({ where: { id: variantId } })
      await tx.product.deleteMany({ where: { id: productId } })
    })
    await u.cleanup()
  })

  it('analytics/days-of-inventory excludes quantity_reserved from availableStock', async () => {
    const res = await invokeDashboardRoute(
      doiRoute,
      'GET',
      `/api/dashboard/analytics/days-of-inventory?warehouse_id=${u.warehouseA1Id.toString()}`,
      { token: u.personas.companyAdmin.token },
    )
    expect(res.status).toBe(200)
    expect(Number(res.json.data.availableStock)).toBe(30)
  })

  it('pos/summary scopes refunds by date_from/date_to and aggregates via currency service', async () => {
    const inRange = await invokeDashboardRoute(
      posSummaryRoute,
      'GET',
      `/api/dashboard/pos/summary?branch_id=${u.branchAId.toString()}&date_from=2026-11-01&date_to=2026-11-30`,
      { token: u.personas.companyAdmin.token },
    )
    expect(inRange.status).toBe(200)
    expect(inRange.json.data.refunds.refund_count).toBeGreaterThanOrEqual(1)
    expect(Number(inRange.json.data.refunds.total_refund_amount)).toBeGreaterThanOrEqual(125)

    const outOfRange = await invokeDashboardRoute(
      posSummaryRoute,
      'GET',
      `/api/dashboard/pos/summary?branch_id=${u.branchAId.toString()}&date_from=2025-01-01&date_to=2025-01-31`,
      { token: u.personas.companyAdmin.token },
    )
    expect(outOfRange.status).toBe(200)
    expect(outOfRange.json.data.refunds.refund_count).toBe(0)
    expect(outOfRange.json.data.refunds.total_refund_amount).toBe('0')
  })

  it('overview/activity and pos/terminals honor search and date filters', async () => {
    const emptyAct = await invokeDashboardRoute(
      overviewActivityRoute,
      'GET',
      '/api/dashboard/overview/activity?search=NONEXISTENT_TOKEN_XYZ&date_from=2026-11-01&date_to=2026-11-30',
      { token: u.personas.companyAdmin.token },
    )
    expect(emptyAct.status).toBe(200)
    expect(Array.isArray(emptyAct.json.data)).toBe(true)
    expect(emptyAct.json.data.length).toBe(0)

    const matchedTerminal = await invokeDashboardRoute(
      posTerminalsRoute,
      'GET',
      `/api/dashboard/pos/terminals?search=TRM-REG-${uniq}`,
      { token: u.personas.companyAdmin.token },
    )
    expect(matchedTerminal.status).toBe(200)
    expect(Array.isArray(matchedTerminal.json.data)).toBe(true)
    expect(matchedTerminal.json.data.length).toBe(1)
    expect(matchedTerminal.json.data[0].terminal_code).toBe(`TRM-REG-${uniq}`)
  })
})
