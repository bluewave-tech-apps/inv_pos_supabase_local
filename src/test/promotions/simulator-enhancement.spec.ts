import { beforeEach, describe, expect, it, vi } from 'vitest'

const mockState = vi.hoisted(() => ({
  activeCachedPromos: [
    {
      id: 1n,
      code: 'ACTIVE10',
      name: 'Active 10% Off',
      promotionType: 'PERCENTAGE_DISCOUNT',
      status: 'ACTIVE',
      priority: 100,
      isStackable: true,
      isExclusive: false,
      validFrom: new Date('2026-01-01T00:00:00Z'),
      validTo: new Date('2027-01-01T00:00:00Z'),
      exclusions: [],
      couponCampaigns: [],
      versions: [
        {
          id: 11n,
          versionNumber: 1,
          isLocked: true,
          allocationType: 'PROPORTIONAL_INVOICE',
          conditionGroups: [],
          rewards: [{ rewardType: 'PERCENTAGE', discountPercent: '10', targetType: 'ENTIRE_CART' }],
          scopes: [{ scopeType: 'ALL_BRANCHES', isExcluded: false }],
          channels: [{ channel: 'POS', isAllowed: true }],
          schedules: [],
        },
      ],
    },
  ],
  dbPromotions: [
    {
      id: 2n,
      code: 'DRAFT20',
      name: 'Draft 20 Off',
      promotionType: 'FIXED_DISCOUNT',
      status: 'DRAFT',
      priority: 50,
      isStackable: false,
      isExclusive: false,
      activeVersionId: null,
      validFrom: new Date('2026-01-01T00:00:00Z'),
      validTo: new Date('2027-01-01T00:00:00Z'),
      exclusions: [],
      couponCampaigns: [],
      versions: [
        {
          id: 21n,
          versionNumber: 1,
          isLocked: false,
          allocationType: 'PROPORTIONAL_INVOICE',
          conditionGroups: [],
          rewards: [
            { rewardType: 'FIXED_AMOUNT', discountAmount: '20', targetType: 'ENTIRE_CART' },
          ],
          scopes: [{ scopeType: 'ALL_BRANCHES', isExcluded: false }],
          channels: [{ channel: 'POS', isAllowed: true }],
          schedules: [],
        },
      ],
    },
    {
      id: 3n,
      code: 'FUTURESCHED',
      name: 'Future Scheduled 15%',
      promotionType: 'PERCENTAGE_DISCOUNT',
      status: 'SCHEDULED',
      priority: 60,
      isStackable: false,
      isExclusive: false,
      activeVersionId: 31n,
      validFrom: new Date('2026-08-01T00:00:00Z'),
      validTo: new Date('2026-08-31T23:59:59Z'),
      exclusions: [],
      couponCampaigns: [],
      versions: [
        {
          id: 31n,
          versionNumber: 1,
          isLocked: true,
          allocationType: 'PROPORTIONAL_INVOICE',
          conditionGroups: [],
          rewards: [{ rewardType: 'PERCENTAGE', discountPercent: '15', targetType: 'ENTIRE_CART' }],
          scopes: [{ scopeType: 'ALL_BRANCHES', isExcluded: false }],
          channels: [{ channel: 'POS', isAllowed: true }],
          schedules: [],
        },
      ],
    },
  ],
  branches: [
    {
      id: 10n,
      branchCode: 'BR-MAIN',
      name: 'Main Branch',
      isActive: true,
      branchTypeId: 1,
      branchType: { id: 1, code: 'RETAIL', name: 'Retail Store' },
    },
  ],
  categories: [{ id: 100n, code: 'CAT-1', name: 'Beverages', nameAr: 'مشروبات' }],
  brands: [{ id: 200n, code: 'BRND-1', name: 'Acme', nameAr: 'أكمي' }],
  customerGroups: [
    {
      id: 300n,
      code: 'VIP',
      name: 'VIP Customers',
      discountPercent: '5.00',
      defaultPriceListId: null,
      isActive: true,
    },
  ],
  coupons: [
    {
      id: 400n,
      code: 'VIP-10',
      codeNormalized: 'VIP-10',
      status: 'ISSUED',
      validFrom: new Date('2026-01-01T00:00:00Z'),
      validTo: new Date('2027-01-01T00:00:00Z'),
      maxRedemptions: 10,
      currentRedemptions: 1,
      campaign: {
        name: 'VIP Launch',
        promotion: { id: 1n, code: 'ACTIVE10', name: 'Active 10% Off' },
      },
    },
  ],
  products: [
    {
      id: 500n,
      productCode: 'PRD-001',
      name: 'Arabica Coffee',
      nameAr: 'قهوة أرابيكا',
      primarySku: 'COF-001',
      status: 'ACTIVE',
      hasVariants: true,
      categoryId: 100n,
      brandId: 200n,
      baseUomId: 1n,
      category: { id: 100n, name: 'Beverages', nameAr: 'مشروبات' },
      brand: { id: 200n, name: 'Acme', nameAr: 'أكمي' },
      baseUom: { id: 1n, code: 'PCS' },
      _count: { variants: 2 },
    },
  ],
  variants: [
    {
      id: 600n,
      productId: 500n,
      variantCode: 'VAR-500G',
      variantName: '500g Bag',
      variantNameAr: 'عبوة 500 جم',
      sku: 'COF-001-500G',
      isActive: true,
      baseUomId: 1n,
      inventoryItems: [{ id: 700n, inventoryCode: 'INV-700' }],
      attributeValues: [
        {
          attribute: { name: 'Weight', nameAr: 'الوزن' },
          attributeValue: { value: '500g', valueAr: '500 جم' },
        },
      ],
    },
  ],
  priceListItems: [
    {
      id: 800n,
      productId: 500n,
      productVariantId: 600n,
      unitPrice: '125.5000',
      version: {
        effectiveFrom: new Date('2026-01-01T00:00:00Z'),
        currency: { code: 'EGP' },
        priceList: { name: 'Standard Retail', isDefault: true },
      },
    },
  ],
  resolvePriceResult: {
    status: 'RESOLVED',
    finalUnitPrice: '140.0000',
    priceSource: 'VARIANT',
    priceListName: 'Branch Retail PL' as string | null,
    currencyCode: 'EGP',
  } as {
    status: string
    finalUnitPrice: string
    priceSource?: string
    priceListName?: string | null
    currencyCode?: string | null
  },
}))

