/**
 * Sales Repricing Service
 * Feature: 012-price-list-engine (US6: T058)
 *
 * Provides explicit, authorized repricing of Draft Sales Orders
 * with mandatory change reason and audit tracking.
 */

import Decimal from 'decimal.js'
import { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/db/prisma'
import { PricingResolutionService } from '@/modules/pricing/services/pricing-resolution.service'
import { PricingAuditService } from '@/modules/pricing/services/pricing-audit.service'
import { priceChangeAuditService } from '@/modules/pricing/services/price-change-audit.service'
import {
  calculateTransactionLine,
  calculateDocumentTotals,
  formatDecimal4,
} from '@/modules/transactions/utils/currency-math'
import type { BulkPricingResolutionRequest } from '@/modules/pricing/types/pricing.types'

export interface RepriceSalesOrderInput {
  salesOrderId: string
  reason: string
  authorizedByEmployeeId: string
  preserveManualOverrides?: boolean
}

export interface RepriceSalesOrderResult {
  salesOrderId: string
  orderNumber: string
  oldGrandTotal: string
  newGrandTotal: string
  totalVariance: string
  repricedLinesCount: number
}

export class SalesRepricingService {
  /**
   * Explicitly reprice a Draft Sales Order to current active price lists
   */
  public static async repriceSalesOrder(
    input: RepriceSalesOrderInput
  ): Promise<RepriceSalesOrderResult> {
    if (!input.reason || input.reason.trim().length < 5) {
      throw new Error('A valid reason (min 5 characters) is required to reprice a sales order.')
    }

    const orderIdBigInt = BigInt(input.salesOrderId)

    const order = await prisma.salesOrder.findUnique({
      where: { id: orderIdBigInt },
      include: {
        lines: {
          include: {
            inventoryItem: {
              include: {
                productVariant: { include: { product: true } },
              },
            },
          },
        },
        customer: true,
        branch: true,
      },
    })

    if (!order) {
      throw new Error(`Sales order #${input.salesOrderId} not found.`)
    }

    if (order.status !== 'DRAFT') {
      throw new Error(`Cannot reprice sales order in ${order.status} status. Only DRAFT orders can be repriced.`)
    }

    if (order.lines.length === 0) {
      throw new Error(`Sales order #${input.salesOrderId} has no lines to reprice.`)
    }

    const oldGrandTotal = order.grandTotal.toString()

    // Build bulk pricing resolution request with real channel & UOM
    const bulkReq: BulkPricingResolutionRequest = {
      companyId: order.companyId.toString(),
      customerId: order.customerId ? order.customerId.toString() : undefined,
      branchId: order.branchId.toString(),
      salesChannelId: order.salesChannelId ?? undefined,
      lines: order.lines.map((l) => ({
        lineId: l.id.toString(),
        productId:
          l.inventoryItem?.productVariant?.productId?.toString() ||
          l.inventoryItemId.toString(),
        variantId: l.inventoryItem?.productVariantId?.toString() ?? undefined,
        unitOfMeasureId:
          l.unitOfMeasureId?.toString() ??
          l.inventoryItem?.stockUomId?.toString() ??
          '1',
        quantity: l.orderedQuantity.toString(),
      })),
    }

    const resolutionResult = await PricingResolutionService.resolveCartBulk(bulkReq)
    const resMap = new Map(resolutionResult.results.map((r) => [r.lineId, r.result]))

    // Update lines in transaction
    const updatedOrder = await prisma.$transaction(async (tx) => {
      const newLineCalcs: Array<{
        lineId: bigint
        unitPrice: Decimal
        discountPercent: Decimal
        taxRate: Decimal
        lineTotal: Decimal
        priceListId: bigint | null
        priceListVersionId: bigint | null
        basePrice: Decimal | null
        priceSource: string | null
        pricingSnapshot: any | null
      }> = []

      for (const line of order.lines) {
        const res = resMap.get(line.id.toString())
        const isManualOverrideLine =
          Boolean((line as any).priceOverrideStatus && (line as any).priceOverrideStatus !== 'NONE') ||
          Boolean(
            line.originalUnitPrice != null &&
              new Decimal(line.originalUnitPrice.toString()).comparedTo(
                new Decimal(line.unitPrice.toString())
              ) !== 0
          )
        const shouldPreserveManual =
          input.preserveManualOverrides === true && isManualOverrideLine

        const newUnitPrice =
          !shouldPreserveManual && res && res.status === 'RESOLVED'
            ? new Decimal(res.finalUnitPrice)
            : new Decimal(line.unitPrice.toString())

        const calc = calculateTransactionLine({
          quantity: line.orderedQuantity.toString(),
          unitPrice: newUnitPrice.toFixed(4),
          discountPercent: line.discountPercent.toString(),
          taxRatePercent: line.taxRate.toString(),
        })

        newLineCalcs.push({
          lineId: line.id,
          unitPrice: newUnitPrice,
          discountPercent: new Decimal(line.discountPercent.toString()),
          taxRate: new Decimal(line.taxRate.toString()),
          lineTotal: new Decimal(calc.lineTotal),
          priceListId: res?.priceListId ? BigInt(res.priceListId) : null,
          priceListVersionId: res?.versionId ? BigInt(res.versionId) : null,
          basePrice: res?.baseUnitPrice ? new Decimal(res.baseUnitPrice) : null,
          priceSource: res?.priceSource ?? null,
          pricingSnapshot: res ? { ...res } : undefined,
        })
      }

      // Compute document totals
      const docTotals = calculateDocumentTotals(
        newLineCalcs.map((nl) => {
          const gross = nl.unitPrice.times(
            new Decimal(
              order.lines.find((l) => l.id === nl.lineId)?.orderedQuantity.toString() || '0'
            )
          )
          return {
            grossAmount: gross.toFixed(4),
            discountAmount: gross
              .times(nl.discountPercent)
              .dividedBy(100)
              .toFixed(4),
            taxAmount: gross
              .times(nl.taxRate)
              .dividedBy(100)
              .toFixed(4),
            lineTotal: nl.lineTotal.toFixed(4),
          }
        })
      )

      // Update lines
      for (const nl of newLineCalcs) {
        const origLine = order.lines.find((l) => l.id === nl.lineId)
        await tx.salesOrderLine.update({
          where: { id: nl.lineId },
          data: {
            unitPrice: new Prisma.Decimal(nl.unitPrice.toFixed(4)),
            lineTotal: new Prisma.Decimal(nl.lineTotal.toFixed(4)),
            priceListId: nl.priceListId,
            priceListVersionId: nl.priceListVersionId,
            originalUnitPrice: nl.basePrice ? new Prisma.Decimal(nl.basePrice.toFixed(4)) : null,
            pricingSnapshot: nl.pricingSnapshot,
          },
        })
        await priceChangeAuditService.recordEventInTx(tx, {
          companyId: order.companyId,
          eventType: 'PRICE_RECALCULATION',
          actorEmployeeId: input.authorizedByEmployeeId,
          salesChannelId: order.salesChannelId ?? null,
          customerId: order.customerId,
          productId: origLine?.inventoryItem?.productVariant?.productId ?? null,
          productVariantId: origLine?.inventoryItem?.productVariantId ?? null,
          salesOrderId: order.id,
          salesOrderLineId: nl.lineId,
          previousPrice: origLine?.unitPrice.toString() ?? null,
          finalPrice: nl.unitPrice.toFixed(4),
          priceListId: nl.priceListId,
          overrideReason: input.reason,
        })
      }

      // Update header
      return await tx.salesOrder.update({
        where: { id: orderIdBigInt },
        data: {
          subtotal: new Prisma.Decimal(docTotals.subtotal),
          discountTotal: new Prisma.Decimal(docTotals.discountTotal),
          taxTotal: new Prisma.Decimal(docTotals.taxTotal),
          grandTotal: new Prisma.Decimal(docTotals.grandTotal),
        },
      })
    })

    const newGrandTotal = updatedOrder.grandTotal.toString()
    const totalVariance = new Decimal(newGrandTotal).minus(new Decimal(oldGrandTotal)).toFixed(4)

    // Audit log
    await PricingAuditService.logPriceAudit({
      entityType: 'SALES_ORDER',
      entityId: input.salesOrderId,
      action: 'REPRICED',
      performedBy: input.authorizedByEmployeeId,
      details: {
        reason: input.reason,
        oldGrandTotal,
        newGrandTotal,
        totalVariance,
        linesCount: order.lines.length,
      },
    })

    return {
      salesOrderId: input.salesOrderId,
      orderNumber: order.orderNumber,
      oldGrandTotal: formatDecimal4(oldGrandTotal),
      newGrandTotal: formatDecimal4(newGrandTotal),
      totalVariance,
      repricedLinesCount: order.lines.length,
    }
  }
}
