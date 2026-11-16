/**
 * Precision `decimal.js` refund calculation engine.
 * Preserves historical invoice unit pricing, pro-rated line & order discounts,
 * promotional benefit clawbacks, tax pro-ration, and remaining refundable quantity checks.
 */

import Decimal from 'decimal.js'
import type { Prisma } from '@/generated/prisma/client'
import {
  addAmounts,
  calculateHistoricalReturnLineRefund,
  formatDecimal4,
  subtractAmounts,
} from '@/modules/transactions/utils/currency-math'
import { promotionReturnEvaluatorService } from '@/modules/promotions/services/promotion-return-evaluator.service'

export class RefundOverQuantityError extends Error {
  readonly code = 'OVER_REFUND_QUANTITY'
  readonly status = 422

  constructor(message: string) {
    super(message)
    this.name = 'RefundOverQuantityError'
  }
}

export interface InvoiceLineForCalculation {
  id: bigint
  productId: bigint
  variantId: bigint | null
  inventoryItemId: bigint
  unitId: bigint
  quantity: string | number | { toString(): string }
  returnedQuantity: string | number | { toString(): string }
  unitPrice: string | number | { toString(): string }
  discountAmount: string | number | { toString(): string }
  taxAmount: string | number | { toString(): string }
  lineTotal: string | number | { toString(): string }
}

export interface RequestedRefundLineInput {
  salesItemId?: bigint | null
  salesOrderLineId?: bigint | null
  productId: bigint
  variantId?: bigint | null
  inventoryItemId: bigint
  unitId: bigint
  quantity: string | number
  manualUnitPrice?: string | number | null
  manualTaxAmount?: string | number | null
  manualDiscountAmount?: string | number | null
}

export interface CalculatedRefundLine {
  salesItemId: bigint | null
  salesOrderLineId: bigint | null
  productId: bigint
  variantId: bigint | null
  inventoryItemId: bigint
  unitId: bigint
  quantity: string
  unitPrice: string
  grossSubtotal: string
  discountAmount: string
  promotionClawbackAmount: string
  taxAmount: string
  refundAmount: string
}

export interface CalculatedRefundTotals {
  lines: CalculatedRefundLine[]
  subtotal: string
  discountAmount: string
  promotionClawbackAmount: string
  taxAmount: string
  totalAmount: string
}

