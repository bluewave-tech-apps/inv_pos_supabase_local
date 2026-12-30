/**
 * Overview API & KPI Accuracy Tests (US1 - T017)
 * Feature: 021-company-dashboard-api
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest'
import { randomUUID } from 'node:crypto'
import { prisma } from '@/lib/db/prisma'
import {
  invokeDashboardRoute,
  setupDashboardTestUniverse,
  type DashboardTestUniverse,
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

import * as summaryRoute from '@/routes/api/dashboard/overview/summary'
import * as kpisRoute from '@/routes/api/dashboard/overview/kpis'
import * as attentionRoute from '@/routes/api/dashboard/overview/attention'
import * as activityRoute from '@/routes/api/dashboard/overview/activity'
import * as trendsRoute from '@/routes/api/dashboard/overview/trends'

describe('US1: Dashboard Overview APIs (/api/dashboard/overview/*)', () => {
  let u: DashboardTestUniverse
  let testUomId: bigint
  let testCategoryId: bigint
  let productId: bigint
  let variantId: bigint
  let inventoryItemId: bigint
  let supplierId: bigint
  let poId: bigint

  beforeAll(async () => {
    u = await setupDashboardTestUniverse('ovw')
    for (const [k, v] of u.tokenToUser.entries()) tokenUserMap.set(k, v)

    const uom = await prisma.unitOfMeasure.findFirstOrThrow({ orderBy: { id: 'asc' } })
    testUomId = uom.id
    const cat = await prisma.productCategory.findFirstOrThrow({
      where: { companyId: u.companyId },
      orderBy: { id: 'asc' },
    })
    testCategoryId = cat.id

    const prod = await prisma.product.create({
      data: {
        companyId: u.companyId,
        productCode: `OVW-PRD-${u.suffix}`,
        name: `Overview Product ${u.suffix}`,
        categoryId: testCategoryId,
        baseUomId: testUomId,
        primarySku: `OVW-SKU-${u.suffix}`,
        status: 'ACTIVE',
      },
    })
    productId = prod.id

    const variant = await prisma.productVariant.create({
      data: {
        companyId: u.companyId,
        productId,
        variantCode: `OVW-VC-${u.suffix}`,
        sku: `OVW-VAR-${u.suffix}`,
        variantName: 'Default',
        isActive: true,
      },
    })
    variantId = variant.id

    const invItem = await prisma.inventoryItem.create({
      data: {
        companyId: u.companyId,
        productVariantId: variantId,
        inventoryCode: `OVW-INV-${u.suffix}`,
        stockUomId: testUomId,
        status: 'ACTIVE',
      },
    })
    inventoryItemId = invItem.id

    // Add 40 AVAILABLE in WH-A1 (10 reserved) + 5 DAMAGED in WH-A1
    await prisma.stockBalance.createMany({
      data: [
        {
          companyId: u.companyId,
          inventoryItemId,
          warehouseId: u.warehouseA1Id,
          stockStatus: 'AVAILABLE',
          quantityOnHand: 40,
          quantityReserved: 10,
        },
        {
          companyId: u.companyId,
          inventoryItemId,
          warehouseId: u.warehouseA1Id,
          stockStatus: 'DAMAGED',
          quantityOnHand: 5,
          quantityReserved: 0,
        },
      ],
    })

    // Add reorder threshold = 35 so WH-A1 available (30 <= 35) triggers low stock
    await prisma.inventoryReorderPolicy.create({
      data: {
        companyId: u.companyId,
        inventoryItemId,
        warehouseId: u.warehouseA1Id,
        reorderPoint: 35,
        minStock: 10,
        maxStock: 100,
        reorderQuantity: 25,
        isActive: true,
      },
    })

    // Add an overdue PO in Branch B
    const sup = await prisma.supplier.create({
      data: {
        companyId: u.companyId,
        code: `SUP-OVW-${u.suffix}`,
        name: `Overview Supplier ${u.suffix}`,
        currencyId: u.currencyId,
        isActive: true,
      },
    })
    supplierId = sup.id

    const po = await prisma.purchaseOrder.create({
      data: {
        companyId: u.companyId,
        branchId: u.branchBId,
        warehouseId: u.warehouseB1Id,
        supplierId,
        poNumber: `PO-OVW-${u.suffix}`,
        status: 'APPROVED',
        orderDate: new Date(Date.now() - 10 * 86_400_000),
        expectedDeliveryDate: new Date(Date.now() - 2 * 86_400_000),
        currencyId: u.currencyId,
        grandTotal: 1500,
      },
    })
    poId = po.id

    await prisma.purchaseOrderLine.create({
      data: {
        purchaseOrderId: poId,
        lineNumber: 1,
        productId,
        variantId,
        inventoryItemId,
        purchaseUomId: testUomId,
        orderedQuantity: 20,
        orderedBaseQuantity: 20,
        receivedBaseQuantity: 0,
        remainingBaseQuantity: 20,
        unitPrice: 75,
        lineTotal: 1500,
      },
    })
  })

  afterAll(async () => {
    if (!u) return
    await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(`SET LOCAL session_replication_role = 'replica'`)
      await tx.purchaseOrderLine.deleteMany({ where: { purchaseOrderId: poId } })
      await tx.purchaseOrder.deleteMany({ where: { id: poId } })
      await tx.supplier.deleteMany({ where: { id: supplierId } })
      await tx.inventoryReorderPolicy.deleteMany({ where: { inventoryItemId } })
      await tx.stockBalance.deleteMany({ where: { inventoryItemId } })
      await tx.inventoryItem.deleteMany({ where: { id: inventoryItemId } })
      await tx.productVariant.deleteMany({ where: { id: variantId } })
      await tx.product.deleteMany({ where: { id: productId } })
    })
    await u.cleanup()
  })

  it('returns unified summary and KPIs for companyAdmin scoped to warehouse A1', async () => {
    const res = await invokeDashboardRoute(
      summaryRoute,
      'GET',
      `/api/dashboard/overview/summary?warehouse_id=${u.warehouseA1Id.toString()}`,
      { token: u.personas.companyAdmin.token },
    )

    expect(res.status).toBe(200)
    expect(res.json.success).toBe(true)
    expect(res.json.data.products.total).toBeGreaterThanOrEqual(1)
    expect(Number(res.json.data.inventory.total_on_hand)).toBe(45)
    expect(Number(res.json.data.inventory.available_quantity)).toBe(30)
    expect(Number(res.json.data.inventory.reserved_quantity)).toBe(10)
    expect(res.json.data.inventory.low_stock_count).toBe(1)
    expect(res.json.data.inventory.stock_valuation).not.toBeNull()
    expect(res.json.meta.generated_at).toBeTruthy()
  })

  it('returns /kpis and redacts valuation & cash discrepancy for overviewOnly persona', async () => {
    const res = await invokeDashboardRoute(
      kpisRoute,
      'GET',
      '/api/dashboard/overview/kpis',
      { token: u.personas.overviewOnly.token },
    )

    expect(res.status).toBe(200)
    expect(res.json.success).toBe(true)
    expect(res.json.data.inventory.stock_valuation).toBeNull()
    expect(res.json.data.pos.cash_reconciliation_discrepancies).toBeNull()
  })

  it('filters attention alerts by branch scope and required_permission', async () => {
    const adminAttention = await invokeDashboardRoute(
      attentionRoute,
      'GET',
      `/api/dashboard/overview/attention?branch_id=${u.branchBId.toString()}&page_size=100`,
      { token: u.personas.companyAdmin.token },
    )
    expect(adminAttention.status).toBe(200)
    const poAlert = adminAttention.json.data.find(
      (a: any) => a.related_entity_id === poId.toString() && a.alert_type === 'OVERDUE_PURCHASE_ORDER',
    )
    expect(poAlert).toBeDefined()
    expect(poAlert.required_permission).toBe('dashboard.purchasing.overdue.view')

    // overviewOnly lacks dashboard.purchasing.overdue.view and dashboard.inventory.low_stock.view -> alerts withheld
    const limitedAttention = await invokeDashboardRoute(
      attentionRoute,
      'GET',
      '/api/dashboard/overview/attention?page_size=100',
      { token: u.personas.overviewOnly.token },
    )
    expect(limitedAttention.status).toBe(200)
    expect(
      limitedAttention.json.data.some((a: any) => a.alert_type === 'OVERDUE_PURCHASE_ORDER'),
    ).toBe(false)
    expect(
      limitedAttention.json.data.some((a: any) => a.alert_type === 'CRITICAL_LOW_STOCK'),
    ).toBe(false)
  })

  it('returns recent activity and trends cleanly without errors on valid date ranges', async () => {
    const today = new Date().toISOString().slice(0, 10)
    const from = new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10)

    const [actRes, trRes] = await Promise.all([
      invokeDashboardRoute(activityRoute, 'GET', '/api/dashboard/overview/activity?page=1&page_size=10', {
        token: u.personas.companyAdmin.token,
      }),
      invokeDashboardRoute(
        trendsRoute,
        'GET',
        `/api/dashboard/overview/trends?date_from=${from}&date_to=${today}`,
        { token: u.personas.companyAdmin.token },
      ),
    ])

    expect(actRes.status).toBe(200)
    expect(Array.isArray(actRes.json.data)).toBe(true)
    expect(trRes.status).toBe(200)
    expect(trRes.json.data.series.length).toBe(8)
  })

  it('rejects inverted date ranges and invalid warehouse_id format with 400 VALIDATION_ERROR', async () => {
    const badDate = await invokeDashboardRoute(
      trendsRoute,
      'GET',
      '/api/dashboard/overview/trends?date_from=2026-11-10&date_to=2026-11-01',
      { token: u.personas.companyAdmin.token },
    )
    expect(badDate.status).toBe(400)
    expect(badDate.json.error.code).toBe('VALIDATION_ERROR')

    const badId = await invokeDashboardRoute(
      summaryRoute,
      'GET',
      `/api/dashboard/overview/summary?warehouse_id=${randomUUID()}`,
      { token: u.personas.companyAdmin.token },
    )
    expect(badId.status).toBe(400)
    expect(badId.json.error.code).toBe('VALIDATION_ERROR')
  })
})
