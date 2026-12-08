/**
 * Shared Vitest Factories, Multi-Company Fixtures & Decimal Assertion Helpers
 * Feature: 023-tax-management-module
 */

import { expect } from 'vitest'
import { Decimal } from '@/lib/math/decimal'
import type {
  ResolvedTaxItem,
  TaxCalculationLineInput,
  TaxCalculationRequest,
  TaxRoundingConfig,
} from '@/modules/taxes/types/tax.types'

export function expectDecimalEqual(actual: string | number | Decimal, expected: string | number | Decimal) {
  const a = new Decimal(actual.toString())
  const b = new Decimal(expected.toString())
  expect(a.equals(b), `Expected ${a.toString()} to equal ${b.toString()}`).toBe(true)
}

export function buildTaxRoundingConfigFixture(
  overrides: Partial<TaxRoundingConfig> = {},
): TaxRoundingConfig {
  return {
    roundingMethod: overrides.roundingMethod ?? 'HALF_UP',
    roundingPrecision: overrides.roundingPrecision ?? 2,
    roundingLevel: overrides.roundingLevel ?? 'LINE',
  }
}

export function buildResolvedTaxItemFixture(
  overrides: Partial<ResolvedTaxItem> = {},
): ResolvedTaxItem {
  return {
    taxId: overrides.taxId ?? '1',
    taxRateId: overrides.taxRateId ?? '1',
    taxGroupId: overrides.taxGroupId ?? null,
    taxRuleId: overrides.taxRuleId ?? null,
    taxExemptionId: overrides.taxExemptionId ?? null,
    taxCode: overrides.taxCode ?? 'VAT14',
    taxName: overrides.taxName ?? 'Standard VAT 14%',
    taxTypeCode: overrides.taxTypeCode ?? 'VAT',
    taxCategoryId: overrides.taxCategoryId ?? 1,
    calculationMethod: overrides.calculationMethod ?? 'PERCENTAGE',
    rate: overrides.rate ?? '14.000000',
    fixedAmount: overrides.fixedAmount ?? null,
    isCompound: overrides.isCompound ?? false,
    calculationSequence: overrides.calculationSequence ?? 100,
    effectiveFrom: overrides.effectiveFrom ?? '2026-01-01',
    effectiveTo: overrides.effectiveTo ?? null,
    source: overrides.source ?? 'PRODUCT',
    isExempt: overrides.isExempt ?? false,
    exemptionCertificateNumber: overrides.exemptionCertificateNumber ?? null,
  }
}

export function buildTaxCalculationLineFixture(
  overrides: Partial<TaxCalculationLineInput> = {},
): TaxCalculationLineInput {
  return {
    lineId: overrides.lineId ?? 'line-1',
    productId: overrides.productId ?? '1',
    productVariantId: overrides.productVariantId ?? null,
    productCategoryId: overrides.productCategoryId ?? null,
    quantity: overrides.quantity ?? '1.0000',
    unitPrice: overrides.unitPrice ?? '100.0000',
    lineDiscountAmount: overrides.lineDiscountAmount ?? '0.0000',
    pricingModeOverride: overrides.pricingModeOverride ?? null,
    isGiftLine: overrides.isGiftLine ?? false,
    manualTaxOverride: overrides.manualTaxOverride ?? null,
  }
}

export function buildTaxCalculationRequestFixture(
  overrides: Partial<TaxCalculationRequest> = {},
): TaxCalculationRequest {
  return {
    companyId: overrides.companyId ?? '1',
    transactionDate: overrides.transactionDate ?? '2026-12-08',
    transactionType: overrides.transactionType ?? 'POS_SALE',
    currencyCode: overrides.currencyCode ?? 'EGP',
    customerId: overrides.customerId ?? null,
    customerGroupId: overrides.customerGroupId ?? null,
    salesChannelId: overrides.salesChannelId ?? null,
    branchId: overrides.branchId ?? null,
    orderLevelDiscountAmount: overrides.orderLevelDiscountAmount ?? '0.0000',
    lines: overrides.lines ?? [buildTaxCalculationLineFixture()],
  }
}
