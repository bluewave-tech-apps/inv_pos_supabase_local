/**
 * Unit Tests: Refund Calculation Service (T020)
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import Decimal from 'decimal.js'
import {
  RefundCalculationService,
  RefundOverQuantityError,
} from '@/modules/refunds/services/refund-calculation.service'
import { promotionReturnEvaluatorService } from '@/modules/promotions/services/promotion-return-evaluator.service'

describe('RefundCalculationService', () => {
  const service = new RefundCalculationService()
  const mockTx = {} as never

  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('uses historical invoice unit price, pro-rated discount, and tax regardless of current catalog price', async () => {
    vi.spyOn(promotionReturnEvaluatorService, 'evaluateReturnForInvoiceInTx').mockResolvedValue({
      clawbackAmount: '0.0000',
      revisedPromotions: [],
      details: [],
    } as never)

    const result = await service.calculateInvoiceRefund(mockTx, {
      companyId: 1n,
      salesInvoiceId: 100n,
      invoiceSubtotal: '400.0000',
      invoiceHeaderDiscountAmount: '0.0000',
      invoiceGrandTotal: '408.0000',
      invoiceLines: [
        {
          id: 1n,
          productId: 10n,
          variantId: 20n,
          inventoryItemId: 30n,
          unitId: 1n,
          quantity: '4.0000',
          returnedQuantity: '0.0000',
          unitPrice: '100.0000', // Historical snapshot price
          discountAmount: '40.0000', // 10 per unit
          taxAmount: '48.0000', // 12 per unit
          lineTotal: '408.0000',
        },
      ],
      requestedLines: [
        {
          salesItemId: 1n,
          productId: 10n,
          variantId: 20n,
          inventoryItemId: 30n,
          unitId: 1n,
          quantity: '2.0000',
        },
      ],
    })

    expect(result.subtotal).toBe('200.0000')
    expect(result.discountAmount).toBe('20.0000')
    expect(result.taxAmount).toBe('24.0000')
    expect(result.promotionClawbackAmount).toBe('0.0000')
    expect(result.totalAmount).toBe('204.0000')
    expect(result.lines[0].unitPrice).toBe('100.0000')
    expect(result.lines[0].refundAmount).toBe('204.0000')
  })

  it('allocates header-level order discounts and promotion clawbacks proportionally without rounding drift', async () => {
    vi.spyOn(promotionReturnEvaluatorService, 'evaluateReturnForInvoiceInTx').mockResolvedValue({
      clawbackAmount: '30.0000',
      revisedPromotions: [],
      details: [],
    } as never)

    const result = await service.calculateInvoiceRefund(mockTx, {
      companyId: 1n,
      salesInvoiceId: 101n,
      invoiceSubtotal: '300.0000',
      invoiceHeaderDiscountAmount: '30.0000', // 10% invoice-wide discount
      invoiceGrandTotal: '270.0000',
      invoiceLines: [
        {
          id: 11n,
          productId: 10n,
          variantId: 20n,
          inventoryItemId: 30n,
          unitId: 1n,
          quantity: '1.0000',
          returnedQuantity: '0.0000',
          unitPrice: '100.0000',
          discountAmount: '0.0000',
          taxAmount: '0.0000',
          lineTotal: '100.0000',
        },
        {
          id: 12n,
          productId: 11n,
          variantId: 21n,
          inventoryItemId: 31n,
          unitId: 1n,
          quantity: '1.0000',
          returnedQuantity: '0.0000',
          unitPrice: '200.0000',
          discountAmount: '0.0000',
          taxAmount: '0.0000',
          lineTotal: '200.0000',
        },
      ],
      requestedLines: [
        {
          salesItemId: 11n,
          productId: 10n,
          variantId: 20n,
          inventoryItemId: 30n,
          unitId: 1n,
          quantity: '1.0000',
        },
        {
          salesItemId: 12n,
          productId: 11n,
          variantId: 21n,
          inventoryItemId: 31n,
          unitId: 1n,
          quantity: '1.0000',
        },
      ],
    })

    expect(result.subtotal).toBe('300.0000')
    expect(result.discountAmount).toBe('30.0000')
    expect(result.promotionClawbackAmount).toBe('30.0000')
    expect(result.totalAmount).toBe('240.0000')

    const lineSum = result.lines
      .reduce((acc, l) => acc.plus(new Decimal(l.refundAmount)), new Decimal(0))
      .toFixed(4)
    expect(lineSum).toBe(result.totalAmount)
  })

  it('throws RefundOverQuantityError when requested quantity exceeds remaining unreturned quantity', async () => {
    await expect(
      service.calculateInvoiceRefund(mockTx, {
        companyId: 1n,
        salesInvoiceId: 102n,
        invoiceSubtotal: '200.0000',
        invoiceHeaderDiscountAmount: '0.0000',
        invoiceGrandTotal: '200.0000',
        invoiceLines: [
          {
            id: 21n,
            productId: 10n,
            variantId: 20n,
            inventoryItemId: 30n,
            unitId: 1n,
            quantity: '2.0000',
            returnedQuantity: '1.5000', // Only 0.5000 left!
            unitPrice: '100.0000',
            discountAmount: '0.0000',
            taxAmount: '0.0000',
            lineTotal: '200.0000',
          },
        ],
        requestedLines: [
          {
            salesItemId: 21n,
            productId: 10n,
            variantId: 20n,
            inventoryItemId: 30n,
            unitId: 1n,
            quantity: '1.0000',
          },
        ],
      }),
    ).rejects.toThrow(RefundOverQuantityError)
  })
})
