/**
 * POS Pricing Integration Service
 * Feature: 012-price-list-engine (US5: T046)
 *
 * Connects POS cart interactions (item scan, qty update, customer change)
 * to the centralized backend PricingResolutionService.
 */

import Decimal from 'decimal.js'
import { prisma } from '@/lib/db/prisma'
import { PricingResolutionService } from '@/modules/pricing/services/pricing-resolution.service'
import type {
  PricingResolutionContext,
  PricingResolutionResult,
  BulkPricingResolutionRequest,
  BulkPricingResolutionResult,
  PricingSnapshotDTO,
} from '@/modules/pricing/types/pricing.types'

export interface POSLinePricingItem {
  inventoryItemId: string
  productId: string
  productVariantId?: string | null
  unitOfMeasureId: string
  quantity: string
  name: string
  currentUnitPrice: string
  currentDiscountAmount?: string
  currentLineTotal?: string
  currentPriceListCode?: string | null
  manualPrice?: string | null
  manualPriceReason?: string | null
}

export interface CustomerChangePriceDiffLine {
  inventoryItemId: string
  name: string
  quantity: string
  oldUnitPrice: string
  newUnitPrice: string
  priceDiff: string
  oldLineTotal: string
  newLineTotal: string
  percentChange: string
  oldPriceListCode: string | null
  newPriceListCode: string | null
  newSnapshot: PricingSnapshotDTO | null
  status: 'RESOLVED' | 'UNRESOLVED' | 'CONFLICT'
}

export interface CustomerChangePriceDiff {
  hasPriceChanges: boolean
  totalOldSubtotal: string
  totalNewSubtotal: string
  totalVariance: string
  linesDiff: CustomerChangePriceDiffLine[]
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function isValidUuid(value: string | null | undefined): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value.trim())
}

export class PosPricingService {
  /**
   * Resolve effective sales channel UUID or code for pricing resolution
   */
  public static async resolveEffectiveSalesChannelId(
    companyId: string,
    posTerminalId?: string | null,
    explicitChannelId?: string | null
  ): Promise<string | undefined> {
    const trimmedExplicit = explicitChannelId?.trim()
    if (trimmedExplicit) {
      if (isValidUuid(trimmedExplicit)) return trimmedExplicit
      try {
        const companyIdBigInt = BigInt(companyId)
        const ch = await prisma.salesChannel.findFirst({
          where: { companyId: companyIdBigInt, code: trimmedExplicit, status: 'ACTIVE' },
          select: { id: true },
        })
        if (ch?.id) return ch.id
      } catch {
        // Ignore lookup failure and fall back safely to explicit code
      }
      return trimmedExplicit
    }
    try {
      const companyIdBigInt = BigInt(companyId)
      if (posTerminalId) {
        const term = await prisma.posTerminal.findUnique({
          where: { id: posTerminalId },
          select: { salesChannelId: true, salesChannel: true },
        })
        if (term?.salesChannelId) return term.salesChannelId
        if (term?.salesChannel) {
          const ch = await prisma.salesChannel.findFirst({
            where: { companyId: companyIdBigInt, code: term.salesChannel, status: 'ACTIVE' },
            select: { id: true },
          })
          if (ch?.id) return ch.id
          return term.salesChannel
        }
      }
      const defaultPos = await prisma.salesChannel.findFirst({
        where: { companyId: companyIdBigInt, code: 'POS', status: 'ACTIVE' },
        select: { id: true },
      })
      return defaultPos?.id ?? 'POS'
    } catch {
      return trimmedExplicit || 'POS'
    }
  }

  /**
   * Resolve pricing for a single scanned POS item
   */
  public static async resolveScannedItemPrice(params: {
    companyId: string
    productId: string
    productVariantId?: string | null
    unitOfMeasureId: string
    quantity: string
    customerId?: string | null
    customerGroupIds?: string[]
    posTerminalId?: string | null
    salesChannelId?: string | null
    storeId?: string | null
    branchId?: string | null
    manualPrice?: string | null
    manualPriceReason?: string | null
  }): Promise<PricingResolutionResult> {
    const effectiveSalesChannelId = await this.resolveEffectiveSalesChannelId(
      params.companyId,
      params.posTerminalId,
      params.salesChannelId
    )

    const context: PricingResolutionContext = {
      companyId: params.companyId,
      productId: params.productId,
      variantId: params.productVariantId ?? undefined,
      unitOfMeasureId: params.unitOfMeasureId,
      quantity: params.quantity,
      customerId: params.customerId ?? undefined,
      customerGroupIds: params.customerGroupIds,
      salesChannelId: effectiveSalesChannelId,
      posTerminalId: params.posTerminalId ?? undefined,
      storeId: params.storeId ?? undefined,
      branchId: params.branchId ?? undefined,
      manualPrice: params.manualPrice ?? undefined,
      manualPriceReason: params.manualPriceReason ?? undefined,
      allowManualOverride: Boolean(params.manualPrice),
      transactionTimestamp: new Date().toISOString(),
    }

    return await PricingResolutionService.resolvePrice(context)
  }

