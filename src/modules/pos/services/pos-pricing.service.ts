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
import { TaxCalculationService } from '@/modules/taxes/services/tax-calculation.service'
import type { TaxCalculationLineInput, TaxCalculationResult } from '@/modules/taxes/types/tax.types'
import type {
  PricingResolutionContext,
  PricingResolutionResult,
  BulkPricingResolutionRequest,
  BulkPricingResolutionResult,
  PricingSnapshotDTO,
} from '@/modules/pricing/types/pricing.types'
import type {
  UnifiedPricingContextInput,
  UnifiedPricingResult,
} from '@/modules/pricing/types/advanced-pricing.types'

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
   * Resolve terminal commercial context (salesChannelId, storeId, branchId)
   * when posTerminalId is supplied so STORE/BRANCH/SALES_CHANNEL scopes always apply.
   */
  public static async resolveTerminalCommercialContext(
    companyId: string,
    posTerminalId?: string | null,
    explicitChannelId?: string | null,
    explicitStoreId?: string | null,
    explicitBranchId?: string | null
  ): Promise<{
    salesChannelId: string | undefined
    storeId: string | undefined
    branchId: string | undefined
  }> {
    let storeId = explicitStoreId ?? undefined
    let branchId = explicitBranchId ?? undefined
    let termChannelId: string | null = null
    let termChannelCode: string | null = null

    if (posTerminalId && typeof (prisma as any).posTerminal?.findUnique === 'function') {
      try {
        const term = await prisma.posTerminal.findUnique({
          where: { id: posTerminalId },
          select: {
            salesChannelId: true,
            salesChannel: true,
            storeId: true,
            branchId: true,
          },
        })
        if (term) {
          if (!storeId && term.storeId) storeId = term.storeId
          if (!branchId && term.branchId !== undefined && term.branchId !== null) {
            branchId = term.branchId.toString()
          }
          termChannelId = term.salesChannelId ?? null
          termChannelCode = term.salesChannel ?? null
        }
      } catch {
        // Ignore lookup error and fall back safely
      }
    }

    const salesChannelId = await this.resolveEffectiveSalesChannelIdFromHint(
      companyId,
      explicitChannelId,
      termChannelId,
      termChannelCode
    )

    return { salesChannelId, storeId, branchId }
  }

  private static async resolveEffectiveSalesChannelIdFromHint(
    companyId: string,
    explicitChannelId?: string | null,
    termChannelId?: string | null,
    termChannelCode?: string | null
  ): Promise<string | undefined> {
    const trimmedExplicit = explicitChannelId?.trim()
    if (trimmedExplicit) {
      if (isValidUuid(trimmedExplicit)) return trimmedExplicit
      try {
        const companyIdBigInt = BigInt(companyId)
        const ch = await prisma.salesChannel?.findFirst?.({
          where: { companyId: companyIdBigInt, code: trimmedExplicit, status: 'ACTIVE' },
          select: { id: true },
        })
        if (ch?.id) return ch.id
      } catch {
        // Ignore lookup failure
      }
      return trimmedExplicit
    }

    if (termChannelId) return termChannelId
    try {
      const companyIdBigInt = BigInt(companyId)
      if (termChannelCode) {
        const ch = await prisma.salesChannel?.findFirst?.({
          where: { companyId: companyIdBigInt, code: termChannelCode, status: 'ACTIVE' },
          select: { id: true },
        })
        if (ch?.id) return ch.id
        return termChannelCode
      }
      const defaultPos = await prisma.salesChannel?.findFirst?.({
        where: { companyId: companyIdBigInt, code: 'POS', status: 'ACTIVE' },
        select: { id: true },
      })
      return defaultPos?.id ?? 'POS'
    } catch {
      return 'POS'
    }
  }

  /**
   * Resolve effective sales channel UUID or code for pricing resolution
   */
  public static async resolveEffectiveSalesChannelId(
    companyId: string,
    posTerminalId?: string | null,
    explicitChannelId?: string | null
  ): Promise<string | undefined> {
    const resolved = await this.resolveTerminalCommercialContext(
      companyId,
      posTerminalId,
      explicitChannelId
    )
    return resolved.salesChannelId
  }

  /**
   * Unified POS Cart Pricing via centralized PricingResolutionService.resolveUnifiedCartPricing
   */
  public static async resolveUnifiedPosCart(params: {
    companyId: string
    actorEmployeeId: string
    currencyId: number
    currencyCode?: string
    customerId?: string | null
    customerGroupIds?: string[]
    posTerminalId?: string | null
    salesChannelId?: string | null
    storeId?: string | null
    branchId?: string | null
    lines: UnifiedPricingContextInput['lines']
  }): Promise<UnifiedPricingResult> {
    const terminalCtx = await this.resolveTerminalCommercialContext(
      params.companyId,
      params.posTerminalId,
      params.salesChannelId,
      params.storeId,
      params.branchId
    )

    return PricingResolutionService.resolveUnifiedCartPricing({
      companyId: params.companyId,
      actorEmployeeId: params.actorEmployeeId,
      salesChannelId: terminalCtx.salesChannelId ?? null,
      branchId: terminalCtx.branchId ?? null,
      storeId: terminalCtx.storeId ?? null,
      posTerminalId: params.posTerminalId ?? null,
      customerId: params.customerId ?? null,
      customerGroupIds: params.customerGroupIds,
      currencyId: params.currencyId,
      currencyCode: params.currencyCode,
      transactionDate: new Date().toISOString(),
      lines: params.lines,
    })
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
    const terminalCtx = await this.resolveTerminalCommercialContext(
      params.companyId,
      params.posTerminalId,
      params.salesChannelId,
      params.storeId,
      params.branchId
    )

    const context: PricingResolutionContext = {
      companyId: params.companyId,
      productId: params.productId,
      variantId: params.productVariantId ?? undefined,
      unitOfMeasureId: params.unitOfMeasureId,
      quantity: params.quantity,
      customerId: params.customerId ?? undefined,
      customerGroupIds: params.customerGroupIds,
      salesChannelId: terminalCtx.salesChannelId,
      posTerminalId: params.posTerminalId ?? undefined,
      storeId: terminalCtx.storeId,
      branchId: terminalCtx.branchId,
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

    const terminalCtx = await this.resolveTerminalCommercialContext(
      params.companyId,
      params.posTerminalId,
      params.salesChannelId,
      params.storeId,
      params.branchId
    )

    const bulkReq: BulkPricingResolutionRequest = {
      companyId: params.companyId,
      customerId: params.newCustomerId ?? undefined,
      customerGroupIds: params.newCustomerGroupIds,
      salesChannelId: terminalCtx.salesChannelId,
      posTerminalId: params.posTerminalId ?? undefined,
      storeId: terminalCtx.storeId,
      branchId: terminalCtx.branchId,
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

  /**
   * Authoritative live POS cart tax calculation (supports suspended cart resume,
   * variant overrides, customer exemptions, rules, and price-list tax-inclusive mode).
   */
  public static async calculateCartTaxes(params: {
    companyId: string
    posTerminalId?: string | null
    salesChannelId?: string | null
    branchId?: string | null
    customerId?: string | null
    currencyCode?: string
    transactionDate?: string
    orderLevelDiscountAmount?: string
    lines: TaxCalculationLineInput[]
  }): Promise<TaxCalculationResult> {
    if (params.lines.length === 0) {
      return {
        calculationVersion: '1.0',
        companyId: params.companyId,
        currencyCode: params.currencyCode ?? 'EGP',
        transactionDate: params.transactionDate ?? new Date().toISOString().slice(0, 10),
        subtotal: '0.0000',
        taxableSubtotal: '0.0000',
        lineDiscountTotal: '0.0000',
        orderDiscountTotal: '0.0000',
        discountTotal: '0.0000',
        taxTotal: '0.0000',
        exemptedTaxTotal: '0.0000',
        grandTotal: '0.0000',
        roundingConfig: {
          roundingMethod: 'HALF_UP',
          roundingPrecision: 2,
          roundingLevel: 'LINE',
        },
        lines: [],
        taxSummary: [],
      }
    }

    const terminalCtx = await this.resolveTerminalCommercialContext(
      params.companyId,
      params.posTerminalId,
      params.salesChannelId,
      undefined,
      params.branchId,
    )

    return TaxCalculationService.calculateDocument({
      companyId: params.companyId,
      transactionDate: params.transactionDate ?? new Date().toISOString().slice(0, 10),
      transactionType: 'POS_SALE',
      currencyCode: params.currencyCode ?? 'EGP',
      customerId: params.customerId ?? null,
      salesChannelId: terminalCtx.salesChannelId ?? null,
      branchId: terminalCtx.branchId ?? null,
      orderLevelDiscountAmount: params.orderLevelDiscountAmount ?? '0.0000',
      lines: params.lines,
    })
  }
}
