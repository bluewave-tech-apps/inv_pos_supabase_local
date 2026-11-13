import Decimal from 'decimal.js'
import { stageEventInOutbox } from '@/lib/events/outbox'
import type { PromotionChannelType } from '../types/promotions.types'
import { toPromoDecimal } from '../utils/promotion-math'
import { couponLifecycleService } from './coupon-lifecycle.service'
import type { PromotionCalculationResult } from './promotion-calculation.service'

export interface PersistedLineLink {
  lineId: string
  salesInvoiceLineId?: string | null
  salesOrderLineId?: string | null
  inventoryItemId: string
  quantity: string
  unitPriceBefore: string
  isGiftLine?: boolean
  sourcePromotionId?: string | null
}

export interface PersistApplicationsInput {
  companyId: string
  branchId: string
  channel: PromotionChannelType
  salesOrderId?: string | null
  salesInvoiceId?: string | null
  posTerminalId?: string | null
  customerId?: string | null
  cashierEmployeeId?: string | null
  approvedByEmployeeId?: string | null
  isManualOverride?: boolean
  manualOverrideReason?: string | null
  idempotencyKey: string
  calculationResult: PromotionCalculationResult
  persistedLines: PersistedLineLink[]
}

export class PromotionApplicationService {
  /**
   * Persist immutable PromotionApplication, PromotionApplicationLine, CouponRedemption,
   * PromotionUsage, and promotion.applied Outbox event inside the checkout transaction.
   */
  async persistApplicationsInTx(tx: any, params: PersistApplicationsInput) {
    const {
      companyId,
      branchId,
      channel,
      salesOrderId,
      salesInvoiceId,
      posTerminalId,
      customerId,
      cashierEmployeeId,
      approvedByEmployeeId,
      isManualOverride = false,
      manualOverrideReason = null,
      idempotencyKey,
      calculationResult,
      persistedLines,
    } = params

    const createdApplications: any[] = []
    const cid = BigInt(companyId)

    for (const applied of calculationResult.appliedPromotions) {
      if (applied.couponCode) {
        await couponLifecycleService.redeemCoupon(
          {
            companyId,
            code: applied.couponCode,
            promotionId: applied.promotionId,
            customerId: customerId ?? null,
            salesOrderId: salesOrderId ?? null,
            salesInvoiceId: salesInvoiceId ?? null,
            branchId,
            posTerminalId: posTerminalId ?? null,
            cashierEmployeeId: cashierEmployeeId ?? null,
            channel,
            discountAmount: applied.discountAmount,
            idempotencyKey: `${idempotencyKey}:${applied.couponCode}`,
          },
          tx
        )
      }

      const appLinesData: any[] = []

      for (const lineAlloc of calculationResult.lineAllocations) {
        const promoSlice = lineAlloc.appliedPromotions.find(
          (ap) => ap.promotionId === applied.promotionId
        )
        const linked = persistedLines.find(
          (pl) => !pl.isGiftLine && (pl.lineId === lineAlloc.lineId || pl.inventoryItemId === lineAlloc.inventoryItemId)
        )
        const qty = toPromoDecimal(lineAlloc.quantity)
        const disc = toPromoDecimal(promoSlice?.allocatedDiscount ?? '0')
        const unitPriceBefore = toPromoDecimal(lineAlloc.unitPrice)
        const perUnitDisc = qty.gt(0) ? disc.div(qty) : new Decimal(0)
        const unitPriceAfter = Decimal.max(0, unitPriceBefore.minus(perUnitDisc))

        if (disc.gt(0) || linked) {
          appLinesData.push({
            salesOrderLineId: linked?.salesOrderLineId ? BigInt(linked.salesOrderLineId) : null,
            salesInvoiceLineId: linked?.salesInvoiceLineId ? BigInt(linked.salesInvoiceLineId) : null,
            inventoryItemId: BigInt(lineAlloc.inventoryItemId),
            quantity: qty.toDecimalPlaces(4).toFixed(4),
            unitPriceBefore: unitPriceBefore.toDecimalPlaces(4).toFixed(4),
            discountAllocated: disc.toDecimalPlaces(4).toFixed(4),
            unitPriceAfter: unitPriceAfter.toDecimalPlaces(4).toFixed(4),
            isGiftLine: false,
          })
        }
      }

      for (const gift of calculationResult.giftLines.filter(
        (g) => g.promotionId === applied.promotionId && g.giftInventoryItemId
      )) {
        const giftLink = persistedLines.find(
          (pl) =>
            pl.isGiftLine &&
            pl.inventoryItemId === gift.giftInventoryItemId &&
            (!pl.sourcePromotionId || pl.sourcePromotionId === gift.promotionId)
        )
        appLinesData.push({
          salesOrderLineId: giftLink?.salesOrderLineId ? BigInt(giftLink.salesOrderLineId) : null,
          salesInvoiceLineId: giftLink?.salesInvoiceLineId ? BigInt(giftLink.salesInvoiceLineId) : null,
          inventoryItemId: BigInt(gift.giftInventoryItemId!),
          quantity: toPromoDecimal(gift.giftQuantity).toDecimalPlaces(4).toFixed(4),
          unitPriceBefore: '0.0000',
          discountAllocated: '0.0000',
          unitPriceAfter: '0.0000',
          isGiftLine: true,
        })
      }

      const app = await tx.promotionApplication.create({
        data: {
          companyId: cid,
          promotionId: BigInt(applied.promotionId),
          promotionVersionId: BigInt(applied.promotionVersionId),
          salesOrderId: salesOrderId ? BigInt(salesOrderId) : null,
          salesInvoiceId: salesInvoiceId ? BigInt(salesInvoiceId) : null,
          branchId: BigInt(branchId),
          posTerminalId: posTerminalId ?? null,
          customerId: customerId ? BigInt(customerId) : null,
          cashierEmployeeId: cashierEmployeeId ? BigInt(cashierEmployeeId) : null,
          approvedByEmployeeId: approvedByEmployeeId ? BigInt(approvedByEmployeeId) : null,
          channel: channel as any,
          couponCodeUsed: applied.couponCode ?? null,
          originalSubtotal: calculationResult.originalSubtotal,
          discountAmount: applied.discountAmount,
          giftValueAmount: '0.0000',
          finalNetTotal: calculationResult.finalNetTotal,
          isManualOverride,
          manualOverrideReason,
          fallbackApplied: calculationResult.fallbackUsed,
          snapshotJson: {
            correlationId: calculationResult.correlationId,
            promotionCode: applied.code,
            promotionName: applied.name,
            allocationType: applied.allocationType,
            couponCode: applied.couponCode ?? null,
            giftLines: calculationResult.giftLines.filter(
              (g) => g.promotionId === applied.promotionId
            ),
            lineAllocations: calculationResult.lineAllocations,
          },
          ...(appLinesData.length > 0 ? { lines: { create: appLinesData } } : {}),
        },
        include: { lines: true },
      })

      createdApplications.push(app)

      const existingUsage = await tx.promotionUsage?.findFirst?.({
        where: {
          companyId: cid,
          promotionId: BigInt(applied.promotionId),
          customerId: customerId ? BigInt(customerId) : null,
        },
      })

      if (existingUsage) {
        const nextTotal = toPromoDecimal(existingUsage.discountTotal ?? 0)
          .plus(toPromoDecimal(applied.discountAmount))
          .toDecimalPlaces(4)
          .toFixed(4)
        await tx.promotionUsage.update({
          where: { id: existingUsage.id },
          data: {
            usesCount: Number(existingUsage.usesCount ?? 0) + 1,
            discountTotal: nextTotal,
            lastUsedAt: new Date(),
          },
        })
      } else if (tx.promotionUsage?.create) {
        await tx.promotionUsage.create({
          data: {
            companyId: cid,
            promotionId: BigInt(applied.promotionId),
            customerId: customerId ? BigInt(customerId) : null,
            usesCount: 1,
            discountTotal: applied.discountAmount,
            lastUsedAt: new Date(),
          },
        })
      }

      await stageEventInOutbox(
        {
          eventType: 'promotion.applied',
          aggregateType: 'PromotionApplication',
          aggregateId: String(app.id),
          payload: {
            promotionApplicationId: String(app.id),
            promotionId: applied.promotionId,
            promotionVersionId: applied.promotionVersionId,
            salesInvoiceId: salesInvoiceId ?? null,
            salesOrderId: salesOrderId ?? null,
            channel,
            discountAmount: applied.discountAmount,
            couponCodeUsed: applied.couponCode ?? null,
          },
        },
        tx
      )
    }

    return createdApplications
  }
}

export const promotionApplicationService = new PromotionApplicationService()

