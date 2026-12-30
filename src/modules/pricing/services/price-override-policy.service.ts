/**
 * Multi-Scope Price Override Policy Service
 * Feature: 022-sales-pricing-channels (US3: T036)
 *
 * Precedence:
 *   PRODUCT_VARIANT (700) > PRODUCT (600) > PRODUCT_CATEGORY (500)
 *   > USER (400) > ROLE (300) > SALES_CHANNEL (200) > COMPANY (100)
 * With hard-cap monotonicity (`isHardCap = true` clamps lower-level widening).
 */

import Decimal from 'decimal.js'
import { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/db/prisma'
import {
  createPriceOverridePolicySchema,
  updatePriceOverridePolicySchema,
} from '../schemas/advanced-pricing.schema'
import {
  calculateOverrideDelta,
  computeApprovalContextHash,
  resolveEffectiveOverridePolicy,
} from '../utils/pricing-governance-math'
import { formatDecimal4, toDecimal } from '../utils/pricing-math'
import { priceChangeAuditService } from './price-change-audit.service'
import type {
  EffectiveOverridePolicySummary,
  OverridePolicyScopeType,
  OverrideValidationStatus,
  PriceOverridePolicyDTO,
} from '../types/advanced-pricing.types'

function mapPolicyDto(row: any): PriceOverridePolicyDTO {
  return {
    id: row.id.toString(),
    companyId: row.companyId.toString(),
    scopeType: row.scopeType as OverridePolicyScopeType,
    salesChannelId: row.salesChannelId ?? null,
    salesChannelCode: row.salesChannel?.code ?? null,
    salesChannelName: row.salesChannel?.name ?? null,
    roleId: row.roleId ?? null,
    roleKey: row.role?.key ?? null,
    roleName: row.role?.name ?? null,
    employeeId: row.employeeId ? row.employeeId.toString() : null,
    employeeName: row.employee
      ? `${row.employee.firstName} ${row.employee.lastName}`.trim()
      : null,
    categoryId: row.categoryId ? row.categoryId.toString() : null,
    categoryName: row.category?.name ?? null,
    productId: row.productId ? row.productId.toString() : null,
    productCode: row.product?.productCode ?? null,
    productName: row.product?.name ?? null,
    productVariantId: row.productVariantId ? row.productVariantId.toString() : null,
    variantSku: row.productVariant?.sku ?? null,
    maxDiscountPercent: formatDecimal4(row.maxDiscountPercent.toString()),
    maxAbsoluteReduction:
      row.maxAbsoluteReduction != null
        ? formatDecimal4(row.maxAbsoluteReduction.toString())
        : null,
    allowPriceIncrease: Boolean(row.allowPriceIncrease),
    allowPriceDecrease: Boolean(row.allowPriceDecrease),
    isHardCap: Boolean(row.isHardCap),
    requireReason: Boolean(row.requireReason),
    requireApprovalAboveLimit: Boolean(row.requireApprovalAboveLimit),
    approvalPolicyId: row.approvalPolicyId ?? null,
    validFrom: new Date(row.validFrom).toISOString(),
    validTo: row.validTo ? new Date(row.validTo).toISOString() : null,
    isActive: Boolean(row.isActive),
    createdAt: row.createdAt ? new Date(row.createdAt).toISOString() : undefined,
    updatedAt: row.updatedAt ? new Date(row.updatedAt).toISOString() : undefined,
  }
}

export interface ValidateLineOverrideInput {
  companyId: string | bigint
  employeeId: string | bigint
  roleIds?: string[]
  salesChannelId?: string | null
  categoryId?: string | null
  productId: string
  variantId?: string | null
  customerId?: string | null
  quantity: string
  unitOfMeasureId: string
  currencyId: number | string
  referenceUnitPrice: string
  requestedUnitPrice: string
  overrideReason?: string | null
  existingApprovedContextHash?: string | null
  existingApprovalExpiresAt?: Date | string | null
  existingApprovalConsumedAt?: Date | string | null
  legacyFallbackMaxDiscountPercent?: string | number | null
  isPosChannel?: boolean
  at?: Date
}

export interface ValidateLineOverrideResult {
  status: OverrideValidationStatus
  direction: 'INCREASE' | 'DECREASE' | 'NONE'
  referenceUnitPrice: string
  requestedUnitPrice: string
  discountPercent: string
  increasePercent: string
  varianceAmount: string
  absoluteReduction: string
  approvalContextHash: string
  effectivePolicy: EffectiveOverridePolicySummary
  requiresApproval: boolean
  reason?: string
  blockingError?: string
}

export class PriceOverridePolicyService {
  private static readonly INCLUDE = {
    salesChannel: { select: { code: true, name: true } },
    role: { select: { key: true, name: true } },
    employee: { select: { firstName: true, lastName: true } },
    category: { select: { name: true } },
    product: { select: { productCode: true, name: true } },
    productVariant: { select: { sku: true } },
  } as const

  async listPolicies(companyId: string | bigint): Promise<PriceOverridePolicyDTO[]> {
    const p = prisma as any
    if (typeof p.priceOverridePolicy?.findMany !== 'function') return []

    const rows = await p.priceOverridePolicy.findMany({
      where: { companyId: BigInt(String(companyId)) },
      include: PriceOverridePolicyService.INCLUDE,
      orderBy: [{ isActive: 'desc' }, { updatedAt: 'desc' }],
    })
    return rows.map(mapPolicyDto)
  }

  async createPolicy(params: {
    companyId: string | bigint
    actorEmployeeId: string | bigint
    data: unknown
  }): Promise<PriceOverridePolicyDTO> {
    const parsed = createPriceOverridePolicySchema.parse(params.data)
    const p = prisma as any

    const created = await p.priceOverridePolicy.create({
      data: {
        companyId: BigInt(String(params.companyId)),
        scopeType: parsed.scopeType,
        salesChannelId: parsed.salesChannelId ?? null,
        roleId: parsed.roleId ?? null,
        employeeId: parsed.employeeId ? BigInt(parsed.employeeId) : null,
        categoryId: parsed.categoryId ? BigInt(parsed.categoryId) : null,
        productId: parsed.productId ? BigInt(parsed.productId) : null,
        productVariantId: parsed.productVariantId ? BigInt(parsed.productVariantId) : null,
        maxDiscountPercent: new Prisma.Decimal(formatDecimal4(parsed.maxDiscountPercent)),
        maxAbsoluteReduction:
          parsed.maxAbsoluteReduction != null
            ? new Prisma.Decimal(formatDecimal4(parsed.maxAbsoluteReduction))
            : null,
        allowPriceIncrease: parsed.allowPriceIncrease,
        allowPriceDecrease: parsed.allowPriceDecrease,
        isHardCap: parsed.isHardCap,
        requireReason: parsed.requireReason,
        requireApprovalAboveLimit: parsed.requireApprovalAboveLimit,
        approvalPolicyId: parsed.approvalPolicyId ?? null,
        validFrom: parsed.validFrom ? new Date(parsed.validFrom) : new Date(),
        validTo: parsed.validTo ? new Date(parsed.validTo) : null,
        isActive: parsed.isActive,
        createdByEmployeeId: BigInt(String(params.actorEmployeeId)),
        updatedByEmployeeId: BigInt(String(params.actorEmployeeId)),
      },
      include: PriceOverridePolicyService.INCLUDE,
    })

    await priceChangeAuditService.recordEvent({
      companyId: params.companyId,
      eventType: 'PRICING_RULE_CHANGED',
      actorEmployeeId: params.actorEmployeeId,
      salesChannelId: created.salesChannelId ?? null,
      productId: created.productId ?? null,
      productVariantId: created.productVariantId ?? null,
      discountPercent: created.maxDiscountPercent?.toString() ?? null,
      overrideReason: `Override policy created (${created.scopeType})`,
    })

    return mapPolicyDto(created)
  }

  async updatePolicy(params: {
    companyId: string | bigint
    actorEmployeeId: string | bigint
    data: unknown
  }): Promise<PriceOverridePolicyDTO> {
    const parsed = updatePriceOverridePolicySchema.parse(params.data)
    const p = prisma as any
    const idBig = BigInt(parsed.id)
    const existing = await p.priceOverridePolicy.findFirst({
      where: { id: idBig, companyId: BigInt(String(params.companyId)) },
    })
    if (!existing) {
      throw new Error(`Price override policy #${parsed.id} not found.`)
    }

    const updated = await p.priceOverridePolicy.update({
      where: { id: idBig },
      data: {
        ...(parsed.maxDiscountPercent !== undefined
          ? { maxDiscountPercent: new Prisma.Decimal(formatDecimal4(parsed.maxDiscountPercent)) }
          : {}),
        ...(parsed.maxAbsoluteReduction !== undefined
          ? {
              maxAbsoluteReduction:
                parsed.maxAbsoluteReduction != null
                  ? new Prisma.Decimal(formatDecimal4(parsed.maxAbsoluteReduction))
                  : null,
            }
          : {}),
        ...(parsed.allowPriceIncrease !== undefined
          ? { allowPriceIncrease: parsed.allowPriceIncrease }
          : {}),
        ...(parsed.allowPriceDecrease !== undefined
          ? { allowPriceDecrease: parsed.allowPriceDecrease }
          : {}),
        ...(parsed.isHardCap !== undefined ? { isHardCap: parsed.isHardCap } : {}),
        ...(parsed.requireReason !== undefined ? { requireReason: parsed.requireReason } : {}),
        ...(parsed.requireApprovalAboveLimit !== undefined
          ? { requireApprovalAboveLimit: parsed.requireApprovalAboveLimit }
          : {}),
        ...(parsed.approvalPolicyId !== undefined
          ? { approvalPolicyId: parsed.approvalPolicyId }
          : {}),
        ...(parsed.validFrom !== undefined ? { validFrom: new Date(parsed.validFrom) } : {}),
        ...(parsed.validTo !== undefined
          ? { validTo: parsed.validTo ? new Date(parsed.validTo) : null }
          : {}),
        ...(parsed.isActive !== undefined ? { isActive: parsed.isActive } : {}),
        updatedByEmployeeId: BigInt(String(params.actorEmployeeId)),
      },
      include: PriceOverridePolicyService.INCLUDE,
    })

    await priceChangeAuditService.recordEvent({
      companyId: params.companyId,
      eventType: 'PRICING_RULE_CHANGED',
      actorEmployeeId: params.actorEmployeeId,
      salesChannelId: updated.salesChannelId ?? null,
      productId: updated.productId ?? null,
      productVariantId: updated.productVariantId ?? null,
      discountPercent: updated.maxDiscountPercent?.toString() ?? null,
      overrideReason:
        parsed.isActive === false
          ? `Override policy #${parsed.id} deactivated`
          : `Override policy #${parsed.id} updated`,
    })

    return mapPolicyDto(updated)
  }

  async deactivatePolicy(params: {
    companyId: string | bigint
    actorEmployeeId: string | bigint
    policyId: string
  }): Promise<PriceOverridePolicyDTO> {
    return this.updatePolicy({
      companyId: params.companyId,
      actorEmployeeId: params.actorEmployeeId,
      data: { id: params.policyId, isActive: false },
    })
  }

  /**
   * Resolves the effective override policy for an employee/role/channel/product context
   * with hard-cap security monotonicity and legacy fallback when no policies exist.
   */
  async resolveEffectivePolicyForContext(params: {
    companyId: string | bigint
    employeeId: string | bigint
    roleIds?: string[]
    salesChannelId?: string | null
    categoryId?: string | null
    productId?: string | null
    productVariantId?: string | null
    legacyFallbackMaxDiscountPercent?: string | number | null
    at?: Date
  }): Promise<EffectiveOverridePolicySummary> {
    const companyIdBig = BigInt(String(params.companyId))
    const empIdStr = String(params.employeeId)
    // Non-numeric employee identifiers (e.g. legacy/external IDs) cannot match DB-scoped rows
    const empIdBig: bigint | null = /^\d+$/.test(empIdStr) ? BigInt(empIdStr) : null
    const now = params.at ?? new Date()
    const p = prisma as any

    // Resolve employee active roleIds if omitted
    let roleIds = params.roleIds ? [...params.roleIds] : []
    if (
      roleIds.length === 0 &&
      empIdBig !== null &&
      typeof p.employeeRoleAssignment?.findMany === 'function'
    ) {
      try {
        const assigns = await p.employeeRoleAssignment.findMany({
          where: {
            employeeId: empIdBig,
            status: 'ACTIVE',
            effectiveFrom: { lte: now },
            OR: [{ effectiveTo: null }, { effectiveTo: { gte: now } }],
          },
          select: { roleId: true },
        })
        roleIds = assigns.map((a: any) => String(a.roleId))
      } catch {
        // Ignore in partial mocks
      }
    }

    let matchingPolicies: PriceOverridePolicyDTO[] = []
    if (typeof p.priceOverridePolicy?.findMany === 'function') {
      try {
        const allActive = await p.priceOverridePolicy.findMany({
          where: {
            companyId: companyIdBig,
            isActive: true,
            validFrom: { lte: now },
            OR: [{ validTo: null }, { validTo: { gte: now } }],
          },
        })

        matchingPolicies = (allActive as any[])
          .filter((pol) => {
            switch (pol.scopeType) {
              case 'COMPANY':
                return true
              case 'SALES_CHANNEL':
                return Boolean(params.salesChannelId && pol.salesChannelId === params.salesChannelId)
              case 'ROLE':
                return Boolean(pol.roleId && roleIds.includes(String(pol.roleId)))
              case 'USER':
                return Boolean(pol.employeeId && String(pol.employeeId) === empIdStr)
              case 'PRODUCT_CATEGORY':
                return Boolean(
                  params.categoryId &&
                    pol.categoryId &&
                    String(pol.categoryId) === String(params.categoryId)
                )
              case 'PRODUCT':
                return Boolean(
                  params.productId &&
                    pol.productId &&
                    String(pol.productId) === String(params.productId)
                )
              case 'PRODUCT_VARIANT':
                return Boolean(
                  params.productVariantId &&
                    pol.productVariantId &&
                    String(pol.productVariantId) === String(params.productVariantId)
                )
              default:
                return false
            }
          })
          .map(mapPolicyDto)
      } catch {
        matchingPolicies = []
      }
    }

    const resolved = resolveEffectiveOverridePolicy(matchingPolicies)
    if (resolved) {
      return resolved
    }

    // Legacy fallback when company has no PriceOverridePolicy rows
    let allowOverride = true
    let requireReason = true
    let legacyMaxPct = params.legacyFallbackMaxDiscountPercent ?? null

    if (typeof p.pricingSetting?.findUnique === 'function') {
      try {
        const ps = await p.pricingSetting.findUnique({
          where: { companyId: companyIdBig },
          select: { allowPriceOverride: true, requirePriceOverrideReason: true },
        })
        if (ps) {
          allowOverride = Boolean(ps.allowPriceOverride)
          requireReason = Boolean(ps.requirePriceOverrideReason)
        }
      } catch {
        // Ignore
      }
    }

    if (legacyMaxPct == null && typeof p.salesPolicy?.findFirst === 'function') {
      try {
        const sp = await p.salesPolicy.findFirst({
          where: {
            companyId: companyIdBig,
            isActive: true,
            ...(params.salesChannelId
              ? { OR: [{ salesChannelId: params.salesChannelId }, { salesChannelId: null }] }
              : { salesChannelId: null }),
          },
          orderBy: { salesChannelId: 'desc' },
          select: { maxUnapprovedDiscountPercent: true },
        })
        if (sp?.maxUnapprovedDiscountPercent != null) {
          legacyMaxPct = sp.maxUnapprovedDiscountPercent.toString()
        }
      } catch {
        // Ignore
      }
    }

    return {
      winningPolicyId: null,
      winningScopeType: 'LEGACY_FALLBACK',
      effectiveMaxDiscountPercent: formatDecimal4(legacyMaxPct ?? '10.0000'),
      effectiveMaxAbsoluteReduction: null,
      allowPriceIncrease: allowOverride,
      allowPriceDecrease: allowOverride,
      requireReason,
      requireApprovalAboveLimit: true,
      approvalPolicyId: null,
      hardCapApplied: false,
      hardCapSources: [],
      evaluatedPolicyCount: 0,
    }
  }

  /**
   * Validates a requested line unit price against the server-resolved reference price
   * and effective override policy, producing a line-bound SHA-256 context hash.
   */
  async validateLineOverride(
    input: ValidateLineOverrideInput
  ): Promise<ValidateLineOverrideResult> {
    const delta = calculateOverrideDelta(input.referenceUnitPrice, input.requestedUnitPrice)
    const approvalContextHash = computeApprovalContextHash({
      companyId: input.companyId.toString(),
      customerId: input.customerId ?? null,
      salesChannelId: input.salesChannelId ?? null,
      productId: input.productId,
      variantId: input.variantId ?? null,
      quantity: input.quantity,
      unitOfMeasureId: input.unitOfMeasureId,
      currencyId: input.currencyId,
      requestedUnitPrice: delta.requestedPrice,
    })

    const effectivePolicy = await this.resolveEffectivePolicyForContext({
      companyId: input.companyId,
      employeeId: input.employeeId,
      roleIds: input.roleIds,
      salesChannelId: input.salesChannelId,
      categoryId: input.categoryId,
      productId: input.productId,
      productVariantId: input.variantId,
      legacyFallbackMaxDiscountPercent: input.legacyFallbackMaxDiscountPercent,
      at: input.at,
    })

    if (delta.direction === 'NONE') {
      return {
        status: 'NONE',
        direction: 'NONE',
        referenceUnitPrice: delta.referencePrice,
        requestedUnitPrice: delta.requestedPrice,
        discountPercent: '0.0000',
        increasePercent: '0.0000',
        varianceAmount: '0.0000',
        absoluteReduction: '0.0000',
        approvalContextHash,
        effectivePolicy,
        requiresApproval: false,
      }
    }

    // Check existing valid, unconsumed, context-bound approval
    if (input.existingApprovedContextHash) {
      const isExpired =
        input.existingApprovalExpiresAt != null &&
        new Date(input.existingApprovalExpiresAt).getTime() < (input.at ?? new Date()).getTime()
      const isConsumed = input.existingApprovalConsumedAt != null

      if (
        !isExpired &&
        !isConsumed &&
        input.existingApprovedContextHash === approvalContextHash
      ) {
        return {
          status: 'APPROVED',
          direction: delta.direction,
          referenceUnitPrice: delta.referencePrice,
          requestedUnitPrice: delta.requestedPrice,
          discountPercent: delta.discountPercent,
          increasePercent: delta.increasePercent,
          varianceAmount: delta.varianceAmount,
          absoluteReduction: delta.absoluteReduction,
          approvalContextHash,
          effectivePolicy,
          requiresApproval: false,
          reason: input.overrideReason ?? undefined,
        }
      }

      if (isExpired || input.existingApprovedContextHash !== approvalContextHash) {
        return {
          status: 'EXPIRED',
          direction: delta.direction,
          referenceUnitPrice: delta.referencePrice,
          requestedUnitPrice: delta.requestedPrice,
          discountPercent: delta.discountPercent,
          increasePercent: delta.increasePercent,
          varianceAmount: delta.varianceAmount,
          absoluteReduction: delta.absoluteReduction,
          approvalContextHash,
          effectivePolicy,
          requiresApproval: true,
          reason: input.overrideReason ?? undefined,
          blockingError: 'Existing approval is expired or stale due to modified line context.',
        }
      }
    }

    // Require reason check
    if (effectivePolicy.requireReason && (!input.overrideReason || !input.overrideReason.trim())) {
      return {
        status: 'BLOCKED',
        direction: delta.direction,
        referenceUnitPrice: delta.referencePrice,
        requestedUnitPrice: delta.requestedPrice,
        discountPercent: delta.discountPercent,
        increasePercent: delta.increasePercent,
        varianceAmount: delta.varianceAmount,
        absoluteReduction: delta.absoluteReduction,
        approvalContextHash,
        effectivePolicy,
        requiresApproval: false,
        blockingError: 'OVERRIDE_REASON_REQUIRED: A business reason is required for manual price overrides.',
      }
    }

    // Price Increase validation (separated from discount%)
    if (delta.direction === 'INCREASE') {
      if (!effectivePolicy.allowPriceIncrease) {
        if (effectivePolicy.requireApprovalAboveLimit) {
          return {
            status: 'APPROVAL_REQUIRED',
            direction: 'INCREASE',
            referenceUnitPrice: delta.referencePrice,
            requestedUnitPrice: delta.requestedPrice,
            discountPercent: '0.0000',
            increasePercent: delta.increasePercent,
            varianceAmount: delta.varianceAmount,
            absoluteReduction: '0.0000',
            approvalContextHash,
            effectivePolicy,
            requiresApproval: true,
            reason: input.overrideReason ?? undefined,
            blockingError: 'Manual price increases require manager approval under active policy.',
          }
        }
        return {
          status: 'BLOCKED',
          direction: 'INCREASE',
          referenceUnitPrice: delta.referencePrice,
          requestedUnitPrice: delta.requestedPrice,
          discountPercent: '0.0000',
          increasePercent: delta.increasePercent,
          varianceAmount: delta.varianceAmount,
          absoluteReduction: '0.0000',
          approvalContextHash,
          effectivePolicy,
          requiresApproval: false,
          blockingError: 'Manual price increases are prohibited by active policy.',
        }
      }

      return {
        status: 'WITHIN_LIMIT',
        direction: 'INCREASE',
        referenceUnitPrice: delta.referencePrice,
        requestedUnitPrice: delta.requestedPrice,
        discountPercent: '0.0000',
        increasePercent: delta.increasePercent,
        varianceAmount: delta.varianceAmount,
        absoluteReduction: '0.0000',
        approvalContextHash,
        effectivePolicy,
        requiresApproval: false,
        reason: input.overrideReason ?? undefined,
      }
    }

    // Price Decrease validation against maxDiscountPercent & maxAbsoluteReduction
    const discPctDec = toDecimal(delta.discountPercent)
    const maxPctDec = toDecimal(effectivePolicy.effectiveMaxDiscountPercent)
    const absRedDec = toDecimal(delta.absoluteReduction)
    const maxAbsDec =
      effectivePolicy.effectiveMaxAbsoluteReduction != null
        ? toDecimal(effectivePolicy.effectiveMaxAbsoluteReduction)
        : null

    const exceedsPercent = discPctDec.greaterThan(maxPctDec)
    const exceedsAbs = maxAbsDec !== null && absRedDec.greaterThan(maxAbsDec)

    if (!effectivePolicy.allowPriceDecrease || exceedsPercent || exceedsAbs) {
      if (effectivePolicy.requireApprovalAboveLimit) {
        return {
          status: 'APPROVAL_REQUIRED',
          direction: 'DECREASE',
          referenceUnitPrice: delta.referencePrice,
          requestedUnitPrice: delta.requestedPrice,
          discountPercent: delta.discountPercent,
          increasePercent: '0.0000',
          varianceAmount: delta.varianceAmount,
          absoluteReduction: delta.absoluteReduction,
          approvalContextHash,
          effectivePolicy,
          requiresApproval: true,
          reason: input.overrideReason ?? undefined,
          blockingError: `Price reduction (${delta.discountPercent}%) exceeds authorized override limit (${effectivePolicy.effectiveMaxDiscountPercent}%). Approval is required.`,
        }
      }

      return {
        status: 'BLOCKED',
        direction: 'DECREASE',
        referenceUnitPrice: delta.referencePrice,
        requestedUnitPrice: delta.requestedPrice,
        discountPercent: delta.discountPercent,
        increasePercent: '0.0000',
        varianceAmount: delta.varianceAmount,
        absoluteReduction: delta.absoluteReduction,
        approvalContextHash,
        effectivePolicy,
        requiresApproval: false,
        blockingError: `Price reduction (${delta.discountPercent}%) exceeds maximum allowed limit (${effectivePolicy.effectiveMaxDiscountPercent}%).`,
      }
    }

    return {
      status: 'WITHIN_LIMIT',
      direction: 'DECREASE',
      referenceUnitPrice: delta.referencePrice,
      requestedUnitPrice: delta.requestedPrice,
      discountPercent: delta.discountPercent,
      increasePercent: '0.0000',
      varianceAmount: delta.varianceAmount,
      absoluteReduction: delta.absoluteReduction,
      approvalContextHash,
      effectivePolicy,
      requiresApproval: false,
      reason: input.overrideReason ?? undefined,
    }
  }
}

export const priceOverridePolicyService = new PriceOverridePolicyService()
