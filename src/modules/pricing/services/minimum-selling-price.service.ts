/**
 * Minimum Selling Price Protection Service
 * Feature: 022-sales-pricing-channels (US4: T046)
 *
 * Precedence:
 *   1. Channel + Variant (only when parent product rule allows variant override)
 *   2. Global + Variant (only when parent product rule allows variant override)
 *   3. Channel + Product
 *   4. Global + Product
 *
 * Enforces post-discount, pre-tax net unit selling price floor including
 * allocated order-level, bundle, and BOGO promotions.
 */

import Decimal from 'decimal.js'
import { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/db/prisma'
import { upsertMinimumSellingPriceSchema } from '../schemas/advanced-pricing.schema'
import {
  allocateBundleNetUnitPrice,
  calculateNetUnitSellingPricePreTax,
  evaluateMinimumPriceFloor,
} from '../utils/pricing-governance-math'
import { formatDecimal4, toDecimal } from '../utils/pricing-math'
import { priceChangeAuditService } from './price-change-audit.service'
import type {
  FreeItemMinPricePolicy,
  MinimumSellingPriceDTO,
  MinPricePromoInteraction,
  MissingMinPriceBehavior,
} from '../types/advanced-pricing.types'

function mapMinimumPriceDto(row: any): MinimumSellingPriceDTO {
  return {
    id: row.id.toString(),
    companyId: row.companyId.toString(),
    productId: row.productId.toString(),
    productCode: row.product?.productCode ?? null,
    productName: row.product?.name ?? null,
    productVariantId: row.productVariantId ? row.productVariantId.toString() : null,
    variantSku: row.productVariant?.sku ?? null,
    salesChannelId: row.salesChannelId ?? null,
    salesChannelCode: row.salesChannel?.code ?? null,
    salesChannelName: row.salesChannel?.name ?? null,
    unitOfMeasureId: row.unitOfMeasureId.toString(),
    unitOfMeasureCode: row.unitOfMeasure?.code ?? null,
    currencyId: Number(row.currencyId),
    currencyCode: row.currency?.code ?? null,
    minSellingPrice: formatDecimal4(row.minSellingPrice.toString()),
    allowVariantOverride: Boolean(row.allowVariantOverride),
    requiresApprovalBelow: Boolean(row.requiresApprovalBelow),
    approvalPolicyId: row.approvalPolicyId ?? null,
    effectiveFrom: new Date(row.effectiveFrom).toISOString(),
    effectiveTo: row.effectiveTo ? new Date(row.effectiveTo).toISOString() : null,
    isActive: Boolean(row.isActive),
    createdAt: row.createdAt ? new Date(row.createdAt).toISOString() : undefined,
    updatedAt: row.updatedAt ? new Date(row.updatedAt).toISOString() : undefined,
  }
}

export interface EffectiveMinimumPriceResult {
  found: boolean
  ruleId: string | null
  effectiveMinimumPrice: string | null
  sourceScope: 'VARIANT' | 'PRODUCT' | 'CHANNEL' | 'NONE'
  requiresApprovalBelow: boolean
  approvalPolicyId: string | null
  missingBehavior: MissingMinPriceBehavior
}

export interface ValidateNetSellingPriceInput {
  companyId: string | bigint
  productId: string
  productVariantId?: string | null
  salesChannelId?: string | null
  unitOfMeasureId: string
  currencyId: number
  unitPrice: string
  quantity: string
  lineDiscountAmount?: string
  allocatedOrderDiscountAmount?: string
  allocatedPromotionDiscountAmount?: string
  taxInclusive?: boolean
  taxRatePercent?: string
  isGiftLine?: boolean
  hasManualOverride?: boolean
  hasApprovedException?: boolean
  bundlePaidUnitPrice?: string
  bundlePaidQuantity?: string
  bundleFreeQuantity?: string
  at?: Date
}

export interface ValidateNetSellingPriceResult {
  effectiveMinimumPrice: string | null
  sourceScope: 'VARIANT' | 'PRODUCT' | 'CHANNEL' | 'NONE'
  ruleId: string | null
  netUnitPricePreTax: string
  isViolation: boolean
  shortfallAmount: string
  action:
    | 'PASS'
    | 'WARN_MISSING'
    | 'BLOCK_MISSING'
    | 'APPROVAL_REQUIRED'
    | 'APPROVED_EXCEPTION'
    | 'CAP_AT_MINIMUM'
    | 'EXCLUDE_PROMO'
    | 'ALLOWED_PROMO_BELOW_MIN'
    | 'BLOCK_HARD'
  warnings: string[]
  requiresApproval: boolean
}

export interface PriceListMinConflictDTO {
  priceListItemId: string
  priceListId: string
  priceListCode: string
  priceListName: string
  versionNumber: number
  productId: string
  productVariantId: string | null
  configuredUnitPrice: string
  effectiveMinimumPrice: string
  shortfallAmount: string
}

export class MinimumSellingPriceService {
  private static readonly INCLUDE = {
    product: { select: { productCode: true, name: true } },
    productVariant: { select: { sku: true } },
    salesChannel: { select: { code: true, name: true } },
    unitOfMeasure: { select: { code: true } },
    currency: { select: { code: true } },
  } as const

  async listMinimumPrices(
    companyId: string | bigint,
    filters?: { productId?: string | null; productVariantId?: string | null }
  ): Promise<MinimumSellingPriceDTO[]> {
    const p = prisma as any
    if (typeof p.minimumSellingPrice?.findMany !== 'function') return []

    const rows = await p.minimumSellingPrice.findMany({
      where: {
        companyId: BigInt(String(companyId)),
        ...(filters?.productId ? { productId: BigInt(filters.productId) } : {}),
        ...(filters?.productVariantId
          ? { productVariantId: BigInt(filters.productVariantId) }
          : {}),
      },
      include: MinimumSellingPriceService.INCLUDE,
      orderBy: [{ isActive: 'desc' }, { effectiveFrom: 'desc' }],
    })
    return rows.map(mapMinimumPriceDto)
  }

  async upsertMinimumPrice(params: {
    companyId: string | bigint
    actorEmployeeId: string | bigint
    data: unknown
  }): Promise<MinimumSellingPriceDTO> {
    const parsed = upsertMinimumSellingPriceSchema.parse(params.data)
    const p = prisma as any
    const companyIdBig = BigInt(String(params.companyId))
    const actorId = BigInt(String(params.actorEmployeeId))

    if (parsed.id) {
      const existing = await p.minimumSellingPrice.findFirst({
        where: { id: BigInt(parsed.id), companyId: companyIdBig },
      })
      if (!existing) throw new Error(`Minimum selling price #${parsed.id} not found.`)

      const updated = await p.minimumSellingPrice.update({
        where: { id: BigInt(parsed.id) },
        data: {
          salesChannelId: parsed.salesChannelId ?? null,
          unitOfMeasureId: BigInt(parsed.unitOfMeasureId),
          currencyId: parsed.currencyId,
          minSellingPrice: new Prisma.Decimal(formatDecimal4(parsed.minSellingPrice)),
          allowVariantOverride: parsed.allowVariantOverride,
          requiresApprovalBelow: parsed.requiresApprovalBelow,
          approvalPolicyId: parsed.approvalPolicyId ?? null,
          effectiveFrom: parsed.effectiveFrom ? new Date(parsed.effectiveFrom) : undefined,
          effectiveTo:
            parsed.effectiveTo !== undefined
              ? parsed.effectiveTo
                ? new Date(parsed.effectiveTo)
                : null
              : undefined,
          isActive: parsed.isActive,
          updatedByEmployeeId: actorId,
        },
        include: MinimumSellingPriceService.INCLUDE,
      })
      await priceChangeAuditService.recordEvent({
      companyId: params.companyId,
      eventType: 'PRICING_RULE_CHANGED',
      actorEmployeeId: params.actorEmployeeId,
      salesChannelId: updated.salesChannelId ?? null,
      productId: updated.productId,
      productVariantId: updated.productVariantId ?? null,
      minimumSellingPrice: updated.minSellingPrice?.toString() ?? null,
      overrideReason: `Minimum selling price #${params.id} deactivated`,
    })

    return mapMinimumPriceDto(updated)
    }

    const created = await p.minimumSellingPrice.create({
      data: {
        companyId: companyIdBig,
        productId: BigInt(parsed.productId),
        productVariantId: parsed.productVariantId ? BigInt(parsed.productVariantId) : null,
        salesChannelId: parsed.salesChannelId ?? null,
        unitOfMeasureId: BigInt(parsed.unitOfMeasureId),
        currencyId: parsed.currencyId,
        minSellingPrice: new Prisma.Decimal(formatDecimal4(parsed.minSellingPrice)),
        allowVariantOverride: parsed.allowVariantOverride,
        requiresApprovalBelow: parsed.requiresApprovalBelow,
        approvalPolicyId: parsed.approvalPolicyId ?? null,
        effectiveFrom: parsed.effectiveFrom ? new Date(parsed.effectiveFrom) : new Date(),
        effectiveTo: parsed.effectiveTo ? new Date(parsed.effectiveTo) : null,
        isActive: parsed.isActive,
        createdByEmployeeId: actorId,
        updatedByEmployeeId: actorId,
      },
      include: MinimumSellingPriceService.INCLUDE,
    })

    await priceChangeAuditService.recordEvent({
      companyId: params.companyId,
      eventType: 'PRICING_RULE_CHANGED',
      actorEmployeeId: params.actorEmployeeId,
      salesChannelId: created.salesChannelId ?? null,
      productId: created.productId,
      productVariantId: created.productVariantId ?? null,
      minimumSellingPrice: created.minSellingPrice?.toString() ?? null,
      overrideReason: 'Minimum selling price saved',
    })

    return mapMinimumPriceDto(created)
  }

  async deactivateMinimumPrice(params: {
    companyId: string | bigint
    actorEmployeeId: string | bigint
    id: string
  }): Promise<MinimumSellingPriceDTO> {
    const p = prisma as any
    const updated = await p.minimumSellingPrice.update({
      where: { id: BigInt(params.id) },
      data: {
        isActive: false,
        updatedByEmployeeId: BigInt(String(params.actorEmployeeId)),
      },
      include: MinimumSellingPriceService.INCLUDE,
    })
    await priceChangeAuditService.recordEvent({
      companyId: params.companyId,
      eventType: 'PRICING_RULE_CHANGED',
      actorEmployeeId: params.actorEmployeeId,
      salesChannelId: updated.salesChannelId ?? null,
      productId: updated.productId,
      productVariantId: updated.productVariantId ?? null,
      minimumSellingPrice: updated.minSellingPrice?.toString() ?? null,
      overrideReason: `Minimum selling price #${params.id} deactivated`,
    })

    return mapMinimumPriceDto(updated)
  }

  async getPolicySettings(companyId: string | bigint): Promise<{
    missingMinPriceBehavior: MissingMinPriceBehavior
    minPricePromoInteraction: MinPricePromoInteraction
    freeItemMinPricePolicy: FreeItemMinPricePolicy
  }> {
    const p = prisma as any
    if (typeof p.pricingSetting?.findUnique === 'function') {
      try {
        const s = await p.pricingSetting.findUnique({
          where: { companyId: BigInt(String(companyId)) },
          select: {
            missingMinPriceBehavior: true,
            minPricePromoInteraction: true,
            freeItemMinPricePolicy: true,
          },
        })
        if (s) {
          return {
            missingMinPriceBehavior:
              (s.missingMinPriceBehavior as MissingMinPriceBehavior) || 'ALLOW',
            minPricePromoInteraction:
              (s.minPricePromoInteraction as MinPricePromoInteraction) ||
              'BLOCK_REQUIRE_APPROVAL',
            freeItemMinPricePolicy:
              (s.freeItemMinPricePolicy as FreeItemMinPricePolicy) || 'EXEMPT_APPROVED_PROMO',
          }
        }
      } catch {
        // Ignore in partial mocks
      }
    }
    return {
      missingMinPriceBehavior: 'ALLOW',
      minPricePromoInteraction: 'BLOCK_REQUIRE_APPROVAL',
      freeItemMinPricePolicy: 'EXEMPT_APPROVED_PROMO',
    }
  }

  async resolveEffectiveMinimumPrice(params: {
    companyId: string | bigint
    productId: string
    productVariantId?: string | null
    salesChannelId?: string | null
    targetUomId: string
    targetCurrencyId: number
    at?: Date
  }): Promise<EffectiveMinimumPriceResult> {
    const p = prisma as any
    const now = params.at ?? new Date()
    const companyIdBig = BigInt(String(params.companyId))
    const settings = await this.getPolicySettings(companyIdBig)

    if (typeof p.minimumSellingPrice?.findMany !== 'function') {
      return {
        found: false,
        ruleId: null,
        effectiveMinimumPrice: null,
        sourceScope: 'NONE',
        requiresApprovalBelow: true,
        approvalPolicyId: null,
        missingBehavior: settings.missingMinPriceBehavior,
      }
    }

    const rows: any[] = await p.minimumSellingPrice.findMany({
      where: {
        companyId: companyIdBig,
        productId: BigInt(params.productId),
        isActive: true,
        effectiveFrom: { lte: now },
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: now } }],
      },
      orderBy: [{ effectiveFrom: 'desc' }],
    })

    if (rows.length === 0) {
      return {
        found: false,
        ruleId: null,
        effectiveMinimumPrice: null,
        sourceScope: 'NONE',
        requiresApprovalBelow: true,
        approvalPolicyId: null,
        missingBehavior: settings.missingMinPriceBehavior,
      }
    }

    const globalProductRule = rows.find(
      (r) => r.productVariantId == null && r.salesChannelId == null
    )
    const channelProductRule = params.salesChannelId
      ? rows.find(
          (r) => r.productVariantId == null && r.salesChannelId === params.salesChannelId
        )
      : undefined

    const parentAllowsVariant =
      channelProductRule?.allowVariantOverride ??
      globalProductRule?.allowVariantOverride ??
      true

    let chosen: any = null
    let sourceScope: 'VARIANT' | 'PRODUCT' | 'CHANNEL' | 'NONE' = 'NONE'

    if (params.productVariantId && parentAllowsVariant) {
      const chVar = params.salesChannelId
        ? rows.find(
            (r) =>
              r.productVariantId != null &&
              r.productVariantId.toString() === String(params.productVariantId) &&
              r.salesChannelId === params.salesChannelId
          )
        : undefined
      const glVar = rows.find(
        (r) =>
          r.productVariantId != null &&
          r.productVariantId.toString() === String(params.productVariantId) &&
          r.salesChannelId == null
      )
      if (chVar) {
        chosen = chVar
        sourceScope = 'VARIANT'
      } else if (glVar) {
        chosen = glVar
        sourceScope = 'VARIANT'
      }
    }

    if (!chosen && channelProductRule) {
      chosen = channelProductRule
      sourceScope = 'CHANNEL'
    } else if (!chosen && globalProductRule) {
      chosen = globalProductRule
      sourceScope = 'PRODUCT'
    }

    if (!chosen) {
      return {
        found: false,
        ruleId: null,
        effectiveMinimumPrice: null,
        sourceScope: 'NONE',
        requiresApprovalBelow: true,
        approvalPolicyId: null,
        missingBehavior: settings.missingMinPriceBehavior,
      }
    }

    let minDec = toDecimal(chosen.minSellingPrice.toString())

    // UOM conversion when target UOM differs
    if (
      String(chosen.unitOfMeasureId) !== String(params.targetUomId) &&
      typeof p.productUnitConversion?.findMany === 'function'
    ) {
      const convs: any[] = await p.productUnitConversion.findMany({
        where: {
          companyId: companyIdBig,
          productId: BigInt(params.productId),
          isActive: true,
        },
      })
      const direct = convs.find(
        (c) =>
          c.fromUomId.toString() === String(params.targetUomId) &&
          c.toUomId.toString() === chosen.unitOfMeasureId.toString()
      )
      if (direct) {
        minDec = minDec.times(toDecimal(direct.conversionFactor.toString()))
      } else {
        const inverse = convs.find(
          (c) =>
            c.fromUomId.toString() === chosen.unitOfMeasureId.toString() &&
            c.toUomId.toString() === String(params.targetUomId)
        )
        if (inverse && !toDecimal(inverse.conversionFactor.toString()).isZero()) {
          minDec = minDec.dividedBy(toDecimal(inverse.conversionFactor.toString()))
        }
      }
    }

    // FX conversion when target currency differs
    if (
      Number(chosen.currencyId) !== Number(params.targetCurrencyId) &&
      typeof p.currencyRate?.findFirst === 'function'
    ) {
      const rateRow = await p.currencyRate.findFirst({
        where: {
          fromCurrencyId: Number(chosen.currencyId),
          toCurrencyId: Number(params.targetCurrencyId),
          effectiveFrom: { lte: now },
          OR: [{ effectiveTo: null }, { effectiveTo: { gte: now } }],
        },
        orderBy: { effectiveFrom: 'desc' },
        select: { rate: true },
      })
      if (rateRow?.rate) {
        minDec = minDec.times(toDecimal(rateRow.rate.toString()))
      }
    }

    return {
      found: true,
      ruleId: chosen.id.toString(),
      effectiveMinimumPrice: formatDecimal4(minDec),
      sourceScope,
      requiresApprovalBelow: Boolean(chosen.requiresApprovalBelow),
      approvalPolicyId: chosen.approvalPolicyId ?? null,
      missingBehavior: settings.missingMinPriceBehavior,
    }
  }

  async validateNetSellingPrice(
    input: ValidateNetSellingPriceInput
  ): Promise<ValidateNetSellingPriceResult> {
    const [effectiveMin, policy] = await Promise.all([
      this.resolveEffectiveMinimumPrice({
        companyId: input.companyId,
        productId: input.productId,
        productVariantId: input.productVariantId,
        salesChannelId: input.salesChannelId,
        targetUomId: input.unitOfMeasureId,
        targetCurrencyId: input.currencyId,
        at: input.at,
      }),
      this.getPolicySettings(input.companyId),
    ])

    const netUnitPricePreTax =
      input.bundlePaidUnitPrice != null &&
      input.bundlePaidQuantity != null &&
      input.bundleFreeQuantity != null
        ? allocateBundleNetUnitPrice({
            paidUnitPrice: input.bundlePaidUnitPrice,
            paidQuantity: input.bundlePaidQuantity,
            freeQuantity: input.bundleFreeQuantity,
            additionalDiscountAmount: input.allocatedOrderDiscountAmount ?? 0,
          })
        : calculateNetUnitSellingPricePreTax({
            unitPrice: input.unitPrice,
            quantity: input.quantity,
            lineDiscountAmount: input.lineDiscountAmount,
            allocatedOrderDiscountAmount: input.allocatedOrderDiscountAmount,
            allocatedPromotionDiscountAmount: input.allocatedPromotionDiscountAmount,
            taxInclusive: input.taxInclusive,
            taxRatePercent: input.taxRatePercent,
          })

    if (!effectiveMin.found || !effectiveMin.effectiveMinimumPrice) {
      if (effectiveMin.missingBehavior === 'WARN') {
        return {
          effectiveMinimumPrice: null,
          sourceScope: 'NONE',
          ruleId: null,
          netUnitPricePreTax,
          isViolation: false,
          shortfallAmount: '0.0000',
          action: 'WARN_MISSING',
          warnings: ['No Minimum Selling Price configured for this product/variant.'],
          requiresApproval: false,
        }
      }
      if (effectiveMin.missingBehavior === 'BLOCK') {
        return {
          effectiveMinimumPrice: null,
          sourceScope: 'NONE',
          ruleId: null,
          netUnitPricePreTax,
          isViolation: true,
          shortfallAmount: '0.0000',
          action: 'BLOCK_MISSING',
          warnings: ['Minimum Selling Price is required before selling this item.'],
          requiresApproval: false,
        }
      }
      return {
        effectiveMinimumPrice: null,
        sourceScope: 'NONE',
        ruleId: null,
        netUnitPricePreTax,
        isViolation: false,
        shortfallAmount: '0.0000',
        action: 'PASS',
        warnings: [],
        requiresApproval: false,
      }
    }

    // Free gift line handling
    if (input.isGiftLine && policy.freeItemMinPricePolicy === 'EXEMPT_APPROVED_PROMO') {
      return {
        effectiveMinimumPrice: effectiveMin.effectiveMinimumPrice,
        sourceScope: effectiveMin.sourceScope,
        ruleId: effectiveMin.ruleId,
        netUnitPricePreTax,
        isViolation: false,
        shortfallAmount: '0.0000',
        action: 'PASS',
        warnings: [],
        requiresApproval: false,
      }
    }

    const floorEval = evaluateMinimumPriceFloor(
      netUnitPricePreTax,
      effectiveMin.effectiveMinimumPrice
    )

    if (!floorEval.isViolation) {
      return {
        effectiveMinimumPrice: effectiveMin.effectiveMinimumPrice,
        sourceScope: effectiveMin.sourceScope,
        ruleId: effectiveMin.ruleId,
        netUnitPricePreTax,
        isViolation: false,
        shortfallAmount: '0.0000',
        action: 'PASS',
        warnings: [],
        requiresApproval: false,
      }
    }

    if (input.hasApprovedException) {
      return {
        effectiveMinimumPrice: effectiveMin.effectiveMinimumPrice,
        sourceScope: effectiveMin.sourceScope,
        ruleId: effectiveMin.ruleId,
        netUnitPricePreTax,
        isViolation: true,
        shortfallAmount: floorEval.shortfallAmount,
        action: 'APPROVED_EXCEPTION',
        warnings: ['Below minimum selling price authorized via approved exception.'],
        requiresApproval: false,
      }
    }

    const hasBundleFreeUnits =
      input.bundleFreeQuantity != null && toDecimal(input.bundleFreeQuantity).greaterThan(0)

    const hasPromoDiscount =
      toDecimal(input.allocatedPromotionDiscountAmount ?? 0).greaterThan(0) ||
      Boolean(input.isGiftLine) ||
      hasBundleFreeUnits

    if (hasPromoDiscount && policy.minPricePromoInteraction === 'ALLOW_BELOW_MIN_WITH_PROMO') {
      const prePromoNetUnitPricePreTax =
        input.bundlePaidUnitPrice != null &&
        input.bundlePaidQuantity != null &&
        input.bundleFreeQuantity != null
          ? allocateBundleNetUnitPrice({
              paidUnitPrice: input.bundlePaidUnitPrice,
              paidQuantity: input.bundlePaidQuantity,
              freeQuantity: 0,
              additionalDiscountAmount: input.allocatedOrderDiscountAmount ?? 0,
            })
          : calculateNetUnitSellingPricePreTax({
              unitPrice: input.unitPrice,
              quantity: input.quantity,
              lineDiscountAmount: input.lineDiscountAmount,
              allocatedOrderDiscountAmount: input.allocatedOrderDiscountAmount,
              allocatedPromotionDiscountAmount: 0,
              taxInclusive: input.taxInclusive,
              taxRatePercent: input.taxRatePercent,
            })

      const prePromoFloorEval = evaluateMinimumPriceFloor(
        prePromoNetUnitPricePreTax,
        effectiveMin.effectiveMinimumPrice
      )

      if (!prePromoFloorEval.isViolation) {
        return {
          effectiveMinimumPrice: effectiveMin.effectiveMinimumPrice,
          sourceScope: effectiveMin.sourceScope,
          ruleId: effectiveMin.ruleId,
          netUnitPricePreTax,
          isViolation: true,
          shortfallAmount: floorEval.shortfallAmount,
          action: 'ALLOWED_PROMO_BELOW_MIN',
          warnings: [
            `Net unit price (${netUnitPricePreTax}) is below minimum selling price (${effectiveMin.effectiveMinimumPrice}) by ${floorEval.shortfallAmount}, allowed because promotion discount caused the shortfall (pre-promo price: ${prePromoNetUnitPricePreTax}).`,
          ],
          requiresApproval: false,
        }
      }
    }

    if (hasPromoDiscount && !input.hasManualOverride) {
      if (policy.minPricePromoInteraction === 'CAP_AT_MINIMUM') {
        return {
          effectiveMinimumPrice: effectiveMin.effectiveMinimumPrice,
          sourceScope: effectiveMin.sourceScope,
          ruleId: effectiveMin.ruleId,
          netUnitPricePreTax,
          isViolation: true,
          shortfallAmount: floorEval.shortfallAmount,
          action: 'CAP_AT_MINIMUM',
          warnings: [
            `Promotion discount capped at minimum selling price (${effectiveMin.effectiveMinimumPrice}).`,
          ],
          requiresApproval: false,
        }
      }
      if (policy.minPricePromoInteraction === 'EXCLUDE_PROMO') {
        return {
          effectiveMinimumPrice: effectiveMin.effectiveMinimumPrice,
          sourceScope: effectiveMin.sourceScope,
          ruleId: effectiveMin.ruleId,
          netUnitPricePreTax,
          isViolation: true,
          shortfallAmount: floorEval.shortfallAmount,
          action: 'EXCLUDE_PROMO',
          warnings: [
            `Promotion excluded because net unit price (${netUnitPricePreTax}) falls below minimum (${effectiveMin.effectiveMinimumPrice}).`,
          ],
          requiresApproval: false,
        }
      }
    }

    if (effectiveMin.requiresApprovalBelow) {
      return {
        effectiveMinimumPrice: effectiveMin.effectiveMinimumPrice,
        sourceScope: effectiveMin.sourceScope,
        ruleId: effectiveMin.ruleId,
        netUnitPricePreTax,
        isViolation: true,
        shortfallAmount: floorEval.shortfallAmount,
        action: 'APPROVAL_REQUIRED',
        warnings: [
          `Net unit price (${netUnitPricePreTax}) is below minimum selling price (${effectiveMin.effectiveMinimumPrice}) by ${floorEval.shortfallAmount}. Approval required.`,
        ],
        requiresApproval: true,
      }
    }

    return {
      effectiveMinimumPrice: effectiveMin.effectiveMinimumPrice,
      sourceScope: effectiveMin.sourceScope,
      ruleId: effectiveMin.ruleId,
      netUnitPricePreTax,
      isViolation: true,
      shortfallAmount: floorEval.shortfallAmount,
      action: 'BLOCK_HARD',
      warnings: [
        `Net unit price (${netUnitPricePreTax}) is below non-overridable minimum selling price (${effectiveMin.effectiveMinimumPrice}).`,
      ],
      requiresApproval: false,
    }
  }

  /**
   * Scans active/draft Price List Items for configured prices below effective minimum selling prices.
   */
  async scanPriceListConflicts(
    companyId: string | bigint,
    priceListVersionId?: string | null
  ): Promise<PriceListMinConflictDTO[]> {
    const p = prisma as any
    if (
      typeof p.minimumSellingPrice?.findMany !== 'function' ||
      typeof p.priceListItem?.findMany !== 'function'
    ) {
      return []
    }

    const companyIdBig = BigInt(String(companyId))
    const items = await prisma.priceListItem.findMany({
      where: {
        isActive: true,
        ...(priceListVersionId ? { priceListVersionId: BigInt(priceListVersionId) } : {}),
        version: {
          priceList: { companyId: companyIdBig, status: 'ACTIVE', archivedAt: null },
        },
      },
      include: {
        version: {
          include: { priceList: { select: { id: true, code: true, name: true } } },
        },
      },
      take: 300,
    })

    const conflicts: PriceListMinConflictDTO[] = []
    for (const item of items) {
      const eff = await this.resolveEffectiveMinimumPrice({
        companyId: companyIdBig,
        productId: item.productId.toString(),
        productVariantId: item.productVariantId?.toString() ?? null,
        targetUomId: item.unitOfMeasureId.toString(),
        targetCurrencyId: Number(item.version.currencyId),
      })
      if (!eff.found || !eff.effectiveMinimumPrice) continue
      const floor = evaluateMinimumPriceFloor(
        item.unitPrice.toString(),
        eff.effectiveMinimumPrice
      )
      if (floor.isViolation) {
        conflicts.push({
          priceListItemId: item.id.toString(),
          priceListId: item.version.priceList.id.toString(),
          priceListCode: item.version.priceList.code,
          priceListName: item.version.priceList.name,
          versionNumber: Number(item.version.versionNumber),
          productId: item.productId.toString(),
          productVariantId: item.productVariantId?.toString() ?? null,
          configuredUnitPrice: formatDecimal4(item.unitPrice.toString()),
          effectiveMinimumPrice: eff.effectiveMinimumPrice,
          shortfallAmount: floor.shortfallAmount,
        })
      }
    }

    return conflicts
  }
}

export const minimumSellingPriceService = new MinimumSellingPriceService()
