/**
 * Concurrency Integration Test: Simultaneous Refund Requests on Remaining Invoice Quantity (T022)
 */

import { describe, it, expect, beforeAll, vi } from 'vitest'
import { prisma } from '@/lib/db/prisma'

vi.mock('@/modules/rbac/services/operation-authorizer.server', () => ({
  authorizeOperation: vi.fn().mockResolvedValue({ allowed: true, employeeId: 1n }),
}))

import { refundService } from '@/modules/refunds/services/refund.service'

describe('Refund Concurrency Protection (SELECT ... FOR UPDATE)', () => {
  const suffix = Date.now().toString().slice(-6)
  let companyId: bigint
  let branchId: bigint
  let warehouseId: bigint
  let actorEmpId: bigint
  let currencyId: number
  let salesInvoiceId: bigint
  let salesItemId: bigint
  let productId: bigint
  let variantId: bigint
  let inventoryItemId: bigint
  let unitId: bigint

  beforeAll(async () => {
    const invItem = await prisma.inventoryItem.findFirstOrThrow({
      include: {
        productVariant: { include: { product: true } },
      },
    })
    companyId = invItem.companyId
    inventoryItemId = invItem.id
    variantId = invItem.productVariantId
    productId = invItem.productVariant.productId
    unitId = invItem.stockUomId

    const branch = await prisma.branch.findFirstOrThrow({
      where: { companyId, isActive: true, warehouses: { some: {} } },
      include: { warehouses: true },
    })
    branchId = branch.id
    warehouseId = branch.warehouses[0].id

    const emp = await prisma.employee.findFirstOrThrow({
      where: { status: 'ACTIVE', primaryBranch: { companyId } },
    })
    actorEmpId = emp.id

    const currency = await prisma.currency.findFirstOrThrow()
    currencyId = currency.id

    const invoice = await prisma.salesInvoice.create({
      data: {
        companyId,
        branchId,
        warehouseId,
        invoiceNumber: `INV-CONC-${suffix}`,
        invoiceDate: new Date(),
        status: 'POSTED',
        paymentStatus: 'PAID',
        currencyId,
        exchangeRate: '1.000000',
        subtotal: '200.0000',
        discountAmount: '0.0000',
        taxAmount: '0.0000',
        grandTotal: '200.0000',
        paidAmount: '200.0000',
        outstandingAmount: '0.0000',
        cashierEmployeeId: actorEmpId,
        lines: {
          create: [
            {
              inventoryItemId,
              warehouseId,
              quantity: '2.0000',
              unitOfMeasureId: unitId,
              unitPrice: '100.0000',
              discountAmount: '0.0000',
              taxAmount: '0.0000',
              lineTotal: '200.0000',
              returnedQuantity: '0.0000',
            },
          ],
        },
      },
      include: { lines: true },
    })

    salesInvoiceId = invoice.id
    salesItemId = invoice.lines[0].id
  })

  it('prevents over-refunding when two concurrent requests claim full remaining quantity simultaneously', async () => {
    const actor = {
      companyId,
      employeeId: actorEmpId,
      branchId,
    }

    const buildInput = (key: string) => ({
      salesInvoiceId: salesInvoiceId.toString(),
      branchId: branchId.toString(),
      refundSource: 'MANAGEMENT' as const,
      refundType: 'FULL_REFUND' as const,
      submitImmediately: false,
      idempotencyKey: key,
      items: [
        {
          salesItemId: salesItemId.toString(),
          productId: productId.toString(),
          variantId: variantId.toString(),
          inventoryItemId: inventoryItemId.toString(),
          unitId: unitId.toString(),
          quantity: '2.0000',
        },
      ],
    })

    const results = await Promise.allSettled([
      refundService.createRefundRequest(actor, buildInput(`conc-a-${suffix}`)),
      refundService.createRefundRequest(actor, buildInput(`conc-b-${suffix}`)),
    ])

    const fulfilled = results.filter((r) => r.status === 'fulfilled')
    const rejected = results.filter((r) => r.status === 'rejected')

    expect(fulfilled).toHaveLength(1)
    expect(rejected).toHaveLength(1)

    const updatedLine = await prisma.salesInvoiceLine.findUniqueOrThrow({
      where: { id: salesItemId },
    })
    expect(Number(updatedLine.returnedQuantity.toString())).toBe(2)
  })
})
