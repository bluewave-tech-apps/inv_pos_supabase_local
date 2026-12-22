/**
 * Unit Tests: Minimum Selling Price Protection Engine & Bundle/Promo Allocation (T044)
 */

import { describe, it, expect, vi, afterEach } from 'vitest'
import { MinimumSellingPriceService } from '@/modules/pricing/services/minimum-selling-price.service'
import { prisma } from '@/lib/db/prisma'
import { createTestUuid } from './test-helpers'

describe('US4: MinimumSellingPriceService (T044)', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('enforces Channel+Variant > Global+Variant > Channel+Product > Global+Product and respects allowVariantOverride=false', async () => {
    const service = new MinimumSellingPriceService()
    const channelId = createTestUuid()

    vi.spyOn(prisma.pricingSetting, 'findUnique').mockResolvedValue({
      missingMinPriceBehavior: 'ALLOW',
      minPricePromoInteraction: 'BLOCK_REQUIRE_APPROVAL',
      freeItemMinPricePolicy: 'EXEMPT_APPROVED_PROMO',
    } as any)

    vi.spyOn(prisma.minimumSellingPrice, 'findMany').mockResolvedValue([
      {
        id: 1n,
        companyId: 1n,
        productId: 500n,
        productVariantId: null,
        salesChannelId: null,
        unitOfMeasureId: 1n,
        currencyId: 1,
        minSellingPrice: '900.0000',
        allowVariantOverride: true,
        requiresApprovalBelow: true,
        effectiveFrom: new Date('2026-01-01'),
        effectiveTo: null,
        isActive: true,
      },
      {
        id: 2n,
        companyId: 1n,
        productId: 500n,
        productVariantId: 11n,
        salesChannelId: null,
        unitOfMeasureId: 1n,
        currencyId: 1,
        minSellingPrice: '880.0000',
        allowVariantOverride: true,
        requiresApprovalBelow: true,
        effectiveFrom: new Date('2026-01-01'),
        effectiveTo: null,
        isActive: true,
      },
      {
        id: 3n,
        companyId: 1n,
        productId: 500n,
        productVariantId: 11n,
        salesChannelId: channelId,
        unitOfMeasureId: 1n,
        currencyId: 1,
        minSellingPrice: '950.0000',
        allowVariantOverride: true,
        requiresApprovalBelow: false,
        effectiveFrom: new Date('2026-01-01'),
        effectiveTo: null,
        isActive: true,
      },
    ] as any)

    const chVarRes = await service.resolveEffectiveMinimumPrice({
      companyId: '1',
      productId: '500',
      productVariantId: '11',
      salesChannelId: channelId,
      targetUomId: '1',
      targetCurrencyId: 1,
    })
    expect(chVarRes.effectiveMinimumPrice).toBe('950.0000')
    expect(chVarRes.sourceScope).toBe('VARIANT')

    const globalVarRes = await service.resolveEffectiveMinimumPrice({
      companyId: '1',
      productId: '500',
      productVariantId: '11',
      salesChannelId: null,
      targetUomId: '1',
      targetCurrencyId: 1,
    })
    expect(globalVarRes.effectiveMinimumPrice).toBe('880.0000')
    expect(globalVarRes.sourceScope).toBe('VARIANT')

    // Now lock variant overrides at parent product level
    vi.spyOn(prisma.minimumSellingPrice, 'findMany').mockResolvedValue([
      {
        id: 1n,
        companyId: 1n,
        productId: 500n,
        productVariantId: null,
        salesChannelId: null,
        unitOfMeasureId: 1n,
        currencyId: 1,
        minSellingPrice: '900.0000',
        allowVariantOverride: false,
        requiresApprovalBelow: true,
        effectiveFrom: new Date('2026-01-01'),
        effectiveTo: null,
        isActive: true,
      },
      {
        id: 2n,
        companyId: 1n,
        productId: 500n,
        productVariantId: 11n,
        salesChannelId: null,
        unitOfMeasureId: 1n,
        currencyId: 1,
        minSellingPrice: '750.0000',
        allowVariantOverride: true,
        requiresApprovalBelow: true,
        effectiveFrom: new Date('2026-01-01'),
        effectiveTo: null,
        isActive: true,
      },
    ] as any)

    const lockedRes = await service.resolveEffectiveMinimumPrice({
      companyId: '1',
      productId: '500',
      productVariantId: '11',
      salesChannelId: null,
      targetUomId: '1',
      targetCurrencyId: 1,
    })
    expect(lockedRes.effectiveMinimumPrice).toBe('900.0000')
    expect(lockedRes.sourceScope).toBe('PRODUCT')
  })

  it('calculates net selling price pre-tax including BOGO/bundle allocation and promotion interactions', async () => {
    const service = new MinimumSellingPriceService()

    vi.spyOn(prisma.pricingSetting, 'findUnique').mockResolvedValue({
      missingMinPriceBehavior: 'ALLOW',
      minPricePromoInteraction: 'BLOCK_REQUIRE_APPROVAL',
      freeItemMinPricePolicy: 'EXEMPT_APPROVED_PROMO',
    } as any)

    vi.spyOn(prisma.minimumSellingPrice, 'findMany').mockResolvedValue([
      {
        id: 10n,
        companyId: 1n,
        productId: 500n,
        productVariantId: null,
        salesChannelId: null,
        unitOfMeasureId: 1n,
        currencyId: 1,
        minSellingPrice: '900.0000',
        allowVariantOverride: true,
        requiresApprovalBelow: true,
        effectiveFrom: new Date('2026-01-01'),
        effectiveTo: null,
        isActive: true,
      },
    ] as any)

    // BOGO: 1 paid @ 1200 + 1 free = 600 effective unit price < 900 minimum -> 300 shortfall
    const bogoViolation = await service.validateNetSellingPrice({
      companyId: '1',
      productId: '500',
      unitOfMeasureId: '1',
      currencyId: 1,
      unitPrice: '1200.0000',
      quantity: '2.0000',
      bundlePaidUnitPrice: '1200.0000',
      bundlePaidQuantity: '1.0000',
      bundleFreeQuantity: '1.0000',
    })
    expect(bogoViolation.isViolation).toBe(true)
    expect(bogoViolation.netUnitPricePreTax).toBe('600.0000')
    expect(bogoViolation.shortfallAmount).toBe('300.0000')
    expect(bogoViolation.action).toBe('APPROVAL_REQUIRED')
    expect(bogoViolation.requiresApproval).toBe(true)

    // CAP_AT_MINIMUM / EXCLUDE_PROMO when promo pushes net price below floor
    vi.spyOn(prisma.pricingSetting, 'findUnique').mockResolvedValue({
      missingMinPriceBehavior: 'ALLOW',
      minPricePromoInteraction: 'CAP_AT_MINIMUM',
      freeItemMinPricePolicy: 'EXEMPT_APPROVED_PROMO',
    } as any)

    const promoCapped = await service.validateNetSellingPrice({
      companyId: '1',
      productId: '500',
      unitOfMeasureId: '1',
      currencyId: 1,
      unitPrice: '1000.0000',
      quantity: '1.0000',
      allocatedPromotionDiscountAmount: '200.0000',
    })
    expect(promoCapped.isViolation).toBe(true)
    expect(promoCapped.netUnitPricePreTax).toBe('800.0000')
    expect(promoCapped.action).toBe('CAP_AT_MINIMUM')
    expect(promoCapped.requiresApproval).toBe(false)
  })

  it('scans active Price List items and reports entries below configured minimum selling price', async () => {
    const service = new MinimumSellingPriceService()

    const findManySpy = vi.spyOn(prisma.priceListItem, 'findMany').mockResolvedValue([
      {
        id: 77n,
        productId: 500n,
        productVariantId: 11n,
        unitOfMeasureId: 1n,
        unitPrice: '850.0000',
        product: { name: 'Laptop Pro', productCode: 'LP-1' },
        productVariant: { sku: 'LP-1-16G' },
        unitOfMeasure: { code: 'EA' },
        version: {
          versionNumber: 2,
          currencyId: 1,
          priceList: {
            id: 5n,
            code: 'RETAIL-PL',
            name: 'Retail Price List',
          },
        },
      },
    ] as any)

    vi.spyOn(prisma.pricingSetting, 'findUnique').mockResolvedValue({
      missingMinPriceBehavior: 'ALLOW',
      minPricePromoInteraction: 'BLOCK_REQUIRE_APPROVAL',
      freeItemMinPricePolicy: 'EXEMPT_APPROVED_PROMO',
    } as any)

    vi.spyOn(prisma.minimumSellingPrice, 'findMany').mockResolvedValue([
      {
        id: 10n,
        companyId: 1n,
        productId: 500n,
        productVariantId: null,
        salesChannelId: null,
        unitOfMeasureId: 1n,
        currencyId: 1,
        minSellingPrice: '900.0000',
        allowVariantOverride: true,
        requiresApprovalBelow: true,
        effectiveFrom: new Date('2026-01-01'),
        effectiveTo: null,
        isActive: true,
      },
    ] as any)

    const conflicts = await service.scanPriceListConflicts('1')
    expect(findManySpy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          version: expect.any(Object),
        }),
        include: expect.objectContaining({
          version: expect.any(Object),
        }),
      })
    )
    expect(conflicts).toHaveLength(1)
    expect(conflicts[0].configuredUnitPrice).toBe('850.0000')
    expect(conflicts[0].effectiveMinimumPrice).toBe('900.0000')
    expect(conflicts[0].shortfallAmount).toBe('50.0000')
  })

  it('handles ALLOW_BELOW_MIN_WITH_PROMO while still protecting against below-floor manual discounts and overrides', async () => {
    const service = new MinimumSellingPriceService()

    const mockSettings = (
      minPricePromoInteraction: 'ALLOW_BELOW_MIN_WITH_PROMO' | 'BLOCK_REQUIRE_APPROVAL'
    ) => {
      vi.spyOn(prisma.pricingSetting, 'findUnique').mockResolvedValue({
        missingMinPriceBehavior: 'ALLOW',
        minPricePromoInteraction,
        freeItemMinPricePolicy: 'EXEMPT_APPROVED_PROMO',
      } as any)
    }

    const mockFloor = (requiresApprovalBelow: boolean, minSellingPrice = '250.0000') => {
      vi.spyOn(prisma.minimumSellingPrice, 'findMany').mockResolvedValue([
        {
          id: 99n,
          companyId: 1n,
          productId: 500n,
          productVariantId: null,
          salesChannelId: null,
          unitOfMeasureId: 1n,
          currencyId: 1,
          minSellingPrice,
          allowVariantOverride: true,
          requiresApprovalBelow,
          effectiveFrom: new Date('2026-01-01'),
          effectiveTo: null,
          isActive: true,
        },
      ] as any)
    }

    // 1. INV-DAVIDOV-MD scenario: pre-promo price >= 250.0000, promo drops net to 227.8125
    mockSettings('ALLOW_BELOW_MIN_WITH_PROMO')
    mockFloor(false, '250.0000')
    const promoAllowed = await service.validateNetSellingPrice({
      companyId: '1',
      productId: '500',
      unitOfMeasureId: '1',
      currencyId: 1,
      unitPrice: '303.7500',
      quantity: '1.0000',
      allocatedPromotionDiscountAmount: '75.9375',
    })
    expect(promoAllowed.action).toBe('ALLOWED_PROMO_BELOW_MIN')
    expect(promoAllowed.isViolation).toBe(true)
    expect(promoAllowed.requiresApproval).toBe(false)
    expect(promoAllowed.netUnitPricePreTax).toBe('227.8125')
    expect(promoAllowed.shortfallAmount).toBe('22.1875')
    expect(promoAllowed.warnings.length).toBeGreaterThan(0)

    // 2. Manual discount alone pushes pre-promo price below 250.0000 + promo -> still blocked
    mockSettings('ALLOW_BELOW_MIN_WITH_PROMO')
    mockFloor(false, '250.0000')
    const manualBelowBlocked = await service.validateNetSellingPrice({
      companyId: '1',
      productId: '500',
      unitOfMeasureId: '1',
      currencyId: 1,
      unitPrice: '300.0000',
      quantity: '1.0000',
      lineDiscountAmount: '60.0000',
      allocatedPromotionDiscountAmount: '15.0000',
    })
    expect(manualBelowBlocked.action).toBe('BLOCK_HARD')
    expect(manualBelowBlocked.isViolation).toBe(true)

    // 2b. Same manual-below case with requiresApprovalBelow=true -> APPROVAL_REQUIRED
    mockFloor(true, '250.0000')
    const manualBelowApproval = await service.validateNetSellingPrice({
      companyId: '1',
      productId: '500',
      unitOfMeasureId: '1',
      currencyId: 1,
      unitPrice: '300.0000',
      quantity: '1.0000',
      lineDiscountAmount: '60.0000',
      allocatedPromotionDiscountAmount: '15.0000',
    })
    expect(manualBelowApproval.action).toBe('APPROVAL_REQUIRED')
    expect(manualBelowApproval.requiresApproval).toBe(true)

    // 3. Valid manual price override above floor (260.0000 >= 250.0000) + promo -> allowed
    mockSettings('ALLOW_BELOW_MIN_WITH_PROMO')
    mockFloor(false, '250.0000')
    const overrideAboveWithPromo = await service.validateNetSellingPrice({
      companyId: '1',
      productId: '500',
      unitOfMeasureId: '1',
      currencyId: 1,
      unitPrice: '260.0000',
      quantity: '1.0000',
      allocatedPromotionDiscountAmount: '32.1875',
      hasManualOverride: true,
    })
    expect(overrideAboveWithPromo.action).toBe('ALLOWED_PROMO_BELOW_MIN')
    expect(overrideAboveWithPromo.requiresApproval).toBe(false)
    expect(overrideAboveWithPromo.netUnitPricePreTax).toBe('227.8125')

    // 4. Manual price override below floor (240.0000 < 250.0000) + promo -> still blocked
    mockSettings('ALLOW_BELOW_MIN_WITH_PROMO')
    mockFloor(false, '250.0000')
    const overrideBelowWithPromo = await service.validateNetSellingPrice({
      companyId: '1',
      productId: '500',
      unitOfMeasureId: '1',
      currencyId: 1,
      unitPrice: '240.0000',
      quantity: '1.0000',
      allocatedPromotionDiscountAmount: '12.1875',
      hasManualOverride: true,
    })
    expect(overrideBelowWithPromo.action).toBe('BLOCK_HARD')
    expect(overrideBelowWithPromo.isViolation).toBe(true)

    // 5. BOGO / bundle: paid unit price >= floor, free unit drops effective price below floor -> allowed
    mockSettings('ALLOW_BELOW_MIN_WITH_PROMO')
    mockFloor(true, '900.0000')
    const bogoAllowed = await service.validateNetSellingPrice({
      companyId: '1',
      productId: '500',
      unitOfMeasureId: '1',
      currencyId: 1,
      unitPrice: '1200.0000',
      quantity: '2.0000',
      bundlePaidUnitPrice: '1200.0000',
      bundlePaidQuantity: '1.0000',
      bundleFreeQuantity: '1.0000',
    })
    expect(bogoAllowed.action).toBe('ALLOWED_PROMO_BELOW_MIN')
    expect(bogoAllowed.netUnitPricePreTax).toBe('600.0000')
    expect(bogoAllowed.shortfallAmount).toBe('300.0000')
    expect(bogoAllowed.requiresApproval).toBe(false)

    // 6. Existing BLOCK_REQUIRE_APPROVAL mode remains strict
    mockSettings('BLOCK_REQUIRE_APPROVAL')
    mockFloor(false, '250.0000')
    const strictBlocked = await service.validateNetSellingPrice({
      companyId: '1',
      productId: '500',
      unitOfMeasureId: '1',
      currencyId: 1,
      unitPrice: '303.7500',
      quantity: '1.0000',
      allocatedPromotionDiscountAmount: '75.9375',
    })
    expect(strictBlocked.action).toBe('BLOCK_HARD')
    expect(strictBlocked.isViolation).toBe(true)
  })
})
