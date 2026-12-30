/**
 * Stock Count & Warehouse Transfers Dashboard API Tests (US7 - T099)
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

import * as scActiveRoute from '@/routes/api/dashboard/stock-count/active'
import * as scDetailRoute from '@/routes/api/dashboard/stock-count/$countId'
import * as scVariancesRoute from '@/routes/api/dashboard/stock-count/variances'
import * as invBalancesRoute from '@/routes/api/dashboard/inventory/balances'
import * as trPartialRoute from '@/routes/api/dashboard/transfers/partial-receiving'
import * as trSummaryRoute from '@/routes/api/dashboard/transfers/summary'

describe('US7: Stock Count & Warehouse Transfers Dashboard APIs', () => {
  let u: DashboardTestUniverse
  let uomId: bigint
  let categoryId: bigint
  let productId: bigint
  let variant1Id: bigint
  let variant2Id: bigint
  let item1Id: bigint
  let item2Id: bigint
  let countSessionId: string
  let snap1Id: string
  let snap2Id: string
  let lockId: string
  let transferId: bigint

  beforeAll(async () => {
    u = await setupDashboardTestUniverse('sct')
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
        productCode: `SCT-PRD-${u.suffix}`,
        name: `Count Transfer Prod ${u.suffix}`,
        categoryId,
        baseUomId: uomId,
        primarySku: `SCT-SKU-${u.suffix}`,
        status: 'ACTIVE',
      },
    })
    productId = prod.id

    const v1 = await prisma.productVariant.create({
      data: {
        companyId: u.companyId,
        productId,
        variantCode: `SCT-VC1-${u.suffix}`,
        sku: `SCT-V1-${u.suffix}`,
        variantName: 'V1',
        isActive: true,
      },
    })
    variant1Id = v1.id

    const v2 = await prisma.productVariant.create({
      data: {
        companyId: u.companyId,
        productId,
        variantCode: `SCT-VC2-${u.suffix}`,
        sku: `SCT-V2-${u.suffix}`,
        variantName: 'V2',
        isActive: true,
      },
    })
    variant2Id = v2.id

    const i1 = await prisma.inventoryItem.create({
      data: {
        companyId: u.companyId,
        productVariantId: variant1Id,
        inventoryCode: `SCT-I1-${u.suffix}`,
        stockUomId: uomId,
        status: 'ACTIVE',
      },
    })
    item1Id = i1.id

    const i2 = await prisma.inventoryItem.create({
      data: {
        companyId: u.companyId,
        productVariantId: variant2Id,
        inventoryCode: `SCT-I2-${u.suffix}`,
        stockUomId: uomId,
        status: 'ACTIVE',
      },
    })
    item2Id = i2.id

    // Official balance in WH-A1 for item1 = 100, WH-B1 = 0
    await prisma.stockBalance.create({
      data: {
        companyId: u.companyId,
        inventoryItemId: item1Id,
        warehouseId: u.warehouseA1Id,
        stockStatus: 'AVAILABLE',
        quantityOnHand: 100,
        quantityReserved: 0,
      },
    })

    // Stock Count Session on WH-A1 with totalItemsCounted intentionally inflated to 99 to prove we use COUNT(DISTINCT snapshot_item_id)!
    const cs = await prisma.inventoryCountSession.create({
      data: {
        id: randomUUID(),
        companyId: u.companyId,
        warehouseId: u.warehouseA1Id,
        sessionNumber: `CNT-${u.suffix}`,
        name: `Cycle Count ${u.suffix}`,
        countType: 'CYCLE',
        lockMode: 'HARD_FREEZE',
        status: 'IN_PROGRESS',
        totalItemsCounted: 99,
      },
    })
    countSessionId = cs.id

    const s1 = await prisma.inventoryCountSnapshotItem.create({
      data: {
        id: randomUUID(),
        countSessionId,
        inventoryItemId: item1Id,
        warehouseId: u.warehouseA1Id,
        stockStatus: 'AVAILABLE',
        snapshotQuantity: 100,
        unitCost: 10,
        valuationValue: 1000,
      },
    })
    snap1Id = s1.id

    const s2 = await prisma.inventoryCountSnapshotItem.create({
      data: {
        id: randomUUID(),
        countSessionId,
        inventoryItemId: item2Id,
        warehouseId: u.warehouseA1Id,
        stockStatus: 'AVAILABLE',
        snapshotQuantity: 50,
        unitCost: 10,
        valuationValue: 500,
      },
    })
    snap2Id = s2.id

    // Two entries on snap1 (Round 1 and Round 2 recount), 0 entries on snap2 -> distinct completed = 1 of 2!
    await prisma.inventoryCountEntry.createMany({
      data: [
        {
          id: randomUUID(),
          countSessionId,
          snapshotItemId: snap1Id,
          inventoryItemId: item1Id,
          roundNumber: 1,
          physicalQuantity: 92,
          counterEmployeeId: u.personas.companyAdmin.employeeId,
        },
        {
          id: randomUUID(),
          countSessionId,
          snapshotItemId: snap1Id,
          inventoryItemId: item1Id,
          roundNumber: 2,
          physicalQuantity: 95,
          counterEmployeeId: u.personas.companyAdmin.employeeId,
        },
      ],
    })

    // Unapproved variance (-5) on snap1 -> MUST NOT alter official stock balance (100)
    await prisma.inventoryCountVariance.create({
      data: {
        id: randomUUID(),
        countSessionId,
        snapshotItemId: snap1Id,
        inventoryItemId: item1Id,
        stockStatus: 'AVAILABLE',
        snapshotQuantity: 100,
        subsequentMovements: 0,
        expectedQuantity: 100,
        finalCountedQuantity: 95,
        varianceQuantity: -5,
        variancePercentage: 5,
        unitCost: 10,
        varianceValue: -50,
        isApproved: false,
      },
    })

    // Active HARD_FREEZE operational lock scoped strictly to WH-A1
    const lock = await prisma.inventoryCountOperationalLock.create({
      data: {
        id: randomUUID(),
        countSessionId,
        companyId: u.companyId,
        warehouseId: u.warehouseA1Id,
        lockMode: 'HARD_FREEZE',
        status: 'ACTIVE',
      },
    })
    lockId = lock.id

    // Warehouse Transfer: 40 requested, 40 dispatched from WH-A1 -> WH-B1, 15 received, 25 remaining in transit
    const tr = await prisma.inventoryTransfer.create({
      data: {
        companyId: u.companyId,
        transferNumber: `TRF-${u.suffix}`,
        sourceWarehouseId: u.warehouseA1Id,
        destinationWarehouseId: u.warehouseB1Id,
        status: 'PARTIALLY_RECEIVED',
        requestedByEmployeeId: u.personas.companyAdmin.employeeId,
      },
    })
    transferId = tr.id

    await prisma.inventoryTransferItem.create({
      data: {
        transferId,
        inventoryItemId: item1Id,
        productVariantId: variant1Id,
        uomId,
        quantityRequested: 40,
        quantityApproved: 40,
        quantityPicked: 40,
        quantityDispatched: 40,
        quantityReceivedGood: 15,
        quantityReceivedDamaged: 0,
        quantityReconciledLoss: 0,
        quantityCancelled: 0,
        unitCost: 10,
      },
    })
  })

  afterAll(async () => {
    if (!u) return
    await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(`SET LOCAL session_replication_role = 'replica'`)
      if (transferId) {
        await tx.inventoryTransferItem.deleteMany({ where: { transferId } })
        await tx.inventoryTransfer.deleteMany({ where: { id: transferId } })
      }
      if (lockId) await tx.inventoryCountOperationalLock.deleteMany({ where: { id: lockId } })
      if (countSessionId) {
        await tx.inventoryCountVariance.deleteMany({ where: { countSessionId } })
        await tx.inventoryCountEntry.deleteMany({ where: { countSessionId } })
        await tx.inventoryCountSnapshotItem.deleteMany({ where: { countSessionId } })
        await tx.inventoryCountSession.deleteMany({ where: { id: countSessionId } })
      }
      const itemIds = [item1Id, item2Id].filter((id): id is bigint => typeof id === 'bigint')
      if (itemIds.length > 0) {
        await tx.stockBalance.deleteMany({ where: { inventoryItemId: { in: itemIds } } })
        await tx.inventoryItem.deleteMany({ where: { id: { in: itemIds } } })
      }
      if (productId) {
        await tx.productVariant.deleteMany({ where: { productId } })
        await tx.product.deleteMany({ where: { id: productId } })
      }
    })
    await u.cleanup()
  })

  it('computes distinct eligible item progress (ignoring total_items_counted), keeps locks warehouse-scoped, and protects official stock from unapproved variances', async () => {
    const [actRes, detRes, varRes, balA1Res, actB1Res] = await Promise.all([
      invokeDashboardRoute(
        scActiveRoute,
        'GET',
        `/api/dashboard/stock-count/active?warehouse_id=${u.warehouseA1Id.toString()}`,
        { token: u.personas.companyAdmin.token },
      ),
      invokeDashboardRoute(
        scDetailRoute,
        'GET',
        `/api/dashboard/stock-count/${countSessionId}`,
        {
          token: u.personas.companyAdmin.token,
          params: { countId: countSessionId },
        },
      ),
      invokeDashboardRoute(
        scVariancesRoute,
        'GET',
        `/api/dashboard/stock-count/variances?warehouse_id=${u.warehouseA1Id.toString()}`,
        { token: u.personas.companyAdmin.token },
      ),
      invokeDashboardRoute(
        invBalancesRoute,
        'GET',
        `/api/dashboard/inventory/balances?warehouse_id=${u.warehouseA1Id.toString()}`,
        { token: u.personas.companyAdmin.token },
      ),
      invokeDashboardRoute(
        scActiveRoute,
        'GET',
        `/api/dashboard/stock-count/active?warehouse_id=${u.warehouseB1Id.toString()}`,
        { token: u.personas.companyAdmin.token },
      ),
    ])

    expect(actRes.status).toBe(200)
    expect(actRes.json.data[0].total_eligible_items).toBe(2)
    expect(actRes.json.data[0].completed_eligible_items).toBe(1)
    expect(actRes.json.data[0].pending_items).toBe(1)

    expect(detRes.status).toBe(200)
    expect(detRes.json.data.completed_eligible_items).toBe(1)
    expect(detRes.json.data.active_restrictions.length).toBe(1)
    expect(detRes.json.data.active_restrictions[0].warehouse_id).toBe(u.warehouseA1Id.toString())

    // Branch B / WH-B1 has zero active count locks
    expect(actB1Res.status).toBe(200)
    expect(actB1Res.json.data.length).toBe(0)

    // Unapproved variance (-5) visible in Stock Count Variances, NOT deducted from official WH-A1 balance (100)
    expect(varRes.status).toBe(200)
    expect(Number(varRes.json.data[0].variance_quantity)).toBe(-5)
    expect(Number(balA1Res.json.data[0].on_hand_quantity)).toBe(100)
  })

  it('tracks partial receiving transfers accurately and excludes in-transit stock from destination warehouse balances', async () => {
    const [trSum, trPart, destBal] = await Promise.all([
      invokeDashboardRoute(
        trSummaryRoute,
        'GET',
        `/api/dashboard/transfers/summary?warehouse_id=${u.warehouseB1Id.toString()}`,
        { token: u.personas.companyAdmin.token },
      ),
      invokeDashboardRoute(
        trPartialRoute,
        'GET',
        `/api/dashboard/transfers/partial-receiving?warehouse_id=${u.warehouseB1Id.toString()}`,
        { token: u.personas.companyAdmin.token },
      ),
      invokeDashboardRoute(
        invBalancesRoute,
        'GET',
        `/api/dashboard/inventory/balances?warehouse_id=${u.warehouseB1Id.toString()}`,
        { token: u.personas.companyAdmin.token },
      ),
    ])

    expect(trSum.status).toBe(200)
    expect(trSum.json.data.in_transit_excluded_from_destination_stock).toBe(true)
    expect(Number(trSum.json.data.total_in_transit_quantity)).toBe(25)

    expect(trPart.status).toBe(200)
    expect(Number(trPart.json.data[0].requested_quantity)).toBe(40)
    expect(Number(trPart.json.data[0].dispatched_quantity)).toBe(40)
    expect(Number(trPart.json.data[0].received_quantity)).toBe(15)
    expect(Number(trPart.json.data[0].remaining_quantity)).toBe(25)

    // Destination WH-B1 has 0 stock balance rows for the 25 in-transit units
    expect(destBal.status).toBe(200)
    expect(destBal.json.data.length).toBe(0)
  })
})