  /**
   * Calculate price diff when customer changes on an active cart
   */
  public static async calculateCustomerChangePriceDiff(params: {
    companyId: string
    items: POSLinePricingItem[]
    newCustomerId?: string | null
    newCustomerGroupIds?: string[]
    posTerminalId?: string | null
    salesChannelId?: string | null
    storeId?: string | null
    branchId?: string | null
  }): Promise<CustomerChangePriceDiff> {
    if (params.items.length === 0) {
      return {
        hasPriceChanges: false,
        totalOldSubtotal: '0.0000',
        totalNewSubtotal: '0.0000',
        totalVariance: '0.0000',
        linesDiff: [],
      }
    }

    const effectiveSalesChannelId = await this.resolveEffectiveSalesChannelId(
      params.companyId,
      params.posTerminalId,
      params.salesChannelId
    )

    const bulkReq: BulkPricingResolutionRequest = {
      companyId: params.companyId,
      customerId: params.newCustomerId ?? undefined,
      customerGroupIds: params.newCustomerGroupIds,
      salesChannelId: effectiveSalesChannelId,
      posTerminalId: params.posTerminalId ?? undefined,
      storeId: params.storeId ?? undefined,
      branchId: params.branchId ?? undefined,
      lines: params.items.map((it) => ({
        lineId: it.inventoryItemId,
        productId: it.productId,
        variantId: it.productVariantId ?? undefined,
        unitOfMeasureId: it.unitOfMeasureId,
        quantity: it.quantity,
        manualPrice: it.manualPrice ?? undefined,
        manualPriceReason: it.manualPriceReason ?? undefined,
      })),
    }

    const bulkRes: BulkPricingResolutionResult = await PricingResolutionService.resolveCartBulk(bulkReq)
    const resMap = new Map(bulkRes.results.map((r) => [r.lineId, r.result]))

    let oldSubtotal = new Decimal(0)
    let newSubtotal = new Decimal(0)
    let hasPriceChanges = false

    const linesDiff: CustomerChangePriceDiffLine[] = []

    for (const item of params.items) {
      const res = resMap.get(item.inventoryItemId)
      const qtyDec = new Decimal(item.quantity)
      const oldPriceDec = new Decimal(item.currentUnitPrice || '0')
      const oldLineTotal = qtyDec.times(oldPriceDec)
      oldSubtotal = oldSubtotal.plus(oldLineTotal)

      if (!res || res.status !== 'RESOLVED') {
        // Unresolved or conflict
        newSubtotal = newSubtotal.plus(oldLineTotal)
        linesDiff.push({
          inventoryItemId: item.inventoryItemId,
          name: item.name,
          quantity: item.quantity,
          oldUnitPrice: oldPriceDec.toFixed(4),
          newUnitPrice: oldPriceDec.toFixed(4),
          priceDiff: '0.0000',
          oldLineTotal: oldLineTotal.toFixed(4),
          newLineTotal: oldLineTotal.toFixed(4),
          percentChange: '0.00',
          oldPriceListCode: item.currentPriceListCode ?? null,
          newPriceListCode: null,
          newSnapshot: null,
          status: res?.status === 'CONFLICT' ? 'CONFLICT' : 'UNRESOLVED',
        })
        continue
      }

      const newPriceDec = new Decimal(res.finalUnitPrice)
      const newLineTotal = qtyDec.times(newPriceDec)
      newSubtotal = newSubtotal.plus(newLineTotal)

      const diff = newPriceDec.minus(oldPriceDec)
      if (!diff.isZero()) {
        hasPriceChanges = true
      }

      const pctChange = oldPriceDec.isZero()
        ? '0.00'
        : diff.dividedBy(oldPriceDec).times(100).toFixed(2)

      linesDiff.push({
        inventoryItemId: item.inventoryItemId,
        name: item.name,
        quantity: item.quantity,
        oldUnitPrice: oldPriceDec.toFixed(4),
        newUnitPrice: newPriceDec.toFixed(4),
        priceDiff: diff.toFixed(4),
        oldLineTotal: oldLineTotal.toFixed(4),
        newLineTotal: newLineTotal.toFixed(4),
        percentChange: pctChange,
        oldPriceListCode: item.currentPriceListCode ?? null,
        newPriceListCode: res.priceListCode ?? null,
        newSnapshot: res.snapshot ?? null,
        status: 'RESOLVED',
      })
    }

    const variance = newSubtotal.minus(oldSubtotal)

    return {
      hasPriceChanges,
      totalOldSubtotal: oldSubtotal.toFixed(4),
      totalNewSubtotal: newSubtotal.toFixed(4),
      totalVariance: variance.toFixed(4),
      linesDiff,
    }
  }
}
