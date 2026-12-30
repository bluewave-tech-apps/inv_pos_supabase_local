/**
 * Unit Tests: Unified Customer Pricing Specificity, UOM/FX Conversion & Tie Conflict Detection (T024)
 */

import { describe, it, expect, vi, afterEach } from 'vitest'
import { CustomerPricingRuleService } from '@/modules/pricing/services/customer-pricing-rule.service'
import { PricingResolutionService } from '@/modules/pricing/services/pricing-resolution.service'
import { PriceListAssignmentService } from '@/modules/pricing/services/price-list-assignment.service'
import { prisma } from '@/lib/db/prisma'
import {
  buildCustomerPricingRuleFixture,
  buildUnifiedPricingContextFixture,
  createTestUuid,
} from './test-helpers'

describe('US2: Customer-Specific Pricing Specificity & Unified Engine (T024)', () => {
  const ruleService = new CustomerPricingRuleService()

  afterEach(() => {
    vi.restoreAllMocks()
    PricingResolutionService.clearSettingsCache()
  })

  it('enforces Customer+Variant > Customer+Product > Group+Variant > Group+Product precedence', () => {
    const custProd = buildCustomerPricingRuleFixture({
      id: '2',
      customerId: '100',
      productId: '500',
      productVariantId: null,
      fixedPrice: '850.0000',
    })
    const custVar = buildCustomerPricingRuleFixture({
      id: '1',
      customerId: '100',
      productId: '500',
      productVariantId: '501',
      fixedPrice: '810.0000',
    })
    const groupVar = buildCustomerPricingRuleFixture({
      id: '3',
      customerId: null,
      customerGroupId: '20',
      productId: '500',
      productVariantId: '501',
      fixedPrice: '900.0000',
    })
    const groupProd = buildCustomerPricingRuleFixture({
      id: '4',
      customerId: null,
      customerGroupId: '20',
      productId: '500',
      productVariantId: null,
      fixedPrice: '920.0000',
    })

    const resVar = ruleService.resolveBestCustomerRule(
      [groupProd, groupVar, custProd, custVar],
      {
        customerId: '100',
        customerGroupIds: ['20'],
        productId: '500',
        variantId: '501',
        unitOfMeasureId: '1',
        quantity: '1',
        referenceBasePrice: '1000.0000',
      }
    )
    expect(resVar.status).toBe('MATCHED')
    expect(resVar.rule?.id).toBe('1')
    expect(resVar.computedUnitPrice).toBe('810.0000')
    expect(resVar.specificityTier).toBe(1)

    const resProdOnly = ruleService.resolveBestCustomerRule([groupProd, custProd], {
      customerId: '100',
      customerGroupIds: ['20'],
      productId: '500',
      variantId: '502',
      unitOfMeasureId: '1',
      quantity: '1',
      referenceBasePrice: '1000.0000',
    })
    expect(resProdOnly.status).toBe('MATCHED')
    expect(resProdOnly.rule?.id).toBe('2')
    expect(resProdOnly.specificityTier).toBe(2)
  })

  it('detects tied active rules with differing prices as CONFLICT', () => {
    const r1 = buildCustomerPricingRuleFixture({
      id: '10',
      customerId: '100',
      priority: 10,
      fixedPrice: '800.0000',
    })
    const r2 = buildCustomerPricingRuleFixture({
      id: '11',
      customerId: '100',
      priority: 10,
      fixedPrice: '820.0000',
    })

    const res = ruleService.resolveBestCustomerRule([r1, r2], {
      customerId: '100',
      productId: '500',
      unitOfMeasureId: '1',
      quantity: '1',
      referenceBasePrice: '1000.0000',
    })

    expect(res.status).toBe('CONFLICT')
    expect(res.conflictingRuleIds).toEqual(['10', '11'])
  })

  it('applies CustomerGroup.discountPercent fallback, UOM conversion, and FX conversion in resolveUnifiedCartPricing', async () => {
    const channelId = createTestUuid()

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
      defaultPriceListId: '99',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    })

    vi.spyOn(prisma.customer, 'findUnique').mockResolvedValue({
      id: 100n,
      customerGroup: {
        id: 20n,
        discountPercent: '10.00',
        defaultPriceListId: null,
        isActive: true,
      },
    } as any)

    vi.spyOn(PriceListAssignmentService, 'getCandidateAssignmentsForContext').mockResolvedValue([
      {
        id: '1',
        companyId: '1',
        priceListId: '50',
        priceListCode: 'BASE-USD',
        priceListName: 'Base USD Price List',
        scopeType: 'SALES_CHANNEL',
        targetId: channelId,
        specificityRank: 200,
        priority: 10,
        validFrom: '2026-01-01T00:00:00Z',
        validTo: null,
        isActive: true,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
    ])

    vi.spyOn(prisma.priceListVersion, 'findMany').mockResolvedValue([
      {
        id: 500n,
        priceListId: 50n,
        versionNumber: 1,
        currencyId: 2,
        currency: { id: 2, code: 'USD' },
        status: 'PUBLISHED',
        effectiveFrom: new Date('2026-01-01T00:00:00Z'),
        taxInclusive: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ] as any)

    vi.spyOn(prisma.priceListItem, 'findMany').mockResolvedValue([
      {
        id: 900n,
        priceListVersionId: 500n,
        productId: 500n,
        productVariantId: null,
        unitOfMeasureId: 1n,
        unitPrice: '10.0000', // $10 per unit (UOM 1)
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
        quantityTiers: [],
      },
    ] as any)

    vi.spyOn(prisma.product, 'findMany').mockResolvedValue([
      {
        id: 500n,
        baseUomId: 1n,
        categoryId: 1n,
        defaultTax: { taxRates: [{ rate: '14.000000' }] },
        variants: [],
      },
    ] as any)

    // 1 Box (UOM 2) = 12 Units (UOM 1)
    vi.spyOn(prisma.productUnitConversion, 'findMany').mockResolvedValue([
      {
        productId: 500n,
        variantId: null,
        fromUomId: 2n,
        toUomId: 1n,
        conversionFactor: '12.000000000000',
      },
    ] as any)

    vi.spyOn(prisma.currency, 'findUnique').mockResolvedValue({ id: 1, code: 'EGP' } as any)
    // 1 USD = 50 EGP
    vi.spyOn(prisma.currencyRate, 'findMany').mockResolvedValue([
      { fromCurrencyId: 2, toCurrencyId: 1, rate: '50.000000000000' },
    ] as any)
    vi.spyOn(prisma.customerPricingRule, 'findMany').mockResolvedValue([])
    vi.spyOn(prisma.minimumSellingPrice, 'findMany').mockResolvedValue([])

    const ctx = buildUnifiedPricingContextFixture({
      salesChannelId: channelId,
      currencyId: 1,
      currencyCode: 'EGP',
      lines: [
        {
          lineId: 'line-1',
          productId: '500',
          unitOfMeasureId: '2', // Box of 12
          quantity: '1',
        },
      ],
    })

    const result = await PricingResolutionService.resolveUnifiedCartPricing(ctx)
    expect(result.hasBlockingErrors).toBe(false)
    const line = result.lines[0]
    // $10 * 12 (UOM) * 50 (FX) = 6000 EGP - 10% CustomerGroup.discountPercent = 5400.0000 EGP
    expect(line.referenceUnitPrice).toBe('5400.0000')
    expect(line.appliedPricingSource).toBe('CUSTOMER_GROUP_DISCOUNT')
    expect(line.taxRatePercent).toBe('14.00')
    expect(line.taxAmount).toBe('756.0000')
    expect(line.finalLineAmount).toBe('6156.0000')
  })
})
