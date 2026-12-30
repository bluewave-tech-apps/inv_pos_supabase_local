/**
 * Analytics Dashboard API Tests (16 Endpoints - US9)
 * Feature: 021-company-dashboard-api (T139)
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest'
import { randomUUID } from 'node:crypto'
import { prisma } from '@/lib/db/prisma'
import {
  createPersonaEmployee,
  invokeDashboardRoute,
  setupDashboardTestUniverse,
  type DashboardTestUniverse,
  type PersonaAccount,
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
      return u ? ({ id: u.id, email: u.email } as any) : null
    }),
  }
})

import * as inventoryValuationRoute from '@/routes/api/dashboard/analytics/inventory-valuation'
import * as inventoryTurnoverRoute from '@/routes/api/dashboard/analytics/inventory-turnover'
import * as daysOfInventoryRoute from '@/routes/api/dashboard/analytics/days-of-inventory'
import * as deadStockRoute from '@/routes/api/dashboard/analytics/dead-stock'
import * as stockAccuracyRoute from '@/routes/api/dashboard/analytics/stock-accuracy'
import * as supplierReliabilityRoute from '@/routes/api/dashboard/analytics/supplier-reliability'
import * as receivingLeadTimeRoute from '@/routes/api/dashboard/analytics/receiving-lead-time'
import * as ppvRoute from '@/routes/api/dashboard/analytics/purchase-price-variance'
import * as salesByBranchRoute from '@/routes/api/dashboard/analytics/sales-by-branch'
import * as salesByTerminalRoute from '@/routes/api/dashboard/analytics/sales-by-terminal'
import * as salesByEmployeeRoute from '@/routes/api/dashboard/analytics/sales-by-employee'
import * as refundRateRoute from '@/routes/api/dashboard/analytics/refund-rate'
import * as paymentMixRoute from '@/routes/api/dashboard/analytics/payment-mix'
import * as cashVarianceTrendsRoute from '@/routes/api/dashboard/analytics/cash-variance-trends'
import * as stockCountTrendsRoute from '@/routes/api/dashboard/analytics/stock-count-trends'
import * as transferLeadTimeRoute from '@/routes/api/dashboard/analytics/transfer-lead-time'

describe('US9: Analytics Dashboard APIs (16 Endpoints)', () => {
  let u: DashboardTestUniverse | undefined
  let nonFinancialAnalyst: PersonaAccount | undefined
  let branchAnalyst: PersonaAccount | undefined
  let foreignCurrencyId = 1
  const createdInvoiceIds: bigint[] = []

  beforeAll(async () => {
    const uniq = randomUUID().slice(0, 8)
    u = await setupDashboardTestUniverse(`an-${uniq}`)
    for (const [k, v] of u.tokenToUser.entries()) tokenUserMap.set(k, v)

    nonFinancialAnalyst = await createPersonaEmployee({
      companyId: u.companyId,
      branchId: u.branchAId,
      email: `nofin-${uniq}@test.local`,
      employeeNumber: `EMP-NF-${uniq}`,
      firstName: 'NonFin',
      lastName: 'Analyst',
      scopeType: 'COMPANY',
    })
    tokenUserMap.set(nonFinancialAnalyst.token, {
      id: nonFinancialAnalyst.authUserId,
      email: nonFinancialAnalyst.email,
    })

    const perms = await prisma.permission.findMany({
      where: {
        key: {
          in: [
            'dashboard.view',
            'dashboard.analytics.view',
            'dashboard.analytics.inventory.view',
            'dashboard.analytics.stock_accuracy.view',
          ],
        },
      },
    })
    for (const p of perms) {
      await prisma.userPermissionOverride.create({
        data: {
          employeeId: nonFinancialAnalyst.employeeId,
          permissionId: p.id,
          effect: 'GRANT',
          scopeType: 'COMPANY',
          status: 'ACTIVE',
          reason: 'Analytics non-financial test persona',
          createdById: u.personas.companyAdmin.employeeId,
        },
      })
    }

    branchAnalyst = await createPersonaEmployee({
      companyId: u.companyId,
      branchId: u.branchAId,
      email: `brfin-${uniq}@test.local`,
      employeeNumber: `EMP-BRF-${uniq}`,
      firstName: 'Branch',
      lastName: 'Analyst',
      roleKey: 'branch_manager',
      scopeType: 'BRANCH',
      scopeBranchIds: [u.branchAId],
    })
    tokenUserMap.set(branchAnalyst.token, {
      id: branchAnalyst.authUserId,
      email: branchAnalyst.email,
    })
    const branchAnalystPerms = await prisma.permission.findMany({
      where: {
        key: {
          in: [
            'dashboard.view',
            'dashboard.filters.use',
            'dashboard.analytics.view',
            'dashboard.analytics.sales.view',
            'dashboard.analytics.financial.view',
          ],
        },
      },
    })
    for (const p of branchAnalystPerms) {
      await prisma.userPermissionOverride.create({
        data: {
          employeeId: branchAnalyst.employeeId,
          permissionId: p.id,
          effect: 'GRANT',
          scopeType: 'BRANCH',
          branchId: u.branchAId,
          status: 'ACTIVE',
          reason: 'Branch A analytics test persona',
          createdById: u.personas.companyAdmin.employeeId,
        },
      })
    }

    const otherCurrency = await prisma.currency.findFirst({
      where: { id: { not: u.currencyId } },
      select: { id: true },
    })
    foreignCurrencyId = otherCurrency?.id ?? u.currencyId

    const today = new Date()
    const invA = await prisma.salesInvoice.create({
      data: {
        companyId: u.companyId,
        branchId: u.branchAId,
        warehouseId: u.warehouseA1Id,
        invoiceNumber: `INV-A-${uniq}`,
        invoiceDate: today,
        status: 'POSTED',
        currencyId: u.currencyId,
        exchangeRate: 1,
        subtotal: 500,
        grandTotal: 500,
        paidAmount: 500,
        outstandingAmount: 0,
        cashierEmployeeId: u.personas.companyAdmin.employeeId,
      },
    })
    createdInvoiceIds.push(invA.id)

    if (foreignCurrencyId !== u.currencyId) {
      const invB = await prisma.salesInvoice.create({
        data: {
          companyId: u.companyId,
          branchId: u.branchBId,
          warehouseId: u.warehouseB1Id,
          invoiceNumber: `INV-B-${uniq}`,
          invoiceDate: today,
          status: 'POSTED',
          currencyId: foreignCurrencyId,
          exchangeRate: 0,
          subtotal: 200,
          grandTotal: 200,
          paidAmount: 200,
          outstandingAmount: 0,
          cashierEmployeeId: u.personas.companyAdmin.employeeId,
        },
      })
      createdInvoiceIds.push(invB.id)
    }
  })

  afterAll(async () => {
    await prisma.$transaction(async (tx) => {
      if (createdInvoiceIds.length > 0) {
        await tx.salesInvoice.updateMany({
          where: { id: { in: createdInvoiceIds } },
          data: { status: 'CANCELLED' },
        })
        await tx.salesInvoice.deleteMany({
          where: { id: { in: createdInvoiceIds } },
        })
      }
      for (const acc of [nonFinancialAnalyst, branchAnalyst]) {
        if (acc) {
          await tx.userPermissionOverride.deleteMany({
            where: { employeeId: acc.employeeId },
          })
          await tx.assignmentScope.deleteMany({
            where: { assignment: { employeeId: acc.employeeId } },
          })
          await tx.employeeRoleAssignment.deleteMany({
            where: { employeeId: acc.employeeId },
          })
          await tx.employee.deleteMany({
            where: { id: acc.employeeId },
          })
          await tx.$executeRawUnsafe(
            `DELETE FROM auth.users WHERE id = $1::uuid`,
            acc.authUserId,
          )
        }
      }
    })
    if (u) await u.cleanup()
  })

  it('all 16 analytics routes return 200 with isHistorical: true for companyAdmin and handle empty/zero-division safely', async () => {
    const routes = [
      { mod: inventoryValuationRoute, path: '/api/dashboard/analytics/inventory-valuation' },
      { mod: inventoryTurnoverRoute, path: '/api/dashboard/analytics/inventory-turnover' },
      { mod: daysOfInventoryRoute, path: '/api/dashboard/analytics/days-of-inventory' },
      { mod: deadStockRoute, path: '/api/dashboard/analytics/dead-stock' },
      { mod: stockAccuracyRoute, path: '/api/dashboard/analytics/stock-accuracy' },
      { mod: supplierReliabilityRoute, path: '/api/dashboard/analytics/supplier-reliability' },
      { mod: receivingLeadTimeRoute, path: '/api/dashboard/analytics/receiving-lead-time' },
      { mod: ppvRoute, path: '/api/dashboard/analytics/purchase-price-variance' },
      { mod: salesByBranchRoute, path: '/api/dashboard/analytics/sales-by-branch' },
      { mod: salesByTerminalRoute, path: '/api/dashboard/analytics/sales-by-terminal' },
      { mod: salesByEmployeeRoute, path: '/api/dashboard/analytics/sales-by-employee' },
      { mod: refundRateRoute, path: '/api/dashboard/analytics/refund-rate' },
      { mod: paymentMixRoute, path: '/api/dashboard/analytics/payment-mix' },
      { mod: cashVarianceTrendsRoute, path: '/api/dashboard/analytics/cash-variance-trends' },
      { mod: stockCountTrendsRoute, path: '/api/dashboard/analytics/stock-count-trends' },
      { mod: transferLeadTimeRoute, path: '/api/dashboard/analytics/transfer-lead-time' },
    ]

    for (const r of routes) {
      const res = await invokeDashboardRoute(r.mod, 'GET', r.path, {
        token: u!.personas.companyAdmin.token,
      })
      expect(res.status, `Route ${r.path}`).toBe(200)
      expect(res.json.data.isHistorical).toBe(true)
      expect(res.json.data.period).toBeDefined()
    }

    const doi = await invokeDashboardRoute(
      daysOfInventoryRoute,
      'GET',
      `/api/dashboard/analytics/days-of-inventory?warehouse_id=${u!.warehouseA1Id.toString()}`,
      { token: u!.personas.companyAdmin.token },
    )
    expect(doi.json.data.daysOfInventory).toBeNull()
    expect(doi.json.data.coverageStatus).toBe('NO_CONSUMPTION')

    const acc = await invokeDashboardRoute(
      stockAccuracyRoute,
      'GET',
      `/api/dashboard/analytics/stock-accuracy?warehouse_id=${u!.warehouseA1Id.toString()}`,
      { token: u!.personas.companyAdmin.token },
    )
    expect(acc.json.data.accuracyPercent).toBeNull()
    expect(acc.json.data.accuracyStatus).toBe('NO_DATA')
  })

  it('enforces financial analytics permission gating and redacts monetary values on mixed endpoints', async () => {
    const valDenied = await invokeDashboardRoute(
      inventoryValuationRoute,
      'GET',
      '/api/dashboard/analytics/inventory-valuation',
      { token: nonFinancialAnalyst!.token },
    )
    expect(valDenied.status).toBe(403)
    expect(valDenied.json.error.code).toBe('FORBIDDEN')

    const cashDenied = await invokeDashboardRoute(
      cashVarianceTrendsRoute,
      'GET',
      '/api/dashboard/analytics/cash-variance-trends',
      { token: nonFinancialAnalyst!.token },
    )
    expect(cashDenied.status).toBe(403)

    const accRedacted = await invokeDashboardRoute(
      stockAccuracyRoute,
      'GET',
      '/api/dashboard/analytics/stock-accuracy',
      { token: nonFinancialAnalyst!.token },
    )
    expect(accRedacted.status).toBe(200)
    expect(accRedacted.json.data.financialRedacted).toBe(true)
    expect(accRedacted.json.data.totalVarianceValue).toBeNull()
    expect(accRedacted.json.data.absVarianceValue).toBeNull()

    const deadRedacted = await invokeDashboardRoute(
      deadStockRoute,
      'GET',
      '/api/dashboard/analytics/dead-stock',
      { token: nonFinancialAnalyst!.token },
    )
    expect(deadRedacted.status).toBe(200)
    expect(deadRedacted.json.data.financialRedacted).toBe(true)
    expect(deadRedacted.json.data.summary.totalDeadStockValue).toBeNull()
  })

  it('flags unconverted foreign-currency sales as PARTIAL_UNCONVERTED with byCurrency breakdown and honors branch scope', async () => {
    const salesAdmin = await invokeDashboardRoute(
      salesByBranchRoute,
      'GET',
      '/api/dashboard/analytics/sales-by-branch',
      { token: u!.personas.companyAdmin.token },
    )
    expect(salesAdmin.status).toBe(200)
    if (foreignCurrencyId !== u!.currencyId) {
      expect(salesAdmin.json.data.currencyConversionStatus).toBe('PARTIAL_UNCONVERTED')
      expect(salesAdmin.json.data.totalNetSales).toBeNull()
      expect(salesAdmin.json.data.byCurrency.length).toBeGreaterThanOrEqual(2)
    }

    const salesBranchScoped = await invokeDashboardRoute(
      salesByBranchRoute,
      'GET',
      '/api/dashboard/analytics/sales-by-branch',
      { token: branchAnalyst!.token },
    )
    expect(salesBranchScoped.status).toBe(200)
    const branchIds = salesBranchScoped.json.data.branches.map((b: any) => b.branchId)
    expect(branchIds).toContain(u!.branchAId.toString())
    expect(branchIds).not.toContain(u!.branchBId.toString())

    const tamper = await invokeDashboardRoute(
      salesByBranchRoute,
      'GET',
      `/api/dashboard/analytics/sales-by-branch?branch_id=${u!.branchBId.toString()}`,
      { token: branchAnalyst!.token },
    )
    expect(tamper.status).toBe(403)
    expect(tamper.json.error.code).toBe('SCOPE_VIOLATION')
  })
})
