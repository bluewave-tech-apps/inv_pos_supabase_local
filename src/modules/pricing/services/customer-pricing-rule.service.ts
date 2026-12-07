/**
 * Customer-Specific & Customer-Group Pricing Rule Service
 * Feature: 022-sales-pricing-channels (US2: T026)
 *
 * Manages negotiated customer & customer-group pricing rules with:
 * - Immutable append-only version history (`customer_pricing_rule_versions`)
 * - Overlap/conflict detection
 * - Batched cart lookup (zero N+1 queries)
 * - Deterministic specificity ranking:
 *     1. Customer + Variant
 *     2. Customer + Product
 *     3. Customer Group + Variant
 *     4. Customer Group + Product
 *   Tie-break: priority DESC -> channel-scoped > global -> validFrom DESC
 *   Unresolved differing-price tie -> CONFLICT
 */

import Decimal from 'decimal.js'
import { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/db/prisma'
import {
  createCustomerPricingRuleSchema,
  updateCustomerPricingRuleSchema,
} from '../schemas/advanced-pricing.schema'
import { formatDecimal4, toDecimal } from '../utils/pricing-math'
import { priceChangeAuditService } from './price-change-audit.service'
import type {
  CustomerPricingMethod,
  CustomerPricingRuleDTO,
  CustomerPricingRuleVersionDTO,
} from '../types/advanced-pricing.types'

export class CustomerPricingConflictError extends Error {
  constructor(
    message: string,
    public readonly conflictingRuleIds: string[]
  ) {
    super(message)
    this.name = 'CustomerPricingConflictError'
  }
}

export interface CustomerRuleResolutionOutcome {
  status: 'MATCHED' | 'NO_MATCH' | 'CONFLICT'
  rule?: CustomerPricingRuleDTO
  computedUnitPrice?: string
  specificityTier?: 1 | 2 | 3 | 4
  conflictReason?: string
  conflictingRuleIds?: string[]
}

function mapRuleDto(row: any): CustomerPricingRuleDTO {
  return {
    id: row.id.toString(),
    companyId: row.companyId.toString(),
    customerId: row.customerId ? row.customerId.toString() : null,
    customerName: row.customer?.name ?? null,
    customerGroupId: row.customerGroupId ? row.customerGroupId.toString() : null,
    customerGroupName: row.customerGroup?.name ?? null,
    priceListId: row.priceListId ? row.priceListId.toString() : null,
    priceListName: row.priceList?.name ?? null,
    salesChannelId: row.salesChannelId ?? null,
    salesChannelCode: row.salesChannel?.code ?? null,
    salesChannelName: row.salesChannel?.name ?? null,
    productId: row.productId.toString(),
    productCode: row.product?.productCode ?? null,
    productName: row.product?.name ?? null,
    productVariantId: row.productVariantId ? row.productVariantId.toString() : null,
    variantSku: row.productVariant?.sku ?? null,
    unitOfMeasureId: row.unitOfMeasureId.toString(),
    unitOfMeasureCode: row.unitOfMeasure?.code ?? null,
    currencyId: Number(row.currencyId),
    currencyCode: row.currency?.code ?? null,
    pricingMethod: row.pricingMethod as CustomerPricingMethod,
    fixedPrice: row.fixedPrice != null ? formatDecimal4(row.fixedPrice.toString()) : null,
    discountPercent:
      row.discountPercent != null ? formatDecimal4(row.discountPercent.toString()) : null,
    discountAmount:
      row.discountAmount != null ? formatDecimal4(row.discountAmount.toString()) : null,
    minQuantity: formatDecimal4(row.minQuantity.toString()),
    maxQuantity: row.maxQuantity != null ? formatDecimal4(row.maxQuantity.toString()) : null,
    priority: Number(row.priority),
    validFrom: new Date(row.validFrom).toISOString(),
    validTo: row.validTo ? new Date(row.validTo).toISOString() : null,
    approvalStatus: row.approvalStatus,
    versionNumber: Number(row.versionNumber),
    isActive: Boolean(row.isActive),
    notes: row.notes ?? null,
    createdAt: row.createdAt ? new Date(row.createdAt).toISOString() : undefined,
    updatedAt: row.updatedAt ? new Date(row.updatedAt).toISOString() : undefined,
  }
}

export function computeRulePriceFromReference(
  rule: Pick<
    CustomerPricingRuleDTO,
    'pricingMethod' | 'fixedPrice' | 'discountPercent' | 'discountAmount'
  >,
  referenceUnitPrice: string | number | Decimal
): string {
  const ref = toDecimal(referenceUnitPrice)
  if (rule.pricingMethod === 'FIXED_PRICE') {
    return formatDecimal4(toDecimal(rule.fixedPrice ?? '0'))
  }
  if (rule.pricingMethod === 'PERCENT_DISCOUNT') {
    const pct = toDecimal(rule.discountPercent ?? '0')
    const discounted = ref.times(new Decimal(1).minus(pct.dividedBy(100)))
    return formatDecimal4(Decimal.max(0, discounted))
  }
  const amt = toDecimal(rule.discountAmount ?? '0')
  return formatDecimal4(Decimal.max(0, ref.minus(amt)))
}

export class CustomerPricingRuleService {
  private static readonly RULE_INCLUDE = {
    customer: { select: { id: true, name: true } },
    customerGroup: { select: { id: true, name: true } },
    priceList: { select: { id: true, name: true } },
    salesChannel: { select: { id: true, code: true, name: true } },
    product: { select: { id: true, productCode: true, name: true } },
    productVariant: { select: { id: true, sku: true } },
    unitOfMeasure: { select: { id: true, code: true } },
    currency: { select: { id: true, code: true } },
  } as const

  async listRules(
    companyId: string | bigint,
    filters?: {
      customerId?: string | null
      customerGroupId?: string | null
      productId?: string | null
      salesChannelId?: string | null
      activeOnly?: boolean
    }
  ): Promise<CustomerPricingRuleDTO[]> {
    const p = prisma as any
    if (typeof p.customerPricingRule?.findMany !== 'function') return []

    const rows = await p.customerPricingRule.findMany({
      where: {
        companyId: BigInt(String(companyId)),
        ...(filters?.customerId ? { customerId: BigInt(filters.customerId) } : {}),
        ...(filters?.customerGroupId ? { customerGroupId: BigInt(filters.customerGroupId) } : {}),
        ...(filters?.productId ? { productId: BigInt(filters.productId) } : {}),
        ...(filters?.salesChannelId ? { salesChannelId: filters.salesChannelId } : {}),
        ...(filters?.activeOnly ? { isActive: true } : {}),
      },
      include: CustomerPricingRuleService.RULE_INCLUDE,
      orderBy: [{ priority: 'desc' }, { updatedAt: 'desc' }],
    })

    return rows.map(mapRuleDto)
  }

  async detectOverlaps(params: {
    companyId: string | bigint
    excludeRuleId?: string | bigint
    customerId?: string | null
    customerGroupId?: string | null
    salesChannelId?: string | null
    productId: string
    productVariantId?: string | null
    unitOfMeasureId: string
    minQuantity: string
    maxQuantity?: string | null
    priority: number
    validFrom: Date
    validTo?: Date | null
  }): Promise<CustomerPricingRuleDTO[]> {
    const p = prisma as any
    if (typeof p.customerPricingRule?.findMany !== 'function') return []

    const candidates = await p.customerPricingRule.findMany({
      where: {
        companyId: BigInt(String(params.companyId)),
        isActive: true,
        approvalStatus: { in: ['APPROVED', 'PENDING_APPROVAL'] },
        customerId: params.customerId ? BigInt(params.customerId) : null,
        customerGroupId: params.customerGroupId ? BigInt(params.customerGroupId) : null,
        salesChannelId: params.salesChannelId ?? null,
        productId: BigInt(params.productId),
        productVariantId: params.productVariantId ? BigInt(params.productVariantId) : null,
        unitOfMeasureId: BigInt(params.unitOfMeasureId),
        priority: params.priority,
        ...(params.excludeRuleId ? { id: { not: BigInt(String(params.excludeRuleId)) } } : {}),
      },
      include: CustomerPricingRuleService.RULE_INCLUDE,
    })

    const minQ = toDecimal(params.minQuantity)
    const maxQ = params.maxQuantity ? toDecimal(params.maxQuantity) : null

    return candidates
      .filter((c: any) => {
        // Date overlap
        const cStart = new Date(c.validFrom).getTime()
        const cEnd = c.validTo ? new Date(c.validTo).getTime() : Number.POSITIVE_INFINITY
        const pStart = params.validFrom.getTime()
        const pEnd = params.validTo ? params.validTo.getTime() : Number.POSITIVE_INFINITY
        if (pStart > cEnd || cStart > pEnd) return false

        // Quantity overlap
        const cMin = toDecimal(c.minQuantity.toString())
        const cMax = c.maxQuantity ? toDecimal(c.maxQuantity.toString()) : null
        if (maxQ && cMin.greaterThan(maxQ)) return false
        if (cMax && minQ.greaterThan(cMax)) return false
        return true
      })
      .map(mapRuleDto)
  }

  private async appendVersionInTx(
    tx: Prisma.TransactionClient,
    rule: any,
    changeAction: string,
    actorEmployeeId: bigint | null,
    notes?: string | null
  ) {
    const txAny = tx as any
    if (typeof txAny.customerPricingRuleVersion?.create !== 'function') return

    await txAny.customerPricingRuleVersion.create({
      data: {
        ruleId: rule.id,
        companyId: rule.companyId,
        versionNumber: rule.versionNumber,
        changeAction,
        actorEmployeeId,
        notes: notes ?? null,
        snapshotPayload: {
          id: rule.id.toString(),
          customerId: rule.customerId?.toString() ?? null,
          customerGroupId: rule.customerGroupId?.toString() ?? null,
          salesChannelId: rule.salesChannelId ?? null,
          productId: rule.productId.toString(),
          productVariantId: rule.productVariantId?.toString() ?? null,
          unitOfMeasureId: rule.unitOfMeasureId.toString(),
          currencyId: rule.currencyId,
          pricingMethod: rule.pricingMethod,
          fixedPrice: rule.fixedPrice?.toString() ?? null,
          discountPercent: rule.discountPercent?.toString() ?? null,
          discountAmount: rule.discountAmount?.toString() ?? null,
          minQuantity: rule.minQuantity.toString(),
          maxQuantity: rule.maxQuantity?.toString() ?? null,
          priority: rule.priority,
          validFrom: new Date(rule.validFrom).toISOString(),
          validTo: rule.validTo ? new Date(rule.validTo).toISOString() : null,
          approvalStatus: rule.approvalStatus,
          isActive: rule.isActive,
        },
      },
    })
  }

  async createRule(params: {
    companyId: string | bigint
    actorEmployeeId: string | bigint
    data: unknown
    allowOverlap?: boolean
  }): Promise<CustomerPricingRuleDTO> {
    const parsed = createCustomerPricingRuleSchema.parse(params.data)
    const companyIdBig = BigInt(String(params.companyId))
    const actorId = BigInt(String(params.actorEmployeeId))
    const validFrom = parsed.validFrom ? new Date(parsed.validFrom) : new Date()
    const validTo = parsed.validTo ? new Date(parsed.validTo) : null

    if (!params.allowOverlap) {
      const overlaps = await this.detectOverlaps({
        companyId: companyIdBig,
        customerId: parsed.customerId ?? null,
        customerGroupId: parsed.customerGroupId ?? null,
        salesChannelId: parsed.salesChannelId ?? null,
        productId: parsed.productId,
        productVariantId: parsed.productVariantId ?? null,
        unitOfMeasureId: parsed.unitOfMeasureId,
        minQuantity: parsed.minQuantity,
        maxQuantity: parsed.maxQuantity ?? null,
        priority: parsed.priority,
        validFrom,
        validTo,
      })
      if (overlaps.length > 0) {
        throw new CustomerPricingConflictError(
          `Overlapping active customer pricing rule exists (IDs: ${overlaps.map((o) => o.id).join(', ')}). Adjust priority, dates, or quantity range.`,
          overlaps.map((o) => o.id)
        )
      }
    }

    const p = prisma as any
    const setting =
      typeof p.pricingSetting?.findUnique === 'function'
        ? await p.pricingSetting.findUnique({
            where: { companyId: companyIdBig },
            select: { customerPricingRequiresApproval: true },
          })
        : null

    const approvalStatus = setting?.customerPricingRequiresApproval ? 'PENDING_APPROVAL' : 'APPROVED'

    const created = await prisma.$transaction(async (tx) => {
      const txAny = tx as any
      const row = await txAny.customerPricingRule.create({
        data: {
          companyId: companyIdBig,
          customerId: parsed.customerId ? BigInt(parsed.customerId) : null,
          customerGroupId: parsed.customerGroupId ? BigInt(parsed.customerGroupId) : null,
          priceListId: parsed.priceListId ? BigInt(parsed.priceListId) : null,
          salesChannelId: parsed.salesChannelId ?? null,
          productId: BigInt(parsed.productId),
          productVariantId: parsed.productVariantId ? BigInt(parsed.productVariantId) : null,
          unitOfMeasureId: BigInt(parsed.unitOfMeasureId),
          currencyId: parsed.currencyId,
          pricingMethod: parsed.pricingMethod,
          fixedPrice: parsed.fixedPrice ? new Prisma.Decimal(formatDecimal4(parsed.fixedPrice)) : null,
          discountPercent:
            parsed.discountPercent != null
              ? new Prisma.Decimal(formatDecimal4(parsed.discountPercent))
              : null,
          discountAmount:
            parsed.discountAmount != null
              ? new Prisma.Decimal(formatDecimal4(parsed.discountAmount))
              : null,
          minQuantity: new Prisma.Decimal(formatDecimal4(parsed.minQuantity)),
          maxQuantity: parsed.maxQuantity
            ? new Prisma.Decimal(formatDecimal4(parsed.maxQuantity))
            : null,
          priority: parsed.priority,
          validFrom,
          validTo,
          approvalStatus,
          versionNumber: 1,
          isActive: parsed.isActive,
          notes: parsed.notes ?? null,
          createdByEmployeeId: actorId,
          updatedByEmployeeId: actorId,
          approvedByEmployeeId: approvalStatus === 'APPROVED' ? actorId : null,
          approvedAt: approvalStatus === 'APPROVED' ? new Date() : null,
        },
        include: CustomerPricingRuleService.RULE_INCLUDE,
      })

      await this.appendVersionInTx(tx, row, 'CREATED', actorId, parsed.notes)
      await priceChangeAuditService.recordEventInTx(tx, {
        companyId: companyIdBig,
        eventType: 'PRICING_RULE_CHANGED',
        actorEmployeeId: actorId,
        salesChannelId: row.salesChannelId ?? null,
        customerId: row.customerId ?? null,
        productId: row.productId ?? null,
        productVariantId: row.productVariantId ?? null,
        customerPricingRuleId: row.id,
        requestedPrice: row.fixedPrice?.toString() ?? null,
        discountPercent: row.discountPercent?.toString() ?? null,
        overrideReason: parsed.notes ?? 'Customer pricing rule created',
      })
      return row
    })

    return mapRuleDto(created)
  }

  async updateRule(params: {
    companyId: string | bigint
    actorEmployeeId: string | bigint
    data: unknown
  }): Promise<CustomerPricingRuleDTO> {
    const parsed = updateCustomerPricingRuleSchema.parse(params.data)
    const companyIdBig = BigInt(String(params.companyId))
    const actorId = BigInt(String(params.actorEmployeeId))
    const ruleId = BigInt(parsed.id)

    const updated = await prisma.$transaction(async (tx) => {
      const txAny = tx as any
      const existing = await txAny.customerPricingRule.findFirst({
        where: { id: ruleId, companyId: companyIdBig },
      })
      if (!existing) {
        throw new Error(`Customer pricing rule #${parsed.id} not found.`)
      }

      const row = await txAny.customerPricingRule.update({
        where: { id: ruleId },
        data: {
          ...(parsed.salesChannelId !== undefined ? { salesChannelId: parsed.salesChannelId } : {}),
          ...(parsed.pricingMethod !== undefined ? { pricingMethod: parsed.pricingMethod } : {}),
          ...(parsed.fixedPrice !== undefined
            ? {
                fixedPrice: parsed.fixedPrice
                  ? new Prisma.Decimal(formatDecimal4(parsed.fixedPrice))
                  : null,
              }
            : {}),
          ...(parsed.discountPercent !== undefined
            ? {
                discountPercent:
                  parsed.discountPercent != null
                    ? new Prisma.Decimal(formatDecimal4(parsed.discountPercent))
                    : null,
              }
            : {}),
          ...(parsed.discountAmount !== undefined
            ? {
                discountAmount:
                  parsed.discountAmount != null
                    ? new Prisma.Decimal(formatDecimal4(parsed.discountAmount))
                    : null,
              }
            : {}),
          ...(parsed.minQuantity !== undefined
            ? { minQuantity: new Prisma.Decimal(formatDecimal4(parsed.minQuantity)) }
            : {}),
          ...(parsed.maxQuantity !== undefined
            ? {
                maxQuantity: parsed.maxQuantity
                  ? new Prisma.Decimal(formatDecimal4(parsed.maxQuantity))
                  : null,
              }
            : {}),
          ...(parsed.priority !== undefined ? { priority: parsed.priority } : {}),
          ...(parsed.validFrom !== undefined ? { validFrom: new Date(parsed.validFrom) } : {}),
          ...(parsed.validTo !== undefined
            ? { validTo: parsed.validTo ? new Date(parsed.validTo) : null }
            : {}),
          ...(parsed.isActive !== undefined ? { isActive: parsed.isActive } : {}),
          ...(parsed.notes !== undefined ? { notes: parsed.notes } : {}),
          versionNumber: { increment: 1 },
          updatedByEmployeeId: actorId,
        },
        include: CustomerPricingRuleService.RULE_INCLUDE,
      })

      await this.appendVersionInTx(tx, row, 'UPDATED', actorId, parsed.notes)
      await priceChangeAuditService.recordEventInTx(tx, {
        companyId: companyIdBig,
        eventType: 'PRICING_RULE_CHANGED',
        actorEmployeeId: actorId,
        salesChannelId: row.salesChannelId ?? null,
        customerId: row.customerId ?? null,
        productId: row.productId ?? null,
        productVariantId: row.productVariantId ?? null,
        customerPricingRuleId: row.id,
        previousPrice: existing.fixedPrice?.toString() ?? null,
        finalPrice: row.fixedPrice?.toString() ?? null,
        discountPercent: row.discountPercent?.toString() ?? null,
        overrideReason: parsed.notes ?? 'Customer pricing rule updated',
      })
      return row
    })

    return mapRuleDto(updated)
  }

  async deactivateRule(params: {
    companyId: string | bigint
    actorEmployeeId: string | bigint
    ruleId: string
    notes?: string
  }): Promise<CustomerPricingRuleDTO> {
    const companyIdBig = BigInt(String(params.companyId))
    const actorId = BigInt(String(params.actorEmployeeId))
    const idBig = BigInt(params.ruleId)

    const updated = await prisma.$transaction(async (tx) => {
      const txAny = tx as any
      const existing = await txAny.customerPricingRule.findFirst({
        where: { id: idBig, companyId: companyIdBig },
      })
      if (!existing) {
        throw new Error(`Customer pricing rule #${params.ruleId} not found.`)
      }

      const row = await txAny.customerPricingRule.update({
        where: { id: idBig },
        data: {
          isActive: false,
          versionNumber: { increment: 1 },
          updatedByEmployeeId: actorId,
        },
        include: CustomerPricingRuleService.RULE_INCLUDE,
      })
      await this.appendVersionInTx(tx, row, 'DEACTIVATED', actorId, params.notes)
      await priceChangeAuditService.recordEventInTx(tx, {
        companyId: companyIdBig,
        eventType: 'PRICING_RULE_CHANGED',
        actorEmployeeId: actorId,
        salesChannelId: row.salesChannelId ?? null,
        customerId: row.customerId ?? null,
        productId: row.productId ?? null,
        productVariantId: row.productVariantId ?? null,
        customerPricingRuleId: row.id,
        overrideReason: params.notes ?? 'Customer pricing rule deactivated',
      })
      return row
    })

    return mapRuleDto(updated)
  }

  async getRuleHistory(
    companyId: string | bigint,
    ruleId: string
  ): Promise<CustomerPricingRuleVersionDTO[]> {
    const p = prisma as any
    if (typeof p.customerPricingRuleVersion?.findMany !== 'function') return []

    const rows = await p.customerPricingRuleVersion.findMany({
      where: {
        companyId: BigInt(String(companyId)),
        ruleId: BigInt(ruleId),
      },
      include: {
        actorEmployee: { select: { firstName: true, lastName: true } },
      },
      orderBy: [{ versionNumber: 'desc' }],
    })

    return rows.map((r: any) => ({
      id: r.id.toString(),
      ruleId: r.ruleId.toString(),
      companyId: r.companyId.toString(),
      versionNumber: Number(r.versionNumber),
      changeAction: r.changeAction,
      snapshotPayload: (r.snapshotPayload as Record<string, unknown>) ?? {},
      actorEmployeeId: r.actorEmployeeId ? r.actorEmployeeId.toString() : null,
      actorName: r.actorEmployee
        ? `${r.actorEmployee.firstName} ${r.actorEmployee.lastName}`.trim()
        : null,
      notes: r.notes ?? null,
      createdAt: new Date(r.createdAt).toISOString(),
    }))
  }

  /**
   * Batch lookup of all potentially matching active approved CustomerPricingRules for a cart
   * (zero N+1 queries).
   */
  async findApplicableRulesBatch(params: {
    companyId: string | bigint
    customerId?: string | null
    customerGroupIds?: string[]
    productIds: string[]
    salesChannelId?: string | null
    at: Date
  }): Promise<CustomerPricingRuleDTO[]> {
    const p = prisma as any
    if (typeof p.customerPricingRule?.findMany !== 'function') return []
    if (!params.customerId && (!params.customerGroupIds || params.customerGroupIds.length === 0)) {
      return []
    }
    if (params.productIds.length === 0) return []

    const orTargets: any[] = []
    if (params.customerId) {
      orTargets.push({ customerId: BigInt(params.customerId) })
    }
    if (params.customerGroupIds && params.customerGroupIds.length > 0) {
      orTargets.push({
        customerGroupId: { in: params.customerGroupIds.map((id) => BigInt(id)) },
      })
    }

    const rows = await p.customerPricingRule.findMany({
      where: {
        companyId: BigInt(String(params.companyId)),
        isActive: true,
        approvalStatus: 'APPROVED',
        productId: { in: params.productIds.map((id) => BigInt(id)) },
        validFrom: { lte: params.at },
        OR: [{ validTo: null }, { validTo: { gte: params.at } }],
        AND: [
          { OR: orTargets },
          ...(params.salesChannelId
            ? [{ OR: [{ salesChannelId: null }, { salesChannelId: params.salesChannelId }] }]
            : [{ salesChannelId: null }]),
        ],
      },
      include: CustomerPricingRuleService.RULE_INCLUDE,
    })

    return rows.map(mapRuleDto)
  }

  /**
   * Pure deterministic resolver over pre-fetched candidate CustomerPricingRuleDTOs.
   * Precedence:
   *   1: Customer + Variant
   *   2: Customer + Product (variantId = null)
   *   3: Customer Group + Variant
   *   4: Customer Group + Product (variantId = null)
   */
  resolveBestCustomerRule(
    candidateRules: CustomerPricingRuleDTO[],
    ctx: {
      customerId?: string | null
      customerGroupIds?: string[]
      productId: string
      variantId?: string | null
      unitOfMeasureId?: string | null
      salesChannelId?: string | null
      quantity: string
      referenceBasePrice: string
      at?: Date
    }
  ): CustomerRuleResolutionOutcome {
    const atMs = (ctx.at ?? new Date()).getTime()
    const qty = toDecimal(ctx.quantity)
    const groupSet = new Set(ctx.customerGroupIds ?? [])

    interface ScoredRule {
      rule: CustomerPricingRuleDTO
      tier: 1 | 2 | 3 | 4
      channelSpecificScore: number
      validFromMs: number
      computedPrice: string
    }

    const scored: ScoredRule[] = []

    for (const rule of candidateRules) {
      if (!rule.isActive || rule.approvalStatus !== 'APPROVED') continue
      if (String(rule.productId) !== String(ctx.productId)) continue

      // Validity window
      const fromMs = new Date(rule.validFrom).getTime()
      const toMs = rule.validTo ? new Date(rule.validTo).getTime() : Number.POSITIVE_INFINITY
      if (atMs < fromMs || atMs > toMs) continue

      // Quantity bounds
      if (qty.lessThan(toDecimal(rule.minQuantity))) continue
      if (rule.maxQuantity != null && qty.greaterThan(toDecimal(rule.maxQuantity))) continue

      // Channel filter
      if (rule.salesChannelId && rule.salesChannelId !== ctx.salesChannelId) continue

      // UOM match (if rule UOM matches or caller didn't constrain)
      if (ctx.unitOfMeasureId && String(rule.unitOfMeasureId) !== String(ctx.unitOfMeasureId)) {
        continue
      }

      const matchesCustomer =
        Boolean(ctx.customerId) &&
        rule.customerId != null &&
        String(rule.customerId) === String(ctx.customerId)

      const matchesGroup =
        rule.customerGroupId != null && groupSet.has(String(rule.customerGroupId))

      if (!matchesCustomer && !matchesGroup) continue

      const matchesExactVariant =
        Boolean(ctx.variantId) &&
        rule.productVariantId != null &&
        String(rule.productVariantId) === String(ctx.variantId)
      const matchesBaseProduct = rule.productVariantId == null

      if (!matchesExactVariant && !matchesBaseProduct) continue

      let tier: 1 | 2 | 3 | 4
      if (matchesCustomer && matchesExactVariant) tier = 1
      else if (matchesCustomer && matchesBaseProduct) tier = 2
      else if (matchesGroup && matchesExactVariant) tier = 3
      else tier = 4

      scored.push({
        rule,
        tier,
        channelSpecificScore: rule.salesChannelId ? 1 : 0,
        validFromMs: fromMs,
        computedPrice: computeRulePriceFromReference(rule, ctx.referenceBasePrice),
      })
    }

    if (scored.length === 0) {
      return { status: 'NO_MATCH' }
    }

    scored.sort((a, b) => {
      if (a.tier !== b.tier) return a.tier - b.tier
      if (a.rule.priority !== b.rule.priority) return b.rule.priority - a.rule.priority
      if (a.channelSpecificScore !== b.channelSpecificScore) {
        return b.channelSpecificScore - a.channelSpecificScore
      }
      return b.validFromMs - a.validFromMs
    })

    const top = scored[0]
    const tied = scored.filter(
      (s) =>
        s.tier === top.tier &&
        s.rule.priority === top.rule.priority &&
        s.channelSpecificScore === top.channelSpecificScore &&
        s.validFromMs === top.validFromMs
    )

    const distinctPrices = new Set(tied.map((t) => t.computedPrice))
    if (distinctPrices.size > 1) {
      return {
        status: 'CONFLICT',
        conflictReason: `Conflicting customer pricing rules (${tied.map((t) => t.rule.id).join(', ')}) match with identical specificity and priority.`,
        conflictingRuleIds: tied.map((t) => t.rule.id),
      }
    }

    return {
      status: 'MATCHED',
      rule: top.rule,
      computedUnitPrice: top.computedPrice,
      specificityTier: top.tier,
    }
  }
}

export const customerPricingRuleService = new CustomerPricingRuleService()
