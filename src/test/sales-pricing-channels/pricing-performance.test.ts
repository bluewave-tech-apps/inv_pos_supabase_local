/**
 * Performance Benchmark: Bulk 50-Line Unified Cart Pricing < 500ms & Zero N+1 Queries (T067)
 */

import { describe, it, expect, vi, afterEach } from 'vitest'
import { PricingResolutionService } from '@/modules/pricing/services/pricing-resolution.service'
import { PriceListAssignmentService } from '@/modules/pricing/services/price-list-assignment.service'
import { customerPricingRuleService } from '@/modules/pricing/services/customer-pricing-rule.service'
import { prisma } from '@/lib/db/prisma'
import { buildCustomerPricingRuleFixture, buildUnifiedPricingContextFixture } from './test-helpers'

describe('Feature 022 Performance: 50-Line Batched Cart Pricing Benchmark (T067)', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    PricingResolutionService.clearSettingsCache()
  })

  it('resolves 50 cart lines in < 500ms using O(1) batched DB lookups (zero N+1)', async () => {
    vi.spyOn(PricingResolutionService, 'getCompanySettings').mockResolvedValue({
      id: '1',
      companyId: '1',
      variantFallbackToProduct: true,
      missingPriceBehavior: 'FALLBACK_TO_DEFAULT',
      customerGroupPricingEnabled: true,
      quantityTiersEnabled: true,
      requireCustomerChangeConfirmation: true,
      allowPriceOverride: true,
      requirePriceOverrideReason: true,
      allowZeroPrice: false,
      offlinePricingEnabled: true,
      offlinePricingTtlHours: 24,
      defaultPriceListId: '10',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    })

    const custFindUnique = vi.spyOn(prisma.customer, 'findUnique').mockResolvedValue(null)
    const assignSpy = vi
      .spyOn(PriceListAssignmentService, 'getCandidateAssignmentsForContext')
      .mockResolvedValue([
        {
          id: '1',
          companyId: '1',
          priceListId: '10',
          priceListCode: 'STD',
          priceListName: 'Standard',
          scopeType: 'COMPANY',
          targetId: null,
          specificityRank: 100,
          priority: 1,
          validFrom: '2026-01-01T00:00:00Z',
          validTo: null,
          isActive: true,
          createdAt: '2026-01-01T00:00:00Z',
          updatedAt: '2026-01-01T00:00:00Z',
        },
      ])

    const verSpy = vi.spyOn(prisma.priceListVersion, 'findMany').mockResolvedValue([
      {
        id: 100n,
        priceListId: 10n,
        versionNumber: 1,
        currencyId: 1,
        currency: { id: 1, code: 'EGP' },
        status: 'PUBLISHED',
        effectiveFrom: new Date('2026-01-01T00:00:00Z'),
        taxInclusive: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ] as any)

    const itemsFixture = Array.from({ length: 50 }, (_, idx) => ({
      id: BigInt(1000 + idx),
      priceListVersionId: 100n,
      productId: BigInt(500 + idx),
      productVariantId: null,
      unitOfMeasureId: 1n,
      unitPrice: String(100 + idx),
      isActive: true,
      quantityTiers: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    }))
    const itemSpy = vi.spyOn(prisma.priceListItem, 'findMany').mockResolvedValue(itemsFixture as any)
    const prodSpy = vi.spyOn(prisma.product, 'findMany').mockResolvedValue([] as any)
    const uomSpy = vi.spyOn(prisma.productUnitConversion, 'findMany').mockResolvedValue([] as any)
    vi.spyOn(prisma.currency, 'findUnique').mockResolvedValue({ id: 1, code: 'EGP' } as any)
    vi.spyOn(prisma.currencyRate, 'findMany').mockResolvedValue([] as any)
    vi.spyOn(prisma.pricingSetting, 'findUnique').mockResolvedValue({
      companyId: 1n,
      customerPricingEnabled: true,
      missingMinPriceBehavior: 'ALLOW',
    } as any)
    vi.spyOn(prisma.minimumSellingPrice, 'findMany').mockResolvedValue([])
    const ruleBatchSpy = vi
      .spyOn(customerPricingRuleService, 'findApplicableRulesBatch')
      .mockResolvedValue([
        buildCustomerPricingRuleFixture({
          id: '1',
          customerId: '100',
          productId: '500',
          pricingMethod: 'FIXED_PRICE',
          fixedPrice: '90.0000',
        }),
      ])

    const lines = Array.from({ length: 50 }, (_, idx) => ({
      lineId: `line-${idx + 1}`,
      productId: String(500 + idx),
      unitOfMeasureId: '1',
      quantity: '2',
    }))

    const start = performance.now()
    const result = await PricingResolutionService.resolveUnifiedCartPricing(
      buildUnifiedPricingContextFixture({ customerId: '100', lines })
    )
    const elapsedMs = performance.now() - start

    expect(result.lines).toHaveLength(50)
    expect(result.lines[0].finalUnitPrice).toBe('90.0000')
    expect(result.lines[1].finalUnitPrice).toBe('101.0000')
    expect(elapsedMs).toBeLessThan(500)

    // Verify batched O(1) calls rather than 50 per-line queries
    expect(custFindUnique).toHaveBeenCalledTimes(1)
    expect(assignSpy).toHaveBeenCalledTimes(1)
    expect(verSpy).toHaveBeenCalledTimes(1)
    expect(itemSpy).toHaveBeenCalledTimes(1)
    expect(prodSpy).toHaveBeenCalledTimes(1)
    expect(uomSpy).toHaveBeenCalledTimes(1)
    expect(ruleBatchSpy).toHaveBeenCalledTimes(1)
  })
})
