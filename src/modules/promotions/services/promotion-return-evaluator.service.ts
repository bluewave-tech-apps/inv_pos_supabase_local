import Decimal from 'decimal.js'
import { stageEventInOutbox } from '@/lib/events/outbox'
import type { PromotionReturnPolicy } from '../types/promotions.types'
import { toPromoDecimal } from '../utils/promotion-math'
import { promotionSettingsService } from './promotion-settings.service'

export interface ReturnEvaluationLineInput {
  salesInvoiceLineId: string
  inventoryItemId: string
  returnQuantity: string
  soldQuantity: string
  unitPrice: string
  isGiftLine?: boolean
}

export interface EvaluatedPromotionAdjustment {
  promotionApplicationId: string
  promotionId: string
  appliedPolicy: PromotionReturnPolicy
  originalDiscountAmount: string
  alreadyClawedBackAmount: string
  discountClawbackAmount: string
  giftReturned: boolean
  giftDeductionAmount: string
  netRefundAdjustment: string
  notes: string
}

export interface ReturnPromotionEvaluationSummary {
  originalRefundSubtotal: string
  totalDiscountClawback: string
  totalGiftDeduction: string
  adjustedRefundTotal: string
  adjustments: EvaluatedPromotionAdjustment[]
}

export class PromotionReturnEvaluatorService {
  /**
   * Evaluates return refund adjustments strictly against historical promotion_applications
   * snapshots (never querying live or expired mutable promotion definitions).
   */
  async evaluateReturnForInvoiceInTx(
    tx: any,
    params: {
      companyId: string
      salesInvoiceId: string
      originalInvoiceGrandTotal: string | number
      alreadyRefundedTotal?: string | number
      grossReturnRefundTotal: string | number
      returnedLines: ReturnEvaluationLineInput[]
      invoiceLinesSnapshot: Array<{
        id: string
        inventoryItemId: string
        quantity: string
        unitPrice: string
        isGiftLine?: boolean
      }>
      policyOverride?: PromotionReturnPolicy
      giftReturned?: boolean
      giftFallbackValue?: string | number
    }
  ): Promise<ReturnPromotionEvaluationSummary> {
    const settings = await promotionSettingsService.getSettings(params.companyId)
    const grossRefundDec = toPromoDecimal(params.grossReturnRefundTotal)

    const applications: any[] =
      (await tx.promotionApplication?.findMany?.({
        where: {
          companyId: BigInt(params.companyId),
          salesInvoiceId: BigInt(params.salesInvoiceId),
        },
        include: {
          lines: true,
          promotion: { select: { id: true, code: true, returnPolicy: true } },
          returnAdjustments: true,
        },
      })) ?? []

    if (applications.length === 0) {
      this.assertNoOverRefund({
        adjustedRefundTotal: grossRefundDec,
        originalInvoiceGrandTotal: params.originalInvoiceGrandTotal,
        alreadyRefundedTotal: params.alreadyRefundedTotal ?? '0',
      })
      return {
        originalRefundSubtotal: grossRefundDec.toDecimalPlaces(4).toFixed(4),
        totalDiscountClawback: '0.0000',
        totalGiftDeduction: '0.0000',
        adjustedRefundTotal: grossRefundDec.toDecimalPlaces(4).toFixed(4),
        adjustments: [],
      }
    }

    const returnedQtyByLine = new Map<string, Decimal>()
    let returnedGiftLinePresent = false
    for (const rl of params.returnedLines) {
      returnedQtyByLine.set(rl.salesInvoiceLineId, toPromoDecimal(rl.returnQuantity))
      if (rl.isGiftLine) {
        returnedGiftLinePresent = true
      }
    }
    const effectiveGiftReturned = Boolean(params.giftReturned || returnedGiftLinePresent)

    // Remaining kept subtotal after deducting returned items
    let remainingKeptSubtotal = new Decimal(0)
    for (const il of params.invoiceLinesSnapshot) {
      if (il.isGiftLine) continue
      const sold = toPromoDecimal(il.quantity)
      const retNow = returnedQtyByLine.get(il.id) ?? new Decimal(0)
      const keptQty = Decimal.max(0, sold.minus(retNow))
      remainingKeptSubtotal = remainingKeptSubtotal.plus(keptQty.mul(toPromoDecimal(il.unitPrice)))
    }

    let totalClawback = new Decimal(0)
    let totalGiftDeduction = new Decimal(0)
    const adjustments: EvaluatedPromotionAdjustment[] = []

    for (const app of applications) {
      const policy: PromotionReturnPolicy =
        params.policyOverride ??
        app.promotion?.returnPolicy ??
        (settings.defaultReturnPolicy as PromotionReturnPolicy) ??
        'RECALCULATE_ELIGIBILITY'

      const origDiscDec = toPromoDecimal(app.discountAmount ?? '0')
      const alreadyClawedDec = (app.returnAdjustments ?? []).reduce(
        (acc: Decimal, adj: any) => acc.plus(toPromoDecimal(adj.discountClawbackAmount ?? '0')),
        new Decimal(0)
      )

      // Discount already netted out proportionally from the returned invoice lines themselves
      let proRatedAlreadyNettedOnReturnedLines = new Decimal(0)
      for (const appLine of app.lines ?? []) {
        if (appLine.isGiftLine || !appLine.salesInvoiceLineId) continue
        const lineRetQty = returnedQtyByLine.get(String(appLine.salesInvoiceLineId))
        if (lineRetQty && lineRetQty.gt(0)) {
          const origQty = toPromoDecimal(appLine.quantity)
          if (origQty.gt(0)) {
            const alloc = toPromoDecimal(appLine.discountAllocated ?? '0')
            proRatedAlreadyNettedOnReturnedLines = proRatedAlreadyNettedOnReturnedLines.plus(
              alloc.mul(lineRetQty).div(origQty)
            )
          }
        }
      }

      const maxRemainingClawback = Decimal.max(
        0,
        origDiscDec.minus(alreadyClawedDec).minus(proRatedAlreadyNettedOnReturnedLines)
      )

      const hasGiftLines =
        (app.lines ?? []).some((l: any) => Boolean(l.isGiftLine)) ||
        Boolean(app.snapshotJson?.giftLines?.length)
      const snapshotGiftValue = toPromoDecimal(app.giftValueAmount ?? '0')
      const fallbackGiftValue = toPromoDecimal(params.giftFallbackValue ?? '0')
      const effectiveGiftValue = snapshotGiftValue.gt(0) ? snapshotGiftValue : fallbackGiftValue

      let clawbackDec = new Decimal(0)
      let giftDeductDec = new Decimal(0)
      let notes = ''

      switch (policy) {
        case 'RETURN_ALL': {
          if (hasGiftLines && !effectiveGiftReturned) {
            throw new Error(
              `Promotional gift for promotion ${app.promotion?.code ?? app.promotionId} must be returned under RETURN_ALL policy.`
            )
          }
          clawbackDec = maxRemainingClawback
          notes = 'Full promotional benefit reversed under RETURN_ALL policy'
          break
        }
        case 'RECALCULATE_ELIGIBILITY': {
          const minThreshold = toPromoDecimal(
            app.snapshotJson?.minSpendThreshold ??
              app.snapshotJson?.thresholdAmount ??
              0
          )
          const stillEligible =
            minThreshold.lte(0)
              ? remainingKeptSubtotal.gt(0)
              : remainingKeptSubtotal.gte(minThreshold)

          if (!stillEligible) {
            clawbackDec = maxRemainingClawback
            notes = `Remaining subtotal ${remainingKeptSubtotal.toFixed(2)} dropped below historical threshold ${minThreshold.toFixed(2)}`
          } else {
            clawbackDec = new Decimal(0)
            notes = 'Remaining items still meet historical promotion eligibility'
          }
          break
        }
        case 'KEEP_GIFT': {
          giftDeductDec = new Decimal(0)
          clawbackDec = new Decimal(0)
          notes = 'Customer permitted to retain promotional gift under KEEP_GIFT policy'
          break
        }
        case 'DEDUCT_GIFT_VALUE': {
          if (hasGiftLines && !effectiveGiftReturned && effectiveGiftValue.gt(0)) {
            const alreadyDeductedGift = (app.returnAdjustments ?? []).reduce(
              (acc: Decimal, adj: any) => acc.plus(toPromoDecimal(adj.giftDeductionAmount ?? '0')),
              new Decimal(0)
            )
            giftDeductDec = Decimal.max(0, effectiveGiftValue.minus(alreadyDeductedGift))
            notes = `Deducted unreturned gift value (${giftDeductDec.toFixed(2)}) under DEDUCT_GIFT_VALUE policy`
          } else {
            notes = 'Gift returned or zero value; no gift deduction needed'
          }
          break
        }
      }

      const netAdj = Decimal.max(0, clawbackDec.plus(giftDeductDec))
      totalClawback = totalClawback.plus(clawbackDec)
      totalGiftDeduction = totalGiftDeduction.plus(giftDeductDec)

      adjustments.push({
        promotionApplicationId: String(app.id),
        promotionId: String(app.promotionId),
        appliedPolicy: policy,
        originalDiscountAmount: origDiscDec.toDecimalPlaces(4).toFixed(4),
        alreadyClawedBackAmount: alreadyClawedDec.toDecimalPlaces(4).toFixed(4),
        discountClawbackAmount: clawbackDec.toDecimalPlaces(4).toFixed(4),
        giftReturned: effectiveGiftReturned,
        giftDeductionAmount: giftDeductDec.toDecimalPlaces(4).toFixed(4),
        netRefundAdjustment: netAdj.toDecimalPlaces(4).toFixed(4),
        notes,
      })
    }

    const totalAdjustment = totalClawback.plus(totalGiftDeduction)
    const adjustedRefundDec = Decimal.max(0, grossRefundDec.minus(totalAdjustment))

    this.assertNoOverRefund({
      adjustedRefundTotal: adjustedRefundDec,
      originalInvoiceGrandTotal: params.originalInvoiceGrandTotal,
      alreadyRefundedTotal: params.alreadyRefundedTotal ?? '0',
    })

    return {
      originalRefundSubtotal: grossRefundDec.toDecimalPlaces(4).toFixed(4),
      totalDiscountClawback: totalClawback.toDecimalPlaces(4).toFixed(4),
      totalGiftDeduction: totalGiftDeduction.toDecimalPlaces(4).toFixed(4),
      adjustedRefundTotal: adjustedRefundDec.toDecimalPlaces(4).toFixed(4),
      adjustments,
    }
  }

