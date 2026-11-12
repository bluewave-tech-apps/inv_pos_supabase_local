/**
 * Vitest: Sales Orders, Invoicing & Historical Return Pricing Tests (User Story 6)
 * Feature: 012-price-list-engine
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import Decimal from 'decimal.js'
import { prisma } from '@/lib/db/prisma'
import { SalesOrderService } from '@/modules/sales/services/sales-order.service'
import { SalesInvoiceService } from '@/modules/sales/services/sales-invoice.service'
import { SalesRepricingService } from '@/modules/sales/services/sales-repricing.service'
import { calculateHistoricalReturnLineRefund } from '@/modules/transactions/utils/currency-math'
import { PricingResolutionService } from '@/modules/pricing/services/pricing-resolution.service'
import { PricingAuditService } from '@/modules/pricing/services/pricing-audit.service'

describe('User Story 6: Sales Orders, Invoices & Historical Return Protection', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('T055-1: should enforce return refund valuation strictly locked to historical line price', () => {
    // Original sale: 2 units at $100.0000 each (Total: $200.0000)
    // Current active market price has increased to $140.0000
    // Returning 1 unit
    const refund = calculateHistoricalReturnLineRefund({
      soldQuantity: '2.0000',
      originalUnitPrice: '100.0000',
      originalLineDiscount: '0.0000',
      originalLineTax: '10.0000', // 10% tax = $20 total, $10 per unit
      returnQuantity: '1.0000',
    })

    expect(refund.originalUnitPrice).toBe('100.0000')
    expect(refund.proRatedTax).toBe('5.0000') // $10 / 2 = $5
    expect(refund.refundLineTotal).toBe('105.0000') // $100 + $5 tax
    // Refund must strictly NOT use current market price of $140
    expect(Number(refund.originalUnitPrice)).toBeLessThan(140)
  })

  it('T055-2: should require mandatory reason when repricing a sales order', async () => {
    await expect(
      SalesRepricingService.repriceSalesOrder({
        salesOrderId: '100',
        reason: '',
        authorizedByEmployeeId: '1',
      })
    ).rejects.toThrow('A valid reason')
  })

  it('T055-3: should reject repricing a confirmed or posted sales order', async () => {
    vi.spyOn(prisma.salesOrder, 'findUnique').mockResolvedValue({
      id: BigInt(100),
      orderNumber: 'SO-001',
      status: 'CONFIRMED',
      companyId: BigInt(1),
      branchId: BigInt(1),
      customerId: BigInt(10),
      grandTotal: new Decimal('100.0000'),
      lines: [
        {
          id: BigInt(1),
          inventoryItemId: BigInt(5),
          orderedQuantity: new Decimal('1.0000'),
          unitPrice: new Decimal('100.0000'),
          discountPercent: new Decimal('0.00'),
          taxRate: new Decimal('0.00'),
          lineTotal: new Decimal('100.0000'),
        },
      ],
    } as any)

    await expect(
      SalesRepricingService.repriceSalesOrder({
        salesOrderId: '100',
        reason: 'Client requested price update',
        authorizedByEmployeeId: '1',
      })
    ).rejects.toThrow('Cannot reprice sales order in CONFIRMED status')
  })

  it('T055-4: should successfully reprice DRAFT sales order and generate audit log', async () => {
    vi.spyOn(prisma.salesOrder, 'findUnique').mockResolvedValue({
      id: BigInt(100),
      orderNumber: 'SO-001',
      status: 'DRAFT',
      companyId: BigInt(1),
      branchId: BigInt(1),
      customerId: BigInt(10),
      grandTotal: new Decimal('100.0000'),
      lines: [
        {
          id: BigInt(1),
          inventoryItemId: BigInt(5),
          orderedQuantity: new Decimal('2.0000'),
          unitPrice: new Decimal('50.0000'),
          discountPercent: new Decimal('0.00'),
          taxRate: new Decimal('0.00'),
          lineTotal: new Decimal('100.0000'),
          inventoryItem: { productVariant: { productId: BigInt(20) } },
        },
      ],
    } as any)

    vi.spyOn(PricingResolutionService, 'resolveCartBulk').mockResolvedValue({
      overallStatus: 'SUCCESS',
      resolvedCount: 1,
      failedCount: 0,
      results: [
        {
          lineId: '1',
          result: {
            status: 'RESOLVED',
            finalUnitPrice: '60.0000',
            priceListId: '10',
            priceListCode: 'NEW_YEAR_2026',
            priceListVersionId: '50',
            priceSource: 'VARIANT',
            taxInclusive: false,
            snapshot: {
              snapshotVersion: 1,
              resolvedAt: '2026-01-01T00:00:00Z',
              companyId: '1',
              productId: '20',
              unitOfMeasureId: '1',
              requestedQuantity: '2.0000',
              pricingQuantity: '2.0000',
              effectivePriceListId: '10',
              effectivePriceListCode: 'NEW_YEAR_2026',
              effectiveVersionId: '50',
              currencyId: '1',
              currencyCode: 'EGP',
              baseUnitPrice: '60.0000',
              tierApplied: null,
              finalUnitPrice: '60.0000',
              appliedScope: {
                scopeType: 'COMPANY',
                scopeEntityId: '1',
                specificityRank: 100,
                priority: 1,
              },
              ruleSummary: 'Updated',
            },
          },
        },
      ],
    })

    vi.spyOn(prisma, '$transaction').mockImplementation(async (callback: any) => {
      const mockTx = {
        salesOrderLine: {
          update: vi.fn().mockResolvedValue({}),
        },
        salesOrder: {
          update: vi.fn().mockResolvedValue({
            id: BigInt(100),
            orderNumber: 'SO-001',
            grandTotal: new Decimal('120.0000'),
          }),
        },
      }
      return callback(mockTx)
    })

    const auditSpy = vi.spyOn(PricingAuditService, 'logPriceAudit').mockResolvedValue()

    const result = await SalesRepricingService.repriceSalesOrder({
      salesOrderId: '100',
      reason: 'Applied new 2026 Price List catalogue',
      authorizedByEmployeeId: 'mgr-44',
    })

    expect(result.oldGrandTotal).toBe('100.0000')
    expect(result.newGrandTotal).toBe('120.0000')
    expect(result.totalVariance).toBe('20.0000')
    expect(auditSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        entityType: 'SALES_ORDER',
        action: 'REPRICED',
      })
    )
  })
})