vi.mock('@/modules/promotions/services/promotion-cache.service', () => ({
  promotionCacheService: {
    getActivePromotions: vi.fn(async () => mockState.activeCachedPromos),
  },
}))

vi.mock('@/modules/pricing/services/pricing-resolution.service', () => ({
  PricingResolutionService: {
    resolvePrice: vi.fn(async () => mockState.resolvePriceResult),
  },
}))

vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    promotionSetting: {
      findUnique: vi.fn(async () => ({
        id: 1n,
        companyId: 1n,
        maxStackingDepth: 5,
        maxCombinedDiscountPercent: '80.00',
        allowManualDiscountWithPromo: false,
        manualDiscountRequiresApproval: true,
        maxManualDiscountPercent: '20.00',
        couponReservationTtlMinutes: 15,
        couponValidationRateLimitPerMin: 30,
        giftOutOfStockBehavior: 'SKIP_GIFT',
        defaultReturnPolicy: 'RECALCULATE_ELIGIBILITY',
        fallbackCalculationBehavior: 'ALLOW_WITHOUT_PROMOS',
        requirePromotionApproval: true,
        autoExpireEnabled: true,
      })),
    },
    promotion: {
      findMany: vi.fn(async ({ where }: { where?: { id?: { in?: bigint[] } } } = {}) => {
        const ids = where?.id?.in
        if (ids) {
          return mockState.dbPromotions.filter((p) => ids.includes(p.id))
        }
        return [...mockState.activeCachedPromos, ...mockState.dbPromotions]
      }),
    },
    branch: { findMany: vi.fn(async () => mockState.branches) },
    productCategory: { findMany: vi.fn(async () => mockState.categories) },
    brand: { findMany: vi.fn(async () => mockState.brands) },
    customerGroup: { findMany: vi.fn(async () => mockState.customerGroups) },
    coupon: { findMany: vi.fn(async () => mockState.coupons) },
    product: { findMany: vi.fn(async () => mockState.products) },
    productVariant: { findMany: vi.fn(async () => mockState.variants) },
    priceListItem: { findMany: vi.fn(async () => mockState.priceListItems) },
    stockBalance: { findFirst: vi.fn(async () => null) },
    promotionCalculationLog: { create: vi.fn(async () => ({})) },
  },
}))

import { promotionCalculationService } from '@/modules/promotions/services/promotion-calculation.service'
import { promotionSimulatorLookupService } from '@/modules/promotions/services/promotion-simulator-lookup.service'

