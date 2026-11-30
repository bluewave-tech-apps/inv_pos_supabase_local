/**
 * Purchasing & Receiving Dashboard API Tests (US5 - T058)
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

import * as poSummaryRoute from '@/routes/api/dashboard/purchasing/summary'
import * as poPartialRoute from '@/routes/api/dashboard/purchasing/partially-received'
import * as poOverdueRoute from '@/routes/api/dashboard/purchasing/overdue'
import * as poPpvRoute from '@/routes/api/dashboard/purchasing/price-variance'
import * as recvSummaryRoute from '@/routes/api/dashboard/receiving/summary'
import * as recvHistoryRoute from '@/routes/api/dashboard/receiving/history'
import * as recvDiscrepanciesRoute from '@/routes/api/dashboard/receiving/discrepancies'

describe('US5: Purchasing & Receiving Dashboard APIs', () => {
  let u: DashboardTestUniverse
  let uomId: bigint
  let categoryId: bigint
  let productId: bigint
  let supplierId: bigint
  let poId: bigint
  let poLineId: bigint
  let receiptId: bigint
  let receiptLineId: bigint
  let ppvId: bigint

  beforeAll(async () => {
    u = await setupDashboardTestUniverse('prch')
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
        productCode: `PRCH-PRD-${u.suffix}`,
        name: `Purchasing Product ${u.suffix}`,
        categoryId,
        baseUomId: uomId,
        primarySku: `PRCH-SKU-${u.suffix}`,
        status: 'ACTIVE',
      },
    })
    productId = prod.id

    const sup = await prisma.supplier.create({
      data: {
        companyId: u.companyId,
        code: `SUP-PRCH-${u.suffix}`,
        name: `Purchasing Supplier ${u.suffix}`,
        currencyId: u.currencyId,
        isActive: true,
      },
    })
    supplierId = sup.id

    // Partially received + overdue PO (100 ordered, 60 received, 40 remaining)
    const po = await prisma.purchaseOrder.create({
      data: {
        companyId: u.companyId,
        branchId: u.branchAId,
        warehouseId: u.warehouseA1Id,
        supplierId,
        poNumber: `PO-PRCH-${u.suffix}`,
        status: 'PARTIALLY_RECEIVED',
        orderDate: new Date(Date.now() - 10 * 86_400_000),
        expectedDeliveryDate: new Date(Date.now() - 2 * 86_400_000),
        currencyId: u.currencyId,
        grandTotal: 1000,
      },
    })
    poId = po.id

    const pol = await prisma.purchaseOrderLine.create({
      data: {
        purchaseOrderId: poId,
        lineNumber: 1,
        productId,
        purchaseUomId: uomId,
        conversionFactor: 1,
        orderedQuantity: 100,
        orderedBaseQuantity: 100,
        receivedBaseQuantity: 60,
        remainingBaseQuantity: 40,
        unitPrice: 10,
        lineTotal: 1000,
      },
    })
    poLineId = pol.id

    const receipt = await prisma.purchaseReceipt.create({
      data: {
        companyId: u.companyId,
        purchaseOrderId: poId,
        branchId: u.branchAId,
        warehouseId: u.warehouseA1Id,
        supplierId,
        receiptNumber: `RCP-PRCH-${u.suffix}`,
        status: 'POSTED',
        receivedDate: new Date(),
        idempotencyKey: `IDEM-RCP-${u.suffix}`,
      },
    })
    receiptId = receipt.id

    const rline = await prisma.purchaseReceiptLine.create({
      data: {
        purchaseReceiptId: receiptId,
        purchaseOrderLineId: poLineId,
        lineNumber: 1,
        productId,
        receivingUomId: uomId,
        conversionFactorSnapshot: 1,
        receivedQuantity: 60,
        receivedBaseQuantity: 60,
        acceptedBaseQuantity: 52,
        damagedStockBaseQuantity: 5,
        rejectedBaseQuantity: 3,
        poUnitPriceBase: 10,
        actualSupplierPriceBase: 11,
        priceVarianceAmount: 60,
        priceVariancePercent: 10,
        inspectionStatus: 'CONDITIONALLY_PASSED',
      },
    })
    receiptLineId = rline.id

    const ppv = await prisma.purchasePriceVariance.create({
      data: {
        companyId: u.companyId,
        supplierId,
        productId,
        purchaseOrderLineId: poLineId,
        purchaseReceiptLineId: receiptLineId,
        poPriceBase: 10,
        actualPriceBase: 11,
        varianceUnitAmount: 1,
        varianceTotalAmount: 60,
        variancePercent: 10,
      },
    })
    ppvId = ppv.id
  })

  afterAll(async () => {
    if (!u) return
    await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(`SET LOCAL session_replication_role = 'replica'`)
      if (ppvId) await tx.purchasePriceVariance.deleteMany({ where: { id: ppvId } })
      if (receiptLineId) await tx.purchaseReceiptLine.deleteMany({ where: { id: receiptLineId } })
      if (receiptId) await tx.purchaseReceipt.deleteMany({ where: { id: receiptId } })
      if (poLineId) await tx.purchaseOrderLine.deleteMany({ where: { id: poLineId } })
      if (poId) await tx.purchaseOrder.deleteMany({ where: { id: poId } })
      if (supplierId) await tx.supplier.deleteMany({ where: { id: supplierId } })
      if (productId) await tx.product.deleteMany({ where: { id: productId } })
    })
    await u.cleanup()
  })

  it('returns accurate PO lifecycle counts, partial receiving remaining quantities, and overdue orders', async () => {
    const [sumRes, partRes, overRes] = await Promise.all([
      invokeDashboardRoute(
        poSummaryRoute,
        'GET',
        `/api/dashboard/purchasing/summary?warehouse_id=${u.warehouseA1Id.toString()}`,
        { token: u.personas.companyAdmin.token },
      ),
      invokeDashboardRoute(
        poPartialRoute,
        'GET',
        `/api/dashboard/purchasing/partially-received?warehouse_id=${u.warehouseA1Id.toString()}`,
        { token: u.personas.companyAdmin.token },
      ),
      invokeDashboardRoute(
        poOverdueRoute,
        'GET',
        `/api/dashboard/purchasing/overdue?warehouse_id=${u.warehouseA1Id.toString()}`,
        { token: u.personas.companyAdmin.token },
      ),
    ])

    expect(sumRes.status).toBe(200)
    expect(sumRes.json.data.read_only).toBe(true)
    expect(sumRes.json.data.partially_received).toBe(1)
    expect(sumRes.json.data.overdue).toBe(1)

    expect(partRes.status).toBe(200)
    expect(Number(partRes.json.data[0].ordered_quantity)).toBe(100)
    expect(Number(partRes.json.data[0].received_quantity)).toBe(60)
    expect(Number(partRes.json.data[0].remaining_quantity)).toBe(40)

    expect(overRes.status).toBe(200)
    expect(overRes.json.data[0].po_number).toBe(`PO-PRCH-${u.suffix}`)
  })

  it('exposes 6-way receiving breakdown and gates PPV behind dashboard.purchasing.price_variance.view', async () => {
    const [recvSum, recvHist, recvDisc, ppvAdmin, ppvBranch] = await Promise.all([
      invokeDashboardRoute(
        recvSummaryRoute,
        'GET',
        `/api/dashboard/receiving/summary?warehouse_id=${u.warehouseA1Id.toString()}`,
        { token: u.personas.companyAdmin.token },
      ),
      invokeDashboardRoute(
        recvHistoryRoute,
        'GET',
        `/api/dashboard/receiving/history?warehouse_id=${u.warehouseA1Id.toString()}`,
        { token: u.personas.companyAdmin.token },
      ),
      invokeDashboardRoute(
        recvDiscrepanciesRoute,
        'GET',
        `/api/dashboard/receiving/discrepancies?warehouse_id=${u.warehouseA1Id.toString()}`,
        { token: u.personas.branchAManager.token },
      ),
      invokeDashboardRoute(
        poPpvRoute,
        'GET',
        `/api/dashboard/purchasing/price-variance?warehouse_id=${u.warehouseA1Id.toString()}`,
        { token: u.personas.companyAdmin.token },
      ),
      invokeDashboardRoute(
        poPpvRoute,
        'GET',
        `/api/dashboard/purchasing/price-variance?warehouse_id=${u.warehouseA1Id.toString()}`,
        { token: u.personas.branchAManager.token },
      ),
    ])

    expect(recvSum.status).toBe(200)
    expect(recvSum.json.data.read_only).toBe(true)
    expect(Number(recvSum.json.data.total_accepted_quantity)).toBe(52)
    expect(Number(recvSum.json.data.total_damaged_quantity)).toBe(5)
    expect(Number(recvSum.json.data.total_rejected_quantity)).toBe(3)

    expect(recvHist.status).toBe(200)
    expect(Number(recvHist.json.data[0].remaining_quantity)).toBe(40)
    expect(Number(recvHist.json.data[0].price_variance_amount)).toBe(60)

    // branchAManager lacks price_variance.view -> redacted on discrepancies & 403 on PPV endpoint
    expect(recvDisc.status).toBe(200)
    expect(recvDisc.json.data[0].price_variance_amount).toBeNull()
    expect(ppvAdmin.status).toBe(200)
    expect(Number(ppvAdmin.json.data[0].variance_total_amount)).toBe(60)
    expect(ppvBranch.status).toBe(403)
  })
})