export class RefundCalculationService {
  /**
   * Computes authoritative decimal totals for invoice-backed refund lines inside a transaction,
   * validating against remaining unreturned quantities and allocating order-level discounts & promo clawbacks.
   */
  async calculateInvoiceRefund(
    tx: Prisma.TransactionClient,
    params: {
      companyId: bigint
      salesInvoiceId: bigint
      invoiceSubtotal: string | number | { toString(): string }
      invoiceHeaderDiscountAmount: string | number | { toString(): string }
      invoiceGrandTotal: string | number | { toString(): string }
      alreadyRefundedTotal?: string | number | { toString(): string }
      invoiceLines: InvoiceLineForCalculation[]
      requestedLines: RequestedRefundLineInput[]
      giftReturned?: boolean
    },
  ): Promise<CalculatedRefundTotals> {
    const lineById = new Map(params.invoiceLines.map((l) => [l.id.toString(), l]))
    const invoiceSubtotal = new Decimal(params.invoiceSubtotal.toString())
    const headerDiscount = new Decimal(params.invoiceHeaderDiscountAmount.toString())

    let grossSubtotalAccum = '0.0000'
    let discountAccum = '0.0000'
    let taxAccum = '0.0000'
    let grossRefundBeforePromo = '0.0000'

    const baseCalculatedLines: Array<{
      input: RequestedRefundLineInput
      invoiceLine: InvoiceLineForCalculation
      grossLineSubtotal: Decimal
      totalLineDiscount: Decimal
      proRatedTax: Decimal
      baseRefundTotal: Decimal
    }> = []

    for (const reqLine of params.requestedLines) {
      if (!reqLine.salesItemId) {
        throw new RefundOverQuantityError('Invoice-backed refund line must reference salesItemId')
      }
      const invLine = lineById.get(reqLine.salesItemId.toString())
      if (!invLine) {
        throw new RefundOverQuantityError(
          `Sales invoice line ${reqLine.salesItemId.toString()} does not belong to invoice ${params.salesInvoiceId.toString()}`,
        )
      }

      const soldQty = new Decimal(invLine.quantity.toString())
      const alreadyReturnedQty = new Decimal(invLine.returnedQuantity.toString())
      const remainingQty = soldQty.minus(alreadyReturnedQty)
      const requestedQty = new Decimal(reqLine.quantity)

      if (requestedQty.lte(0)) {
        throw new RefundOverQuantityError('Refund line quantity must be greater than zero')
      }
      if (requestedQty.gt(remainingQty)) {
        throw new RefundOverQuantityError(
          `Requested return quantity ${requestedQty.toFixed(4)} exceeds remaining refundable quantity ${remainingQty.toFixed(4)} for invoice line ${invLine.id.toString()}`,
        )
      }

      const hist = calculateHistoricalReturnLineRefund({
        soldQuantity: invLine.quantity.toString(),
        originalUnitPrice: invLine.unitPrice.toString(),
        originalLineDiscount: invLine.discountAmount.toString(),
        originalLineTax: invLine.taxAmount.toString(),
        returnQuantity: requestedQty.toFixed(4),
      })

      const grossLineSubtotal = new Decimal(hist.originalUnitPrice).mul(requestedQty)
      const proRatedLineDiscount = new Decimal(hist.proRatedDiscount)
      const proRatedTax = new Decimal(hist.proRatedTax)

      // Allocate proportional share of invoice header-level discount when present
      let extraOrderDiscount = new Decimal(0)
      if (headerDiscount.gt(0) && invoiceSubtotal.gt(0)) {
        const lineShareRatio = grossLineSubtotal.div(invoiceSubtotal)
        extraOrderDiscount = headerDiscount.mul(lineShareRatio).toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
      }

      const combinedLineDiscount = proRatedLineDiscount.plus(extraOrderDiscount)
      const netBaseLineRefund = Decimal.max(
        new Decimal(0),
        grossLineSubtotal.minus(combinedLineDiscount).plus(proRatedTax),
      )

      grossSubtotalAccum = addAmounts(grossSubtotalAccum, grossLineSubtotal)
      discountAccum = addAmounts(discountAccum, combinedLineDiscount)
      taxAccum = addAmounts(taxAccum, proRatedTax)
      grossRefundBeforePromo = addAmounts(grossRefundBeforePromo, netBaseLineRefund)

      baseCalculatedLines.push({
        input: reqLine,
        invoiceLine: invLine,
        grossLineSubtotal,
        totalLineDiscount: combinedLineDiscount,
        proRatedTax,
        baseRefundTotal: netBaseLineRefund,
      })
    }

    // Evaluate promotion / bundle / BOGO / gift clawback using existing PromotionReturnEvaluatorService
    let totalPromoClawback = new Decimal(0)
    try {
      const promoEval = await promotionReturnEvaluatorService.evaluateReturnForInvoiceInTx(tx, {
        companyId: params.companyId.toString(),
        salesInvoiceId: params.salesInvoiceId.toString(),
        originalInvoiceGrandTotal: params.invoiceGrandTotal.toString(),
        alreadyRefundedTotal: params.alreadyRefundedTotal?.toString(),
        grossReturnRefundTotal: grossRefundBeforePromo,
        returnedLines: baseCalculatedLines.map((l) => ({
          salesInvoiceLineId: l.invoiceLine.id.toString(),
          inventoryItemId: l.invoiceLine.inventoryItemId.toString(),
          returnQuantity: new Decimal(l.input.quantity).toFixed(4),
          soldQuantity: new Decimal(l.invoiceLine.quantity.toString()).toFixed(4),
          unitPrice: l.invoiceLine.unitPrice.toString(),
        })),
        invoiceLinesSnapshot: params.invoiceLines.map((l) => ({
          id: l.id.toString(),
          inventoryItemId: l.inventoryItemId.toString(),
          quantity: l.quantity.toString(),
          unitPrice: l.unitPrice.toString(),
        })),
        giftReturned: params.giftReturned,
      })
      const legacyClawback = (promoEval as { clawbackAmount?: string }).clawbackAmount
      totalPromoClawback =
        promoEval.totalDiscountClawback !== undefined || promoEval.totalGiftDeduction !== undefined
          ? new Decimal(promoEval.totalDiscountClawback || '0').plus(
              new Decimal(promoEval.totalGiftDeduction || '0'),
            )
          : new Decimal(legacyClawback || '0')
    } catch {
      // Fallback safely to zero clawback when an invoice has no promotion usages or outside promo scope
      totalPromoClawback = new Decimal(0)
    }

    // Proportionally distribute promotional clawback across lines without rounding drift
    const grossRefundTotalDec = new Decimal(grossRefundBeforePromo)
    const clampedClawback = Decimal.min(totalPromoClawback, grossRefundTotalDec)

    let remainingClawback = clampedClawback
    const calculatedLines: CalculatedRefundLine[] = baseCalculatedLines.map((line, index) => {
      const isLast = index === baseCalculatedLines.length - 1
      let lineClawback = new Decimal(0)
      if (clampedClawback.gt(0) && grossRefundTotalDec.gt(0)) {
        lineClawback = isLast
          ? remainingClawback
          : clampedClawback
              .mul(line.baseRefundTotal.div(grossRefundTotalDec))
              .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
        remainingClawback = Decimal.max(new Decimal(0), remainingClawback.minus(lineClawback))
      }

      const finalLineRefund = Decimal.max(
        new Decimal(0),
        line.baseRefundTotal.minus(lineClawback),
      )

      return {
        salesItemId: line.invoiceLine.id,
        salesOrderLineId: line.input.salesOrderLineId ?? null,
        productId: line.invoiceLine.productId,
        variantId: line.invoiceLine.variantId,
        inventoryItemId: line.invoiceLine.inventoryItemId,
        unitId: line.invoiceLine.unitId,
        quantity: new Decimal(line.input.quantity).toFixed(4),
        unitPrice: formatDecimal4(line.invoiceLine.unitPrice.toString()),
        grossSubtotal: formatDecimal4(line.grossLineSubtotal),
        discountAmount: formatDecimal4(line.totalLineDiscount),
        promotionClawbackAmount: formatDecimal4(lineClawback),
        taxAmount: formatDecimal4(line.proRatedTax),
        refundAmount: formatDecimal4(finalLineRefund),
      }
    })

    const headerNetTotal = subtractAmounts(grossRefundBeforePromo, clampedClawback)

    return {
      lines: calculatedLines,
      subtotal: formatDecimal4(grossSubtotalAccum),
      discountAmount: formatDecimal4(discountAccum),
      promotionClawbackAmount: formatDecimal4(clampedClawback),
      taxAmount: formatDecimal4(taxAccum),
      totalAmount: formatDecimal4(headerNetTotal),
    }
  }

