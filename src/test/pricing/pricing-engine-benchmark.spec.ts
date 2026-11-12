/**
 * Vitest: Pricing Engine Performance Benchmarks (SC-001 & SC-002)
 * Feature: 012-price-list-engine
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { PricingResolutionService } from '@/modules/pricing/services/pricing-resolution.service'
import { PriceListAssignmentService } from '@/modules/pricing/services/price-list-assignment.service'
import { VersionSelectorService } from '@/modules/pricing/services/version-selector.service'
import { ItemPriceResolverService } from '@/modules/pricing/services/item-price-resolver.service'
import type {
  PricingResolutionContext,
  BulkPricingResolutionRequest,
  PriceListAssignmentDTO,
  PriceListVersionDTO,
  PriceListItemDTO,
} from '@/modules/pricing/types/pricing.types'

describe('User Story 4: Pricing Engine Performance Benchmarks', () => {
  const mockAssignment: PriceListAssignmentDTO = {
    id: '1',
    companyId: '1',
    priceListId: '100',
    priceListCode: 'RETAIL',
    priceListName: 'Retail Master',
    scopeType: 'COMPANY',
    specificityRank: 100,
    priority: 1,
    validFrom: '2026-01-01T00:00:00Z',
    isActive: true,
    createdAt: '',
    updatedAt: '',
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
    createdAt: '',
    updatedAt: '',
  }

  const mockItem: PriceListItemDTO = {
    id: '10',
    priceListVersionId: '50',
    productId: '1',
    unitOfMeasureId: '1',
    unitPrice: '50.0000',
    isActive: true,
    createdAt: '',
    updatedAt: '',
  }

  beforeEach(async () => {
    vi.spyOn(PriceListAssignmentService, 'getCandidateAssignmentsForContext').mockResolvedValue([mockAssignment])
    vi.spyOn(VersionSelectorService, 'selectEffectiveVersion').mockResolvedValue(mockVersion)
    vi.spyOn(ItemPriceResolverService, 'resolveItemPrice').mockResolvedValue({
      item: mockItem,
      priceSource: 'VARIANT',
    })
    vi.spyOn(PricingResolutionService, 'getCompanySettings').mockResolvedValue({
      id: '1',
      companyId: '1',
      variantFallbackToProduct: true,
      missingPriceBehavior: 'BLOCK_SALE',
      customerGroupPricingEnabled: true,
      quantityTiersEnabled: true,
      requireCustomerChangeConfirmation: true,
      allowPriceOverride: false,
      requirePriceOverrideReason: true,
      allowZeroPrice: false,
      offlinePricingEnabled: true,
      offlinePricingTtlHours: 24,
      defaultPriceListId: null,
      createdAt: '',
      updatedAt: '',
    })

    // Warm-up JIT and module caches before timing benchmark
    await PricingResolutionService.resolvePrice({
      companyId: '1',
      productId: '1',
      unitOfMeasureId: '1',
      quantity: '1.0000',
    })
  })

  it('SC-001: should resolve single-line item pricing in under 50ms', async () => {
    vi.spyOn(PriceListAssignmentService, 'getCandidateAssignmentsForContext').mockResolvedValue([mockAssignment])
    vi.spyOn(VersionSelectorService, 'selectEffectiveVersion').mockResolvedValue(mockVersion)
    vi.spyOn(ItemPriceResolverService, 'resolveItemPrice').mockResolvedValue({
      item: mockItem,
      priceSource: 'VARIANT',
    })

    const context: PricingResolutionContext = {
      companyId: '1',
      productId: '1',
      unitOfMeasureId: '1',
      quantity: '2.0000',
    }

    const start = performance.now()
    const result = await PricingResolutionService.resolvePrice(context)
    const elapsed = performance.now() - start

    expect(result.status).toBe('RESOLVED')
    expect(result.finalUnitPrice).toBe('50.0000')
    expect(elapsed).toBeLessThan(50) // Strict SC-001 requirement: < 50ms
  })

  it('SC-002: should resolve a 50-line shopping cart in under 200ms', async () => {
    vi.spyOn(PriceListAssignmentService, 'getCandidateAssignmentsForContext').mockResolvedValue([mockAssignment])
    vi.spyOn(VersionSelectorService, 'selectEffectiveVersion').mockResolvedValue(mockVersion)
    vi.spyOn(ItemPriceResolverService, 'resolveItemPrice').mockResolvedValue({
      item: mockItem,
      priceSource: 'VARIANT',
    })

    const lines = Array.from({ length: 50 }, (_, i) => ({
      lineId: `line-${i + 1}`,
      productId: `${i + 1}`,
      unitOfMeasureId: '1',
      quantity: `${(i % 10) + 1}.0000`,
    }))

    const request: BulkPricingResolutionRequest = {
      companyId: '1',
      lines,
    }

    const start = performance.now()
    const bulkResult = await PricingResolutionService.resolveCartBulk(request)
    const elapsed = performance.now() - start

    expect(bulkResult.overallStatus).toBe('SUCCESS')
    expect(bulkResult.resolvedCount).toBe(50)
    expect(elapsed).toBeLessThan(200) // Strict SC-002 requirement: < 200ms
  })
})
