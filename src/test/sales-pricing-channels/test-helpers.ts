/**
 * Shared Vitest Fixture & Factory Helpers for Feature 022
 * (Sales Settings, Advanced Pricing Rules & Sales Channel Enhancements)
 */

import { randomUUID } from 'node:crypto'
import type {
  CustomerPricingRuleDTO,
  MinimumSellingPriceDTO,
  PriceOverridePolicyDTO,
  UnifiedPricingContextInput,
} from '@/modules/pricing/types/advanced-pricing.types'

export function createTestUuid(): string {
  return randomUUID()
}

export function buildOverridePolicyFixture(
  overrides: Partial<PriceOverridePolicyDTO> = {}
): PriceOverridePolicyDTO {
  return {
    id: overrides.id ?? '1',
    companyId: overrides.companyId ?? '1',
    scopeType: overrides.scopeType ?? 'COMPANY',
    salesChannelId: overrides.salesChannelId ?? null,
    roleId: overrides.roleId ?? null,
    employeeId: overrides.employeeId ?? null,
    categoryId: overrides.categoryId ?? null,
    productId: overrides.productId ?? null,
    productVariantId: overrides.productVariantId ?? null,
    maxDiscountPercent: overrides.maxDiscountPercent ?? '5.0000',
    maxAbsoluteReduction: overrides.maxAbsoluteReduction ?? null,
    allowPriceIncrease: overrides.allowPriceIncrease ?? false,
    allowPriceDecrease: overrides.allowPriceDecrease ?? true,
    isHardCap: overrides.isHardCap ?? false,
    requireReason: overrides.requireReason ?? true,
    requireApprovalAboveLimit: overrides.requireApprovalAboveLimit ?? true,
    approvalPolicyId: overrides.approvalPolicyId ?? null,
    validFrom: overrides.validFrom ?? '2026-01-01T00:00:00.000Z',
    validTo: overrides.validTo ?? null,
    isActive: overrides.isActive ?? true,
  }
}

export function buildCustomerPricingRuleFixture(
  overrides: Partial<CustomerPricingRuleDTO> = {}
): CustomerPricingRuleDTO {
  return {
    id: overrides.id ?? '1',
    companyId: overrides.companyId ?? '1',
    customerId: 'customerId' in overrides ? overrides.customerId : '100',
    customerGroupId: 'customerGroupId' in overrides ? overrides.customerGroupId : null,
    priceListId: 'priceListId' in overrides ? overrides.priceListId : null,
    salesChannelId: 'salesChannelId' in overrides ? overrides.salesChannelId : null,
    productId: overrides.productId ?? '500',
    productVariantId: 'productVariantId' in overrides ? overrides.productVariantId : null,
    unitOfMeasureId: overrides.unitOfMeasureId ?? '1',
    currencyId: overrides.currencyId ?? 1,
    pricingMethod: overrides.pricingMethod ?? 'FIXED_PRICE',
    fixedPrice: 'fixedPrice' in overrides ? overrides.fixedPrice : '850.0000',
    discountPercent: 'discountPercent' in overrides ? overrides.discountPercent : null,
    discountAmount: 'discountAmount' in overrides ? overrides.discountAmount : null,
    minQuantity: overrides.minQuantity ?? '1.0000',
    maxQuantity: 'maxQuantity' in overrides ? overrides.maxQuantity : null,
    priority: overrides.priority ?? 10,
    validFrom: overrides.validFrom ?? '2026-01-01T00:00:00.000Z',
    validTo: 'validTo' in overrides ? overrides.validTo : null,
    approvalStatus: overrides.approvalStatus ?? 'APPROVED',
    versionNumber: overrides.versionNumber ?? 1,
    isActive: overrides.isActive ?? true,
    notes: 'notes' in overrides ? overrides.notes : null,
  }
}

export function buildMinimumSellingPriceFixture(
  overrides: Partial<MinimumSellingPriceDTO> = {}
): MinimumSellingPriceDTO {
  return {
    id: overrides.id ?? '1',
    companyId: overrides.companyId ?? '1',
    productId: overrides.productId ?? '500',
    productVariantId: overrides.productVariantId ?? null,
    salesChannelId: overrides.salesChannelId ?? null,
    unitOfMeasureId: overrides.unitOfMeasureId ?? '1',
    currencyId: overrides.currencyId ?? 1,
    minSellingPrice: overrides.minSellingPrice ?? '900.0000',
    allowVariantOverride: overrides.allowVariantOverride ?? true,
    requiresApprovalBelow: overrides.requiresApprovalBelow ?? true,
    approvalPolicyId: overrides.approvalPolicyId ?? null,
    effectiveFrom: overrides.effectiveFrom ?? '2026-01-01T00:00:00.000Z',
    effectiveTo: overrides.effectiveTo ?? null,
    isActive: overrides.isActive ?? true,
  }
}

export function buildUnifiedPricingContextFixture(
  overrides: Partial<UnifiedPricingContextInput> = {}
): UnifiedPricingContextInput {
  return {
    companyId: overrides.companyId ?? '1',
    actorEmployeeId: overrides.actorEmployeeId ?? '10',
    salesChannelId: overrides.salesChannelId ?? createTestUuid(),
    branchId: overrides.branchId ?? '1',
    warehouseId: overrides.warehouseId ?? null,
    storeId: overrides.storeId ?? null,
    posTerminalId: overrides.posTerminalId ?? null,
    customerId: overrides.customerId ?? '100',
    customerGroupIds: overrides.customerGroupIds ?? [],
    currencyId: overrides.currencyId ?? 1,
    currencyCode: overrides.currencyCode ?? 'EGP',
    transactionDate: overrides.transactionDate ?? '2026-12-01T10:00:00.000Z',
    couponCodes: overrides.couponCodes ?? [],
    promotionCodes: overrides.promotionCodes ?? [],
    existingOrderId: overrides.existingOrderId ?? null,
    evaluatePromotions: overrides.evaluatePromotions ?? false,
    lines: overrides.lines ?? [
      {
        lineId: 'line-1',
        productId: '500',
        variantId: null,
        unitOfMeasureId: '1',
        quantity: '1.0000',
      },
    ],
  }
}