  /**
   * Computes totals for manual / without-invoice / service goodwill refund lines.
   */
  calculateManualLines(lines: RequestedRefundLineInput[]): CalculatedRefundTotals {
    let subtotalAccum = new Decimal(0)
    let discountAccum = new Decimal(0)
    let taxAccum = new Decimal(0)
    let totalAccum = new Decimal(0)

    const calculatedLines: CalculatedRefundLine[] = lines.map((line) => {
      const qty = new Decimal(line.quantity)
      if (qty.lte(0)) {
        throw new RefundOverQuantityError('Refund line quantity must be greater than zero')
      }
      const unitPrice = new Decimal(line.manualUnitPrice ?? 0)
      const discount = new Decimal(line.manualDiscountAmount ?? 0)
      const tax = new Decimal(line.manualTaxAmount ?? 0)
      const lineGross = qty.mul(unitPrice)
      const lineTotal = Decimal.max(new Decimal(0), lineGross.minus(discount).plus(tax))

      subtotalAccum = subtotalAccum.plus(lineGross)
      discountAccum = discountAccum.plus(discount)
      taxAccum = taxAccum.plus(tax)
      totalAccum = totalAccum.plus(lineTotal)

      return {
        salesItemId: line.salesItemId ?? null,
        salesOrderLineId: line.salesOrderLineId ?? null,
        productId: line.productId,
        variantId: line.variantId ?? null,
        inventoryItemId: line.inventoryItemId,
        unitId: line.unitId,
        quantity: qty.toFixed(4),
        unitPrice: formatDecimal4(unitPrice),
        grossSubtotal: formatDecimal4(lineGross),
        discountAmount: formatDecimal4(discount),
        promotionClawbackAmount: '0.0000',
        taxAmount: formatDecimal4(tax),
        refundAmount: formatDecimal4(lineTotal),
      }
    })

    return {
      lines: calculatedLines,
      subtotal: formatDecimal4(subtotalAccum),
      discountAmount: formatDecimal4(discountAccum),
      promotionClawbackAmount: '0.0000',
      taxAmount: formatDecimal4(taxAccum),
      totalAmount: formatDecimal4(totalAccum),
    }
  }
}

export const refundCalculationService = new RefundCalculationService()