  private assertNoOverRefund(params: {
    adjustedRefundTotal: Decimal
    originalInvoiceGrandTotal: string | number
    alreadyRefundedTotal: string | number
  }) {
    const maxAllowed = Decimal.max(
      0,
      toPromoDecimal(params.originalInvoiceGrandTotal).minus(
        toPromoDecimal(params.alreadyRefundedTotal)
      )
    )
    if (params.adjustedRefundTotal.gt(maxAllowed.plus('0.01'))) {
      throw new Error(
        `Over-refund blocked: calculated refund ${params.adjustedRefundTotal.toFixed(4)} exceeds remaining refundable invoice cap ${maxAllowed.toFixed(4)}.`
      )
    }
  }

  async persistReturnAdjustmentsInTx(
    tx: any,
    params: {
      companyId: string
      salesReturnId: string
      processedByEmployeeId?: string | null
      summary: ReturnPromotionEvaluationSummary
    }
  ) {
    const created: any[] = []
    for (const adj of params.summary.adjustments) {
      const row = await tx.promotionReturnAdjustment.create({
        data: {
          companyId: BigInt(params.companyId),
          salesReturnId: BigInt(params.salesReturnId),
          promotionApplicationId: BigInt(adj.promotionApplicationId),
          promotionId: BigInt(adj.promotionId),
          appliedPolicy: adj.appliedPolicy as any,
          originalDiscountAmount: adj.originalDiscountAmount,
          discountClawbackAmount: adj.discountClawbackAmount,
          giftReturned: adj.giftReturned,
          giftDeductionAmount: adj.giftDeductionAmount,
          netRefundAdjustment: adj.netRefundAdjustment,
          processedByEmployeeId: params.processedByEmployeeId
            ? BigInt(params.processedByEmployeeId)
            : null,
          notes: adj.notes,
        },
      })
      created.push(row)
    }

    if (params.summary.adjustments.length > 0) {
      await stageEventInOutbox(
        {
          eventType: 'promotion.returned',
          aggregateType: 'SalesReturn',
          aggregateId: params.salesReturnId,
          payload: {
            companyId: params.companyId,
            salesReturnId: params.salesReturnId,
            totalDiscountClawback: params.summary.totalDiscountClawback,
            totalGiftDeduction: params.summary.totalGiftDeduction,
            adjustedRefundTotal: params.summary.adjustedRefundTotal,
          },
        },
        tx
      )
    }

    return created
  }
}

export const promotionReturnEvaluatorService = new PromotionReturnEvaluatorService()

