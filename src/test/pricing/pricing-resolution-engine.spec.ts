/**
 * Vitest: Centralized Real-Time Pricing Resolution Engine
 * User Story: US4
 * Feature: 012-price-list-engine
 */

import { describe, it, expect, vi } from 'vitest'
import { PricingResolutionService } from '@/modules/pricing/services/pricing-resolution.service'
import { PriceListAssignmentService } from '@/modules/pricing/services/price-list-assignment.service'
import { VersionSelectorService } from '@/modules/pricing/services/version-selector.service'
import { ItemPriceResolverService } from '@/modules/pricing/services/item-price-resolver.service'
import { QuantityTierEvaluatorService } from '@/modules/pricing/services/quantity-tier-evaluator.service'
import { PricingSnapshotService } from '@/modules/pricing/services/pricing-snapshot.service'
import type {
  PricingResolutionContext,
  PriceListAssignmentDTO,
  PriceListVersionDTO,
  PriceListItemDTO,
} from '@/modules/pricing/types/pricing.types'

describe('User Story 4: Centralized Pricing Resolution Engine', () => {
  it('should resolve exact variant price when configured', async () => {
    const context: PricingResolutionContext = {
      companyId: '1',
      productId: '10',
      variantId: '101',
      unitOfMeasureId: '2',
      quantity: '5.0000',
      customerId: 'CUST-1',
      transactionTimestamp: '2026-06-15T10:00:00Z',
    }

    const mockAssignment: PriceListAssignmentDTO = {
      id: '1',
      companyId: '1',
      priceListId: '100',
      priceListCode: 'VIP-RETAIL',
      priceListName: 'VIP Retail Price List',
      scopeType: 'CUSTOMER',
      targetId: 'CUST-1',
      specificityRank: 700,
      priority: 1,
      validFrom: '2026-01-01T00:00:00Z',
      isActive: true,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    }

    const mockVersion: PriceListVersionDTO = {
      id: '50',
      priceListId: '100',
      versionNumber: 2,
      currencyId: '1',
      currencyCode: 'EGP',
      status: 'PUBLISHED',
      effectiveFrom: '2026-01-01T00:00:00Z',
      taxInclusive: false,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    }

    const mockItem: PriceListItemDTO = {
      id: '99',
      priceListVersionId: '50',
      productId: '10',
      productVariantId: '101',
      unitOfMeasureId: '2',
      unitPrice: '85.0000',
      isActive: true,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    }

    vi.spyOn(PriceListAssignmentService, 'getCandidateAssignmentsForContext').mockResolvedValueOnce([mockAssignment])
    vi.spyOn(VersionSelectorService, 'selectEffectiveVersion').mockResolvedValueOnce(mockVersion)
    vi.spyOn(ItemPriceResolverService, 'resolveItemPrice').mockResolvedValueOnce({
      item: mockItem,
      priceSource: 'VARIANT',
    })

    const result = await PricingResolutionService.resolvePrice(context)

    expect(result.status).toBe('RESOLVED')
    expect(result.finalUnitPrice).toBe('85.0000')
    expect(result.priceSource).toBe('VARIANT')
    expect(result.priceListCode).toBe('VIP-RETAIL')
    expect(result.versionNumber).toBe(2)
    expect(result.snapshot).toBeDefined()
    expect(result.snapshot?.finalUnitPrice).toBe('85.0000')
  })

  it('should fall back to base product price when variant is unpriced and fallback enabled', async () => {
    const context: PricingResolutionContext = {
      companyId: '1',
      productId: '10',
      variantId: '102', // Unpriced variant
      unitOfMeasureId: '2',
      quantity: '2.0000',
    }

    const mockAssignment: PriceListAssignmentDTO = {
      id: '2',
      companyId: '1',
      priceListId: '100',
      priceListCode: 'GENERAL-RETAIL',
      priceListName: 'General Retail',
      scopeType: 'COMPANY',
      specificityRank: 100,
      priority: 1,
      validFrom: '2026-01-01T00:00:00Z',
      isActive: true,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    }

    const mockVersion: PriceListVersionDTO = {
      id: '50',
      priceListId: '100',
      versionNumber: 1,
      currencyId: '1',
      currencyCode: 'EGP',
      status: 'PUBLISHED',
      effectiveFrom: '2026-01-01T00:00:00Z',
      taxInclusive: false,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    }

    const mockBaseItem: PriceListItemDTO = {
      id: '100',
      priceListVersionId: '50',
      productId: '10',
      productVariantId: null, // Base product price
      unitOfMeasureId: '2',
      unitPrice: '100.0000',
      isActive: true,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    }

    vi.spyOn(PriceListAssignmentService, 'getCandidateAssignmentsForContext').mockResolvedValueOnce([mockAssignment])
    vi.spyOn(VersionSelectorService, 'selectEffectiveVersion').mockResolvedValueOnce(mockVersion)
    vi.spyOn(ItemPriceResolverService, 'resolveItemPrice').mockResolvedValueOnce({
      item: mockBaseItem,
      priceSource: 'PRODUCT_FALLBACK',
    })

    const result = await PricingResolutionService.resolvePrice(context)

    expect(result.status).toBe('RESOLVED')
    expect(result.finalUnitPrice).toBe('100.0000')
    expect(result.priceSource).toBe('PRODUCT_FALLBACK')
    expect(result.snapshot?.priceSource).toBe('PRODUCT_FALLBACK')
  })

  it('should apply volume discount tier when quantity crosses threshold', async () => {
    const itemWithTiers: PriceListItemDTO = {
      id: '120',
      priceListVersionId: '50',
      productId: '20',
      unitOfMeasureId: '1',
      unitPrice: '50.0000',
      isActive: true,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
      quantityTiers: [
        {
          id: 't1',
          priceListItemId: '120',
          tierSequence: 1,
          minQuantity: '1.0000',
          maxQuantity: '10.0000',
          unitPrice: '50.0000',
          createdAt: '',
          updatedAt: '',
        },
        {
          id: 't2',
          priceListItemId: '120',
          tierSequence: 2,
          minQuantity: '10.0000',
          maxQuantity: '50.0000',
          unitPrice: '45.0000', // Volume discount
          createdAt: '',
          updatedAt: '',
        },
        {
          id: 't3',
          priceListItemId: '120',
          tierSequence: 3,
          minQuantity: '50.0000',
          maxQuantity: null,
          unitPrice: '40.0000', // Bulk discount
          createdAt: '',
          updatedAt: '',
        },
      ],
    }

    // Purchase Qty: 25 -> Should qualify for Tier 2 ($45.0000)
    const tierEval = QuantityTierEvaluatorService.evaluateTier(itemWithTiers, '25.0000', true)
    expect(tierEval.hasTierApplied).toBe(true)
    expect(tierEval.finalUnitPrice).toBe('45.0000')
    expect(tierEval.matchedTier?.id).toBe('t2')

    // Purchase Qty: 100 -> Should qualify for Tier 3 ($40.0000)
    const tierEvalBulk = QuantityTierEvaluatorService.evaluateTier(itemWithTiers, '100.0000', true)
    expect(tierEvalBulk.hasTierApplied).toBe(true)
    expect(tierEvalBulk.finalUnitPrice).toBe('40.0000')
    expect(tierEvalBulk.matchedTier?.id).toBe('t3')
  })
})
