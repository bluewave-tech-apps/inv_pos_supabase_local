/**
 * Inventory API & Business Rules Tests (US3 - T030)
 * Feature: 021-company-dashboard-api
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest'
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

import * as summaryRoute from '@/routes/api/dashboard/inventory/summary'
import * as balancesRoute from '@/routes/api/dashboard/inventory/balances'
import * as lowStockRoute from '@/routes/api/dashboard/inventory/low-stock'
import * as outOfStockRoute from '@/routes/api/dashboard/inventory/out-of-stock'
import * as valuationRoute from '@/routes/api/dashboard/inventory/valuation'
import * as incomingRoute from '@/routes/api/dashboard/inventory/incoming'
import * as damagedRoute from '@/routes/api/dashboard/inventory/damaged'
import * as byWarehouseRoute from '@/routes/api/dashboard/inventory/by-warehouse'
import * as integrityRoute from '@/routes/api/dashboard/inventory/integrity'

describe('US3: Inventory Dashboard APIs (/api/dashboard/inventory/*)', () => {
  let u: DashboardTestUniverse
  let uomId: bigint
  let categoryId: bigint
  let productId: bigint
  let variantId: bigint
  let itemNormalId: bigint
  let itemNegId: bigint
  let supplierId: bigint
  let approvedPoId: bigint
  let cancelledPoId: bigint
  let invTxId: bigint
  let invTxLineId: bigint

  beforeAll(async () => {
    u = await setupDashboardTestUniverse('inv')
    for (const [k, v] of u.tokenToUser.entries()) tokenUserMap.set(k, v)

    uomId = (await prisma.unitOfMeasure.findFirstOrThrow({ orderBy: { id: 'asc' } })).id
    categoryId = (
      await prisma.productCategory.findFirstOrThrow({
        where: { companyId: u.companyId },
        orderBy: { id: 'asc' },
      })
    ).id

    const prod = await prisma.product.create({
      data: {
        companyId: u.companyId,
        productCode: `INV-PRD-${u.suffix}`,
        name: `Inventory Product ${u.suffix}`,
        categoryId,
        baseUomId: uomId,
        primarySku: `INV-SKU-${u.suffix}`,
        status: 'ACTIVE',
      },
    })
    productId = prod.id

    const variant = await prisma.productVariant.create({
      data: {
        companyId: u.companyId,
        productId,
        variantCode: `INV-VC-${u.suffix}`,
        sku: `INV-VAR-${u.suffix}`,
        variantName: 'Default',
        isActive: true,
      },
    })
    variantId = variant.id

    const variant2 = await prisma.productVariant.create({
      data: {
        companyId: u.companyId,
        productId,
        variantCode: `INV-VC2-${u.suffix}`,
        sku: `INV-VAR2-${u.suffix}`,
        variantName: 'Neg Test',
        isActive: true,
      },
    })

    const itemNormal = await prisma.inventoryItem.create({
      data: {
        companyId: u.companyId,
        productVariantId: variantId,
        inventoryCode: `INV-NRM-${u.suffix}`,
        stockUomId: uomId,
        status: 'ACTIVE',
      },
    })
    itemNormalId = itemNormal.id

    const itemNeg = await prisma.inventoryItem.create({
      data: {
        companyId: u.companyId,
        productVariantId: variant2.id,
        inventoryCode: `INV-NEG-${u.suffix}`,
        stockUomId: uomId,
        status: 'ACTIVE',
      },
    })
    itemNegId = itemNeg.id

    // WH-A1: 27 AVAILABLE (15 reserved -> 12 available), 10 DAMAGED (not double-subtracted!)
    // + virtual transit balance if WH-TRANSIT-VIRTUAL exists (must be excluded!)
    await prisma.stockBalance.createMany({
      data: [
        {
          companyId: u.companyId,
          inventoryItemId: itemNormalId,
          warehouseId: u.warehouseA1Id,
          stockStatus: 'AVAILABLE',
          quantityOnHand: 27,
          quantityReserved: 15,
        },
        {
          companyId: u.companyId,
          inventoryItemId: itemNormalId,
          warehouseId: u.warehouseA1Id,
          stockStatus: 'DAMAGED',
          quantityOnHand: 10,
          quantityReserved: 0,
        },
        {
          companyId: u.companyId,
          inventoryItemId: itemNegId,
          warehouseId: u.warehouseA1Id,
          stockStatus: 'AVAILABLE',
          quantityOnHand: -3,
          quantityReserved: 0,
          isNegativeOverride: true,
        },
        ...(u.virtualTransitWarehouseId
          ? [
              {
                companyId: u.companyId,
                inventoryItemId: itemNormalId,
                warehouseId: u.virtualTransitWarehouseId,
                stockStatus: 'IN_TRANSIT' as const,
                quantityOnHand: 999,
                quantityReserved: 0,
              },
            ]
          : []),
      ],
    })

    // Reorder policy: company default = 20, warehouse A1 override = 5 (available is 12 -> NOT low stock!)
    await prisma.inventoryReorderPolicy.createMany({
      data: [
        {
          companyId: u.companyId,
          inventoryItemId: itemNormalId,
          warehouseId: null,
          reorderPoint: 20,
          minStock: 5,
          maxStock: 100,
          reorderQuantity: 30,
          isActive: true,
        },
        {
          companyId: u.companyId,
          inventoryItemId: itemNormalId,
          warehouseId: u.warehouseA1Id,
          reorderPoint: 5,
          minStock: 2,
          maxStock: 50,
          reorderQuantity: 20,
          isActive: true,
        },
      ],
    })

    // Ledger entry with unit_cost = 12.50 (valuation should use 12.50, never selling price)
    const tx = await prisma.inventoryTransaction.create({
      data: {
        companyId: u.companyId,
        transactionNumber: `TX-INV-${u.suffix}`,
        transactionType: 'PURCHASE_RECEIPT',
        status: 'POSTED',
        warehouseId: u.warehouseA1Id,
        idempotencyKey: `IDEM-INV-${u.suffix}`,
      },
    })
    invTxId = tx.id
    const txLine = await prisma.inventoryTransactionLine.create({
      data: {
        transactionId: invTxId,
        inventoryItemId: itemNormalId,
        warehouseId: u.warehouseA1Id,
        direction: 'IN',
        quantity: 27,
        unitCost: 12.5,
      },
    })
    invTxLineId = txLine.id
    await prisma.inventoryLedgerEntry.create({
      data: {
        companyId: u.companyId,
        transactionId: invTxId,
        transactionLineId: invTxLineId,
        inventoryItemId: itemNormalId,
        warehouseId: u.warehouseA1Id,
        direction: 'IN',
        stockStatus: 'AVAILABLE',
        quantityIn: 27,
        quantityOut: 0,
        quantityBefore: 0,
        quantityAfter: 27,
        unitCost: 12.5,
        transactionDate: new Date(),
      },
    })

    // POs: 1 APPROVED (50 ordered, 20 received -> 30 incoming), 1 CANCELLED (30 ordered -> 0 incoming)
    const sup = await prisma.supplier.create({
      data: {
        companyId: u.companyId,
        code: `SUP-INV-${u.suffix}`,
        name: `Inventory Supplier ${u.suffix}`,
        currencyId: u.currencyId,
        isActive: true,
      },
    })
    supplierId = sup.id

    const po1 = await prisma.purchaseOrder.create({
      data: {
        companyId: u.companyId,
        branchId: u.branchAId,
        warehouseId: u.warehouseA1Id,
        supplierId,
        poNumber: `PO-APP-${u.suffix}`,
        status: 'PARTIALLY_RECEIVED',
        orderDate: new Date(),
        currencyId: u.currencyId,
        grandTotal: 1000,
      },
    })
    approvedPoId = po1.id
    await prisma.purchaseOrderLine.create({
      data: {
        purchaseOrderId: approvedPoId,
        lineNumber: 1,
        productId,
        variantId,
        inventoryItemId: itemNormalId,
        purchaseUomId: uomId,
        orderedQuantity: 50,
        orderedBaseQuantity: 50,
        receivedBaseQuantity: 20,
        remainingBaseQuantity: 30,
        unitPrice: 20,
        lineTotal: 1000,
      },
    })

    const po2 = await prisma.purchaseOrder.create({
      data: {
        companyId: u.companyId,
        branchId: u.branchAId,
        warehouseId: u.warehouseA1Id,
        supplierId,
        poNumber: `PO-CAN-${u.suffix}`,
        status: 'CANCELLED',
        orderDate: new Date(),
        currencyId: u.currencyId,
        grandTotal: 600,
      },
    })
    cancelledPoId = po2.id
    await prisma.purchaseOrderLine.create({
      data: {
        purchaseOrderId: cancelledPoId,
        lineNumber: 1,
        productId,
        variantId,
        inventoryItemId: itemNormalId,
        purchaseUomId: uomId,
        orderedQuantity: 30,
        orderedBaseQuantity: 30,
        receivedBaseQuantity: 0,
        remainingBaseQuantity: 30,
        unitPrice: 20,
        lineTotal: 600,
      },
    })
  })

  afterAll(async () => {
    if (!u) return
    await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(`SET LOCAL session_replication_role = 'replica'`)
      const poIds = [approvedPoId, cancelledPoId].filter((id): id is bigint => typeof id === 'bigint')
      if (poIds.length > 0) {
        await tx.purchaseOrderLine.deleteMany({
          where: { purchaseOrderId: { in: poIds } },
        })
        await tx.purchaseOrder.deleteMany({ where: { id: { in: poIds } } })
      }
      await tx.supplier.deleteMany({ where: { id: supplierId } })
      await tx.inventoryLedgerEntry.deleteMany({ where: { transactionId: invTxId } })
      await tx.inventoryTransactionLine.deleteMany({ where: { id: invTxLineId } })
      await tx.inventoryTransaction.deleteMany({ where: { id: invTxId } })
      await tx.inventoryReorderPolicy.deleteMany({ where: { inventoryItemId: itemNormalId } })
      await tx.stockBalance.deleteMany({
        where: { inventoryItemId: { in: [itemNormalId, itemNegId] } },
      })
      await tx.inventoryItem.deleteMany({ where: { id: { in: [itemNormalId, itemNegId] } } })
      await tx.productVariant.deleteMany({ where: { productId } })
      await tx.product.deleteMany({ where: { id: productId } })
    })
    await u.cleanup()
  })

  it('enforces AVAILABLE-only subtraction, WH-TRANSIT-VIRTUAL exclusion, and reorder override precedence', async () => {
    const balRes = await invokeDashboardRoute(
      balancesRoute,
      'GET',
      `/api/dashboard/inventory/balances?warehouse_id=${u.warehouseA1Id.toString()}`,
      { token: u.personas.companyAdmin.token },
    )
    expect(balRes.status).toBe(200)
    const normalRow = balRes.json.data.find(
      (r: any) => r.inventory_item_id === itemNormalId.toString(),
    )
    expect(normalRow).toBeDefined()
    expect(Number(normalRow.on_hand_quantity)).toBe(37) // 27 + 10 (excludes 999 virtual transit)
    expect(Number(normalRow.available_quantity)).toBe(12) // 27 - 15 (does NOT subtract 10 damaged twice)
    expect(Number(normalRow.damaged_quantity)).toBe(10)
    expect(Number(normalRow.effective_reorder_point)).toBe(5)
    expect(normalRow.reorder_policy_source).toBe('WAREHOUSE_OVERRIDE')
    expect(Number(normalRow.unit_cost)).toBe(12.5)
    expect(Number(normalRow.valuation_amount)).toBe(37 * 12.5)

    // Available is 12 > warehouse override 5 -> must NOT appear in low-stock
    const lowRes = await invokeDashboardRoute(
      lowStockRoute,
      'GET',
      `/api/dashboard/inventory/low-stock?warehouse_id=${u.warehouseA1Id.toString()}`,
      { token: u.personas.companyAdmin.token },
    )
    expect(lowRes.status).toBe(200)
    expect(
      lowRes.json.data.some((r: any) => r.inventory_item_id === itemNormalId.toString()),
    ).toBe(false)

    // Negative stock item appears in out-of-stock
    const oosRes = await invokeDashboardRoute(
      outOfStockRoute,
      'GET',
      `/api/dashboard/inventory/out-of-stock?warehouse_id=${u.warehouseA1Id.toString()}`,
      { token: u.personas.companyAdmin.token },
    )
    expect(oosRes.status).toBe(200)
    expect(
      oosRes.json.data.some((r: any) => r.inventory_item_id === itemNegId.toString()),
    ).toBe(true)
  })

  it('Persona 4: redacts unit_cost & valuation_amount when user lacks dashboard.inventory.valuation.view', async () => {
    const res = await invokeDashboardRoute(
      balancesRoute,
      'GET',
      `/api/dashboard/inventory/balances?warehouse_id=${u.warehouseA1Id.toString()}`,
      { token: u.personas.inventoryNoValuation.token },
    )
    expect(res.status).toBe(200)
    expect(res.json.data[0].unit_cost).toBeNull()
    expect(res.json.data[0].valuation_amount).toBeNull()

    const valDenied = await invokeDashboardRoute(
      valuationRoute,
      'GET',
      `/api/dashboard/inventory/valuation?warehouse_id=${u.warehouseA1Id.toString()}`,
      { token: u.personas.inventoryNoValuation.token },
    )
    expect(valDenied.status).toBe(403)
  })

  it('computes incoming stock from APPROVED/PARTIALLY_RECEIVED POs only and exposes read-only integrity alerts', async () => {
    const [incRes, dmgRes, whRes, intRes, sumRes] = await Promise.all([
      invokeDashboardRoute(
        incomingRoute,
        'GET',
        `/api/dashboard/inventory/incoming?warehouse_id=${u.warehouseA1Id.toString()}`,
        { token: u.personas.companyAdmin.token },
      ),
      invokeDashboardRoute(
        damagedRoute,
        'GET',
        `/api/dashboard/inventory/damaged?warehouse_id=${u.warehouseA1Id.toString()}`,
        { token: u.personas.companyAdmin.token },
      ),
      invokeDashboardRoute(
        byWarehouseRoute,
        'GET',
        `/api/dashboard/inventory/by-warehouse?warehouse_id=${u.warehouseA1Id.toString()}`,
        { token: u.personas.companyAdmin.token },
      ),
      invokeDashboardRoute(
        integrityRoute,
        'GET',
        `/api/dashboard/inventory/integrity?warehouse_id=${u.warehouseA1Id.toString()}`,
        { token: u.personas.companyAdmin.token },
      ),
      invokeDashboardRoute(
        summaryRoute,
        'GET',
        `/api/dashboard/inventory/summary?warehouse_id=${u.warehouseA1Id.toString()}`,
        { token: u.personas.companyAdmin.token },
      ),
    ])

    expect(incRes.status).toBe(200)
    expect(incRes.json.data.length).toBe(1)
    expect(Number(incRes.json.data[0].remaining_quantity)).toBe(30)

    expect(dmgRes.status).toBe(200)
    expect(Number(dmgRes.json.data[0].quantity_on_hand)).toBe(10)

    expect(whRes.status).toBe(200)
    expect(whRes.json.data.length).toBe(1)

    expect(intRes.status).toBe(200)
    expect(intRes.json.data.read_only).toBe(true)
    expect(
      intRes.json.data.issues.some((i: any) => i.issue_type === 'NEGATIVE_STOCK'),
    ).toBe(true)

    expect(sumRes.status).toBe(200)
    expect(Number(sumRes.json.data.incoming_quantity)).toBe(30)
  })
})
