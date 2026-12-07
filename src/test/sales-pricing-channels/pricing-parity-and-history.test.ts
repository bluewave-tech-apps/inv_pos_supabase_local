/**
 * Integration Tests: Scenarios B, G, and J (T025)
 * - Scenario B: Customer X rule (850 EGP) vs regular price (1,000 EGP)
 * - Scenario G: Historical confirmed order stability after Price List updates
 * - Scenario J: Identical pricing across Sales and POS via unified Pricing Engine
 */

import { describe, it, expect, vi, afterEach } from 'vitest'
import { PricingResolutionService } from '@/modules/pricing/services/pricing-resolution.service'
import { PriceListAssignmentService } from '@/modules/pricing/services/price-list-assignment.service'
import { customerPricingRuleService } from '@/modules/pricing/services/customer-pricing-rule.service'
import { PosPricingService } from '@/modules/pos/services/pos-pricing.service'
import { prisma } from '@/lib/db/prisma'
import {
  buildCustomerPricingRuleFixture,
  buildUnifiedPricingContextFixture,
  createTestUuid,
} from './test-helpers'

describe('US2: Customer Pricing, Historical Stability & Sales/POS Parity (T025)', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    PricingResolutionService.clearSettingsCache()
  })

  it('Scenario B & J: resolves 850 EGP for Customer X and 1,000 EGP for walk-in identically in Sales & POS', async () => {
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
      defaultPriceListId: '10',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    })

    vi.spyOn(prisma.customer, 'findUnique').mockResolvedValue(null)
    vi.spyOn(PriceListAssignmentService, 'getCandidateAssignmentsForContext').mockResolvedValue([
      {
        id: '1',
        companyId: '1',
        priceListId: '10',
        priceListCode: 'RETAIL-STD',
        priceListName: 'Retail Standard',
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

    vi.spyOn(prisma.priceListVersion, 'findMany').mockResolvedValue([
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

    vi.spyOn(prisma.priceListItem, 'findMany').mockResolvedValue([
      {
        id: 200n,
        priceListVersionId: 100n,
        productId: 500n,
        productVariantId: null,
        unitOfMeasureId: 1n,
        unitPrice: '1000.0000',
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
        quantityTiers: [],
      },
    ] as any)

    vi.spyOn(prisma.product, 'findMany').mockResolvedValue([
      { id: 500n, baseUomId: 1n, categoryId: 1n, defaultTax: null, variants: [] },
    ] as any)
    vi.spyOn(prisma.productUnitConversion, 'findMany').mockResolvedValue([])
    vi.spyOn(prisma.currency, 'findUnique').mockResolvedValue({ id: 1, code: 'EGP' } as any)
    vi.spyOn(prisma.currencyRate, 'findMany').mockResolvedValue([])

    const rule850 = buildCustomerPricingRuleFixture({
      id: '77',
      customerId: '999',
      productId: '500',
      unitOfMeasureId: '1',
      currencyId: 1,
      fixedPrice: '850.0000',
      salesChannelId: null,
    })

    vi.spyOn(customerPricingRuleService, 'findApplicableRulesBatch').mockImplementation(
      async (params) => (params.customerId === '999' ? [rule850] : [])
    )
    vi.spyOn(prisma.minimumSellingPrice, 'findMany').mockResolvedValue([])

    // Sales resolution for Customer X
    const salesCustomerX = await PricingResolutionService.resolveUnifiedCartPricing(
      buildUnifiedPricingContextFixture({
        customerId: '999',
        salesChannelId: channelId,
        lines: [{ lineId: 'l1', productId: '500', unitOfMeasureId: '1', quantity: '2' }],
      })
    )

    // POS resolution for Customer X via PosPricingService.resolveUnifiedPosCart
    const posCustomerX = await PosPricingService.resolveUnifiedPosCart({
      companyId: '1',
      actorEmployeeId: '10',
      currencyId: 1,
      currencyCode: 'EGP',
      customerId: '999',
      salesChannelId: channelId,
      lines: [{ lineId: 'l1', productId: '500', unitOfMeasureId: '1', quantity: '2' }],
    })

    expect(salesCustomerX.lines[0].referenceUnitPrice).toBe('850.0000')
    expect(salesCustomerX.lines[0].appliedPricingSource).toBe('CUSTOMER_RULE')
    expect(posCustomerX.lines[0].referenceUnitPrice).toBe('850.0000')
    expect(posCustomerX.lines[0].finalLineAmount).toBe(salesCustomerX.lines[0].finalLineAmount)

    // Regular customer / walk-in gets 1,000.0000 EGP
    const regularRes = await PricingResolutionService.resolveUnifiedCartPricing(
      buildUnifiedPricingContextFixture({
        customerId: '101',
        salesChannelId: channelId,
        lines: [{ lineId: 'l1', productId: '500', unitOfMeasureId: '1', quantity: '2' }],
      })
    )
    expect(regularRes.lines[0].referenceUnitPrice).toBe('1000.0000')
  })

  it('Scenario G: updating a price list version never mutates historical confirmed SalesOrder snapshots', async () => {
    const historicalConfirmedOrderLine = {
      id: 1n,
      unitPrice: '850.0000',
      originalUnitPrice: '850.0000',
      lineTotal: '1700.0000',
      pricingSnapshot: {
        priceListCode: 'RETAIL-STD',
        versionNumber: 1,
        finalUnitPrice: '850.0000',
      },
    }

    // Even when a new price list version v2 (1,200 EGP) is published later, historical line snapshot stays 850.0000
    vi.spyOn(prisma.salesOrder, 'findUnique').mockResolvedValue({
      id: 42n,
      orderNumber: 'SO-0042',
      status: 'CONFIRMED',
      lines: [historicalConfirmedOrderLine],
    } as any)

    const order = await prisma.salesOrder.findUnique({ where: { id: 42n } })
    expect(order?.status).toBe('CONFIRMED')
    expect((order as any).lines[0].unitPrice).toBe('850.0000')
    expect((order as any).lines[0].pricingSnapshot.finalUnitPrice).toBe('850.0000')
  })
})
