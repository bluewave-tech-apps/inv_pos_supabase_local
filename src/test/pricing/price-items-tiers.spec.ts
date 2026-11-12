/**
 * Vitest: Product & Variant Price Management with UOM Compatibility & Quantity Tiers
 * User Story: US2
 * Feature: 012-price-list-engine
 */

import { describe, it, expect } from 'vitest'
import {
  CreatePriceItemRequestSchema,
  QuantityTierInputSchema,
} from '@/modules/pricing/schemas/price-item.schema'
import {
  validateQuantityTiersContinuity,
  isQuantityInTier,
  calculateLineTotal,
} from '@/modules/pricing/utils/pricing-math'

describe('User Story 2: Price Items & Quantity Tiers Validation', () => {
  it('should validate CreatePriceItemRequestSchema correctly', () => {
    // Valid item with base product price
    const validProduct = CreatePriceItemRequestSchema.safeParse({
      versionId: '1',
      productId: '100',
      unitOfMeasureId: '5',
      unitPrice: '50.0000',
      quantityTiers: [],
    })
    expect(validProduct.success).toBe(true)

    // Valid item with variant override
    const validVariant = CreatePriceItemRequestSchema.safeParse({
      versionId: '1',
      productId: '100',
      productVariantId: '205',
      unitOfMeasureId: '5',
      unitPrice: '60.0000',
    })
    expect(validVariant.success).toBe(true)

    // Negative price should be rejected
    const negativePrice = CreatePriceItemRequestSchema.safeParse({
      versionId: '1',
      productId: '100',
      unitOfMeasureId: '5',
      unitPrice: '-10.0000',
    })
    expect(negativePrice.success).toBe(false)
  })

  it('should validate continuous non-overlapping quantity tiers', () => {
    // Valid 3-tier structure: [1, 10), [10, 50), [50, infinity)
    const validTiers = [
      { minQuantity: '1.0000', maxQuantity: '10.0000' },
      { minQuantity: '10.0000', maxQuantity: '50.0000' },
      { minQuantity: '50.0000', maxQuantity: null },
    ]
    const validRes = validateQuantityTiersContinuity(validTiers)
    expect(validRes.isValid).toBe(true)

    // Overlapping tiers: Tier 1 is [1, 15) and Tier 2 starts at 10.0000
    const overlappingTiers = [
      { minQuantity: '1.0000', maxQuantity: '15.0000' },
      { minQuantity: '10.0000', maxQuantity: '50.0000' },
    ]
    const overlapRes = validateQuantityTiersContinuity(overlappingTiers)
    expect(overlapRes.isValid).toBe(false)
    expect(overlapRes.error).toContain('overlap')

    // Invalid zero min
    const zeroMinTiers = [
      { minQuantity: '0.0000', maxQuantity: '10.0000' },
    ]
    const zeroRes = validateQuantityTiersContinuity(zeroMinTiers)
    expect(zeroRes.isValid).toBe(false)
    expect(zeroRes.error).toContain('greater than zero')

    // Invalid max <= min
    const invertedTiers = [
      { minQuantity: '20.0000', maxQuantity: '10.0000' },
    ]
    const invertedRes = validateQuantityTiersContinuity(invertedTiers)
    expect(invertedRes.isValid).toBe(false)
    expect(invertedRes.error).toContain('greater than minimum')

    // Infinite max on non-final tier
    const prematureInfinity = [
      { minQuantity: '1.0000', maxQuantity: null },
      { minQuantity: '10.0000', maxQuantity: '50.0000' },
    ]
    const prematureRes = validateQuantityTiersContinuity(prematureInfinity)
    expect(prematureRes.isValid).toBe(false)
    expect(prematureRes.error).toContain('final tier')
  })

  it('should evaluate isQuantityInTier boundaries strictly [min, max)', () => {
    // Range [10, 50)
    expect(isQuantityInTier('9.9999', '10.0000', '50.0000')).toBe(false)
    expect(isQuantityInTier('10.0000', '10.0000', '50.0000')).toBe(true)
    expect(isQuantityInTier('25.5000', '10.0000', '50.0000')).toBe(true)
    expect(isQuantityInTier('49.9999', '10.0000', '50.0000')).toBe(true)
    expect(isQuantityInTier('50.0000', '10.0000', '50.0000')).toBe(false) // Exclusive upper bound!

    // Unbounded range [50, infinity)
    expect(isQuantityInTier('49.9999', '50.0000', null)).toBe(false)
    expect(isQuantityInTier('50.0000', '50.0000', null)).toBe(true)
    expect(isQuantityInTier('1000.0000', '50.0000', null)).toBe(true)
  })

  it('should calculate accurate decimal line totals', () => {
    expect(calculateLineTotal('50.0000', '3.0000')).toBe('150.0000')
    expect(calculateLineTotal('45.5000', '12.0000')).toBe('546.0000')
    expect(calculateLineTotal('0.0000', '10.0000')).toBe('0.0000')
  })
})
