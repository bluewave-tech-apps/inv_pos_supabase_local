import type { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/db/prisma'
import { Decimal, toDecimal } from '@/lib/math/decimal'
import { LockedTaxSnapshotError } from '../types/tax.errors'
import type {
  PersistTaxSnapshotsInput,
  RefundTaxReversalComponent,
  RefundTaxReversalInput,
  RefundTaxReversalResult,
  TaxCalculationLineResult,
  TaxCalculationMethod,
  TaxCalculationResult,
  TaxEventBreakdownPayload,
  TaxPricingMode,
} from '../types/tax.types'
import { formatDecimal4, ZERO } from '../utils/tax-math'
import type { PrismaTx } from './tax-audit.service'

export class TaxSnapshotService {
  /**
   * Persists normalized `transaction_line_taxes` rows and JSONB line snapshots
   * for Sales Orders, Sales Invoices, or POS Invoices.
   */
  static async persistSnapshots(tx: PrismaTx, input: PersistTaxSnapshotsInput): Promise<void> {
    const companyId = BigInt(input.companyId)
    const rowsToCreate: Prisma.TransactionLineTaxCreateManyInput[] = []

    for (const lineEntry of input.lines) {
      const { salesOrderLineId, salesInvoiceLineId, lineResult } = lineEntry

      if (salesOrderLineId) {
        const orderLineId = BigInt(salesOrderLineId)
        const existingLocked = await tx.transactionLineTax.findFirst({
          where: { salesOrderLineId: orderLineId, isLocked: true },
          select: { id: true },
        })
        if (existingLocked) {
          throw new LockedTaxSnapshotError(
            `Sales order line ${salesOrderLineId} tax snapshot is locked`,
          )
        }
        await tx.transactionLineTax.deleteMany({
          where: { salesOrderLineId: orderLineId, isLocked: false },
        })

        await tx.salesOrderLine.update({
          where: { id: orderLineId },
          data: {
            taxableAmount: lineResult.taxableAmount,
            taxAmount: lineResult.taxAmount,
            taxRate: Number(lineResult.effectiveTaxRatePercent).toFixed(2),
            taxInclusive: lineResult.pricingMode === 'INCLUSIVE',
            taxCalculationVersion: input.calculationVersion,
            taxSnapshot: lineResult as unknown as Prisma.InputJsonValue,
          },
        })
      }

      if (salesInvoiceLineId) {
        const invoiceLineId = BigInt(salesInvoiceLineId)
        const existingLocked = await tx.transactionLineTax.findFirst({
          where: { salesInvoiceLineId: invoiceLineId, isLocked: true },
          select: { id: true },
        })
        if (existingLocked) {
          throw new LockedTaxSnapshotError(
            `Sales invoice line ${salesInvoiceLineId} tax snapshot is locked`,
          )
        }
        await tx.transactionLineTax.deleteMany({
          where: { salesInvoiceLineId: invoiceLineId, isLocked: false },
        })

        await tx.salesInvoiceLine.update({
          where: { id: invoiceLineId },
          data: {
            taxableAmount: lineResult.taxableAmount,
            taxAmount: lineResult.taxAmount,
            taxInclusive: lineResult.pricingMode === 'INCLUSIVE',
            taxRateEffective: lineResult.effectiveTaxRatePercent,
            taxCalculationVersion: input.calculationVersion,
            taxSnapshot: lineResult as unknown as Prisma.InputJsonValue,
          },
        })
      }

      for (const comp of lineResult.taxes) {
        rowsToCreate.push({
          companyId,
          documentType: input.documentType,
          salesOrderLineId: salesOrderLineId ? BigInt(salesOrderLineId) : null,
          salesInvoiceLineId: salesInvoiceLineId ? BigInt(salesInvoiceLineId) : null,
          taxId: comp.taxId && comp.taxId !== '0' ? BigInt(comp.taxId) : null,
          taxRateId: comp.taxRateId ? BigInt(comp.taxRateId) : null,
          taxGroupId: comp.taxGroupId ?? null,
          taxRuleId: comp.taxRuleId ?? null,
          taxExemptionId: comp.taxExemptionId ?? null,
          taxCode: comp.taxCode,
          taxName: comp.taxName,
          taxTypeCode: comp.taxTypeCode,
          appliedRate: comp.appliedRate,
          fixedAmount: comp.fixedAmount ?? null,
          calculationMethod: comp.calculationMethod,
          isCompound: comp.isCompound,
          calculationSequence: comp.calculationSequence,
          pricingMode: comp.pricingMode,
          currencyCode: input.currencyCode,
          taxableAmount: comp.taxableAmount,
          taxAmount: comp.taxAmount,
          exemptedAmount: comp.exemptedAmount,
          isExempt: comp.isExempt,
          isReversal: false,
          calculationVersion: input.calculationVersion,
          isLocked: input.lockSnapshots,
        })
      }
    }

    if (rowsToCreate.length > 0) {
      await tx.transactionLineTax.createMany({ data: rowsToCreate })
    }
  }

  static async lockSnapshots(
    tx: PrismaTx,
    selector: { salesOrderLineIds?: bigint[]; salesInvoiceLineIds?: bigint[] },
  ): Promise<void> {
    if (selector.salesOrderLineIds?.length) {
      await tx.transactionLineTax.updateMany({
        where: { salesOrderLineId: { in: selector.salesOrderLineIds }, isLocked: false },
        data: { isLocked: true },
      })
    }
    if (selector.salesInvoiceLineIds?.length) {
      await tx.transactionLineTax.updateMany({
        where: { salesInvoiceLineId: { in: selector.salesInvoiceLineIds }, isLocked: false },
        data: { isLocked: true },
      })
    }
  }

  /**
   * Computes snapshot-based proportional tax reversal for full or partial refunds.
   * Ensures cumulative multi-step partial returns sum to 100% of original collected tax
   * and prevents tax-inclusive double-counting.
   */
  static async calculateRefundTaxReversal(
    tx: PrismaTx,
    input: RefundTaxReversalInput,
  ): Promise<RefundTaxReversalResult | null> {
    const companyId = BigInt(input.companyId)
    const invoiceLineId = BigInt(input.salesInvoiceLineId)
    const soldQty = toDecimal(input.originalSoldQuantity)
    const retQty = toDecimal(input.returnQuantity)

    if (soldQty.lte(0) || retQty.lte(0)) {
      return null
    }

    const originalSnapshots = await tx.transactionLineTax.findMany({
      where: {
        companyId,
        salesInvoiceLineId: invoiceLineId,
        isReversal: false,
      },
      orderBy: [{ calculationSequence: 'asc' }, { createdAt: 'asc' }],
    })

    if (originalSnapshots.length === 0) {
      return null
    }

    const snapshotIds = originalSnapshots.map((s) => s.id)
    const priorReversals = await tx.transactionLineTax.findMany({
      where: {
        companyId,
        sourceTransactionLineTaxId: { in: snapshotIds },
        isReversal: true,
      },
      select: {
        sourceTransactionLineTaxId: true,
        taxableAmount: true,
        taxAmount: true,
      },
    })

    const invLine = await tx.salesInvoiceLine.findUnique({
      where: { id: invoiceLineId },
      select: { returnedQuantity: true, taxInclusive: true },
    })

    const alreadyReturnedQty = invLine ? toDecimal(invLine.returnedQuantity.toString()) : ZERO
    const remainingQty = Decimal.max(ZERO, soldQty.minus(alreadyReturnedQty))
    const isFinalRemainingReturn = retQty.gte(remainingQty) && remainingQty.gt(0)
    const ratio = retQty.dividedBy(soldQty)

    const reversedTaxableBySrc = new Map<string, Decimal>()
    const reversedTaxBySrc = new Map<string, Decimal>()
    for (const rev of priorReversals) {
      if (!rev.sourceTransactionLineTaxId) continue
      const k = rev.sourceTransactionLineTaxId
      reversedTaxableBySrc.set(
        k,
        (reversedTaxableBySrc.get(k) ?? ZERO).plus(toDecimal(rev.taxableAmount.toString()).abs()),
      )
      reversedTaxBySrc.set(
        k,
        (reversedTaxBySrc.get(k) ?? ZERO).plus(toDecimal(rev.taxAmount.toString()).abs()),
      )
    }

    const components: RefundTaxReversalComponent[] = []
    let totalReversedTaxable = ZERO
    let totalReversedTax = ZERO

    for (const orig of originalSnapshots) {
      const origTaxable = toDecimal(orig.taxableAmount.toString())
      const origTax = toDecimal(orig.taxAmount.toString())
      const prevRevTaxable = reversedTaxableBySrc.get(orig.id) ?? ZERO
      const prevRevTax = reversedTaxBySrc.get(orig.id) ?? ZERO

      const remTaxable = Decimal.max(ZERO, origTaxable.minus(prevRevTaxable))
      const remTax = Decimal.max(ZERO, origTax.minus(prevRevTax))

      const revTaxable = isFinalRemainingReturn
        ? remTaxable
        : Decimal.min(
            remTaxable,
            origTaxable.times(ratio).toDecimalPlaces(4, Decimal.ROUND_HALF_UP),
          )
      const revTax = isFinalRemainingReturn
        ? remTax
        : Decimal.min(remTax, origTax.times(ratio).toDecimalPlaces(4, Decimal.ROUND_HALF_UP))

      totalReversedTaxable = remTaxable.gt(0) ? revTaxable : totalReversedTaxable
      totalReversedTax = totalReversedTax.plus(revTax)

      components.push({
        sourceSnapshotId: orig.id,
        taxId: orig.taxId ? orig.taxId.toString() : null,
        taxCode: orig.taxCode,
        taxName: orig.taxName,
        taxTypeCode: orig.taxTypeCode,
        appliedRate: orig.appliedRate.toString(),
        calculationMethod: orig.calculationMethod as TaxCalculationMethod,
        isCompound: orig.isCompound,
        calculationSequence: orig.calculationSequence,
        pricingMode: orig.pricingMode as TaxPricingMode,
        reversedTaxableAmount: formatDecimal4(revTaxable),
        reversedTaxAmount: formatDecimal4(revTax),
      })
    }

    const firstPricingMode =
      (originalSnapshots[0]?.pricingMode as TaxPricingMode) ??
      (invLine?.taxInclusive ? 'INCLUSIVE' : 'EXCLUSIVE')

    // For multi-tax lines, all non-compound components share the same line taxableAmount;
    // take the first component's reversedTaxableAmount as the line's reversed taxable base.
    const lineReversedTaxable =
      components[0]?.reversedTaxableAmount ?? formatDecimal4(totalReversedTaxable)

    return {
      salesInvoiceLineId: input.salesInvoiceLineId,
      pricingMode: firstPricingMode,
      totalReversedTaxableAmount: lineReversedTaxable,
      totalReversedTaxAmount: formatDecimal4(totalReversedTax),
      components,
    }
  }

  static async persistRefundReversalSnapshots(
    tx: PrismaTx,
    params: {
      companyId: string
      documentType: 'SALES_RETURN' | 'REFUND'
      currencyCode: string
      salesReturnLineId?: string | null
      refundItemId?: string | null
      reversal: RefundTaxReversalResult
    },
  ): Promise<void> {
    const companyId = BigInt(params.companyId)
    if (params.reversal.components.length === 0) return

    const snapshotJson = params.reversal as unknown as Prisma.InputJsonValue

    if (params.salesReturnLineId) {
      await tx.salesReturnLine.update({
        where: { id: BigInt(params.salesReturnLineId) },
        data: { taxSnapshot: snapshotJson },
      })
    }
    if (params.refundItemId) {
      await tx.refundItem.update({
        where: { id: BigInt(params.refundItemId) },
        data: { taxSnapshot: snapshotJson },
      })
    }

    await tx.transactionLineTax.createMany({
      data: params.reversal.components.map((comp) => ({
        companyId,
        documentType: params.documentType,
        salesReturnLineId: params.salesReturnLineId ? BigInt(params.salesReturnLineId) : null,
        refundItemId: params.refundItemId ? BigInt(params.refundItemId) : null,
        sourceTransactionLineTaxId: comp.sourceSnapshotId,
        taxId: comp.taxId && comp.taxId !== '0' ? BigInt(comp.taxId) : null,
        taxCode: comp.taxCode,
        taxName: comp.taxName,
        taxTypeCode: comp.taxTypeCode,
        appliedRate: comp.appliedRate,
        calculationMethod: comp.calculationMethod,
        isCompound: comp.isCompound,
        calculationSequence: comp.calculationSequence,
        pricingMode: comp.pricingMode,
        currencyCode: params.currencyCode,
        taxableAmount: formatDecimal4(toDecimal(comp.reversedTaxableAmount).negated()),
        taxAmount: formatDecimal4(toDecimal(comp.reversedTaxAmount).negated()),
        exemptedAmount: '0.0000',
        isExempt: false,
        isReversal: true,
        calculationVersion: '1.0',
        isLocked: true,
      })),
    })
  }

  static buildTaxEventBreakdownPayload(
    result: TaxCalculationResult,
    isReversal = false,
  ): TaxEventBreakdownPayload {
    return {
      calculationVersion: result.calculationVersion,
      currencyCode: result.currencyCode,
      totalTaxAmount: result.taxTotal,
      totalExemptedAmount: result.exemptedTaxTotal,
      isReversal,
      components: result.taxSummary.map((s) => ({
        taxId: s.taxId,
        taxCode: s.taxCode,
        taxName: s.taxName,
        taxableAmount: s.taxableAmount,
        taxAmount: s.taxAmount,
      })),
    }
  }
}

export async function getLineTaxSnapshots(salesInvoiceLineId: bigint) {
  return prisma.transactionLineTax.findMany({
    where: { salesInvoiceLineId },
    orderBy: [{ isReversal: 'asc' }, { calculationSequence: 'asc' }],
  })
}

export type { TaxCalculationLineResult }