describe('Promotion Simulator Enhancements', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockState.resolvePriceResult = {
      status: 'RESOLVED',
      finalUnitPrice: '140.0000',
      priceSource: 'VARIANT',
      priceListName: 'Branch Retail PL',
      currencyCode: 'EGP',
    }
  })

  it('isolates simulation to targetPromotionIds and allows testing DRAFT promotions', async () => {
    const res = await promotionCalculationService.calculate({
      companyId: '1',
      branchId: '10',
      channel: 'POS',
      isSimulation: true,
      targetPromotionIds: ['2'],
      evaluatedAt: '2026-06-15T12:00:00Z',
      lines: [
        {
          lineId: 'l1',
          inventoryItemId: 'variant:600',
          productId: '500',
          variantId: '600',
          categoryId: '100',
          brandId: '200',
          quantity: '1',
          unitPrice: '100.00',
        },
      ],
    })

    expect(res.appliedPromotions).toHaveLength(1)
    expect(res.appliedPromotions[0].code).toBe('DRAFT20')
    expect(res.totalDiscount).toBe('20.0000')
    expect(res.finalNetTotal).toBe('80.0000')
  })

  it('rejects SCHEDULED promotion outside evaluatedAt window and applies it inside window', async () => {
    const outsideRes = await promotionCalculationService.calculate({
      companyId: '1',
      branchId: '10',
      channel: 'POS',
      isSimulation: true,
      targetPromotionIds: ['3'],
      evaluatedAt: '2026-07-01T10:00:00Z',
      lines: [
        {
          lineId: 'l1',
          inventoryItemId: '700',
          productId: '500',
          quantity: '1',
          unitPrice: '100.00',
        },
      ],
    })
    expect(outsideRes.appliedPromotions).toHaveLength(0)
    expect(outsideRes.rejectedPromotions[0].code).toBe('FUTURESCHED')
    expect(outsideRes.rejectedPromotions[0].reason).toContain('Outside validity window')

    const insideRes = await promotionCalculationService.calculate({
      companyId: '1',
      branchId: '10',
      channel: 'POS',
      isSimulation: true,
      targetPromotionIds: ['3'],
      evaluatedAt: '2026-08-15T10:00:00Z',
      lines: [
        {
          lineId: 'l1',
          inventoryItemId: '700',
          productId: '500',
          quantity: '1',
          unitPrice: '100.00',
        },
      ],
    })
    expect(insideRes.appliedPromotions).toHaveLength(1)
    expect(insideRes.appliedPromotions[0].code).toBe('FUTURESCHED')
    expect(insideRes.totalDiscount).toBe('15.0000')
  })

  it('falls back to all active promotions when targetPromotionIds is empty', async () => {
    const res = await promotionCalculationService.calculate({
      companyId: '1',
      branchId: '10',
      channel: 'POS',
      isSimulation: true,
      targetPromotionIds: [],
      lines: [
        {
          lineId: 'l1',
          inventoryItemId: '700',
          quantity: '1',
          unitPrice: '100.00',
        },
      ],
    })

    expect(res.appliedPromotions).toHaveLength(1)
    expect(res.appliedPromotions[0].code).toBe('ACTIVE10')
    expect(res.totalDiscount).toBe('10.0000')
  })

  it('loads real bootstrap entities, products, variants, and resolves line prices with fallback', async () => {
    const boot = await promotionSimulatorLookupService.getBootstrapData('1')
    expect(boot.branches[0].branchCode).toBe('BR-MAIN')
    expect(boot.promotions.length).toBe(3)
    expect(boot.categories[0].name).toBe('Beverages')
    expect(boot.brands[0].name).toBe('Acme')
    expect(boot.customerGroups[0].code).toBe('VIP')
    expect(boot.coupons[0].codeNormalized).toBe('VIP-10')

    const prods = await promotionSimulatorLookupService.searchProducts('1', {
      search: 'Arabica',
      categoryId: '100',
      brandId: '200',
    })
    expect(prods).toHaveLength(1)
    expect(prods[0].variantCount).toBe(2)

    const vars = await promotionSimulatorLookupService.listProductVariants('1', {
      productId: '500',
      onlyActive: true,
    })
    expect(vars).toHaveLength(1)
    expect(vars[0].inventoryItemId).toBe('700')
    expect(vars[0].attributes[0].value).toBe('500g')

    // Primary PricingResolutionService resolution
    const primaryPrice = await promotionSimulatorLookupService.resolveLinePrice('1', {
      productId: '500',
      variantId: '600',
      unitOfMeasureId: '1',
      branchId: '10',
    })
    expect(primaryPrice.unitPrice).toBe('140.00')
    expect(primaryPrice.priceListName).toBe('Branch Retail PL')

    // Fallback to PriceListItem when PricingResolutionService returns MISSING_PRICE
    mockState.resolvePriceResult = { status: 'MISSING_PRICE', finalUnitPrice: '0' }
    const fallbackPrice = await promotionSimulatorLookupService.resolveLinePrice('1', {
      productId: '500',
      variantId: '600',
      unitOfMeasureId: '1',
    })
    expect(fallbackPrice.unitPrice).toBe('125.50')
    expect(fallbackPrice.priceListName).toBe('Standard Retail')
  })
})
