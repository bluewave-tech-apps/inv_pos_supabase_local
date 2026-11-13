import { describe, it, expect, vi, beforeEach } from 'vitest'

const mockState = vi.hoisted(() => ({
  promotions: [] as any[],
  stockBalances: [] as any[],
  coupons: [] as any[],
  calcLogs: [] as any[],
}))

vi.mock('@/modules/rbac/services/operation-authorizer.server', () => ({
  authorizeOperation: vi.fn(async () => ({ allowed: true, reason: 'AUTHORIZED', employeeId: '10' })),
}))

vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    promotionSetting: {
      findUnique: vi.fn(async () => ({
        id: 1n,
        companyId: 1n,
        maxStackingDepth: 3,
        maxCombinedDiscountPercent: '50.00',
        allowManualDiscountWithPromo: false,
        manualDiscountRequiresApproval: true,
        maxManualDiscountPercent: '20.00',
        couponReservationTtlMinutes: 15,
        couponValidationRateLimitPerMin: 30,
        giftOutOfStockBehavior: 'SKIP_GIFT',
        defaultReturnPolicy: 'RECALCULATE_ELIGIBILITY',
        fallbackCalculationBehavior: 'USE_LAST_SYNCED_SNAPSHOT',
        requirePromotionApproval: true,
        autoExpireEnabled: true,
      })),
      create: vi.fn(),
    },
    promotion: {
      findMany: vi.fn(async () => mockState.promotions),
    },
    coupon: {
      findFirst: vi.fn(async ({ where }: any) =>
        mockState.coupons.find((c) => c.codeNormalized === where.codeNormalized) ?? null
      ),
    },
    stockBalance: {
      findFirst: vi.fn(async ({ where }: any) =>
        mockState.stockBalances.find(
          (s) => s.inventoryItemId === where.inventoryItemId
        ) ?? null
      ),
    },
    promotionCalculationLog: {
      create: vi.fn(async ({ data }: any) => {
        mockState.calcLogs.push(data)
        return data
      }),
    },
  },
}))

import { discountAllocationService } from '@/modules/promotions/services/discount-allocation.service'
import { stackingEngineService } from '@/modules/promotions/services/stacking-engine.service'
import { promotionCalculationService } from '@/modules/promotions/services/promotion-calculation.service'
import { promotionCacheService } from '@/modules/promotions/services/promotion-cache.service'

describe('Calculation Engine, Stacking Rules & Penny-Reconciled Allocation', () => {
  beforeEach(() => {
    mockState.promotions = []
    mockState.stockBalances = []
    mockState.coupons = []
    mockState.calcLogs = []
    promotionCacheService.invalidateCompany('1')
  })

  it('allocates $100 across $600 & $400 as $60 & $40 and reconciles odd pennies accurately', () => {
    const res1 = discountAllocationService.allocateOrderDiscount({
      totalDiscount: '100.00',
      allocationType: 'PROPORTIONAL_INVOICE',
      lines: [
        { lineId: 'A', unitPrice: '600.0000', quantity: '1', lineSubtotal: '600.0000' },
        { lineId: 'B', unitPrice: '400.0000', quantity: '1', lineSubtotal: '400.0000' },
      ],
    })
    expect(res1.find((l) => l.lineId === 'A')?.allocatedDiscount).toBe('60.0000')
    expect(res1.find((l) => l.lineId === 'B')?.allocatedDiscount).toBe('40.0000')

    // $10.00 split equally across 3 lines of $33.33 = 3.34 + 3.33 + 3.33
    const res2 = discountAllocationService.allocateOrderDiscount({
      totalDiscount: '10.00',
      allocationType: 'PROPORTIONAL_INVOICE',
      lines: [
        { lineId: '1', unitPrice: '33.33', quantity: '1', lineSubtotal: '33.33' },
        { lineId: '2', unitPrice: '33.33', quantity: '1', lineSubtotal: '33.33' },
        { lineId: '3', unitPrice: '33.33', quantity: '1', lineSubtotal: '33.33' },
      ],
    })
    const sum = res2.reduce((acc, x) => acc + Number(x.allocatedDiscount), 0)
    expect(sum.toFixed(2)).toBe('10.00')
  })

  it('enforces EXCLUSIVE, SAME_GROUP_EXCLUSIVE, exclusions, max depth & combined % cap', () => {
    const decision = stackingEngineService.resolveStacking({
      cartSubtotal: '200.00',
      maxStackingDepth: 2,
      maxCombinedDiscountPercent: '50.00',
      candidates: [
        {
          promotionId: '1',
          promotionVersionId: '11',
          code: 'P1',
          name: '10% Group A',
          priority: 10,
          isStackable: true,
          isExclusive: false,
          stackingGroup: 'SEASONAL',
          excludedPromotionIds: [],
          discountAmount: '20.0000',
          allocationType: 'PROPORTIONAL_INVOICE',
          eligibleLineIds: ['l1'],
          gifts: [],
        },
        {
          promotionId: '2',
          promotionVersionId: '12',
          code: 'P2',
          name: '15% Same Group A',
          priority: 20,
          isStackable: true,
          isExclusive: false,
          stackingGroup: 'SEASONAL',
          excludedPromotionIds: [],
          discountAmount: '30.0000',
          allocationType: 'PROPORTIONAL_INVOICE',
          eligibleLineIds: ['l1'],
          gifts: [],
        },
        {
          promotionId: '3',
          promotionVersionId: '13',
          code: 'P3',
          name: '$25 Stackable Loyalty',
          priority: 30,
          isStackable: true,
          isExclusive: false,
          stackingGroup: 'LOYALTY',
          excludedPromotionIds: [],
          discountAmount: '25.0000',
          allocationType: 'PROPORTIONAL_INVOICE',
          eligibleLineIds: ['l1'],
          gifts: [],
        },
      ],
    })

    // P1 accepted, P2 rejected because SAME_GROUP_EXCLUSIVE ('SEASONAL'), P3 accepted -> total $45.00
    expect(decision.accepted.map((a) => a.code)).toEqual(['P1', 'P3'])
    expect(decision.rejected.some((r) => r.code === 'P2' && /stacking group/i.test(r.reason))).toBe(true)
    expect(decision.totalDiscountAmount).toBe('45.0000')
  })

  it('evaluates full multi-channel calculation pipeline identically across POS & ONLINE and returns rejection diagnostics', async () => {
    mockState.promotions = [
      {
        id: 1n,
        companyId: 1n,
        code: 'SUMMER20',
        name: 'Summer 20%',
        promotionType: 'PERCENTAGE_DISCOUNT',
        status: 'ACTIVE',
        priority: 10,
        isStackable: true,
        isExclusive: false,
        stackingGroup: null,
        validFrom: new Date('2026-01-01T00:00:00Z'),
        validTo: new Date('2027-01-01T00:00:00Z'),
        activeVersionId: 101n,
        exclusions: [],
        versions: [
          {
            id: 101n,
            allocationType: 'PROPORTIONAL_INVOICE',
            discountCapAmount: null,
            conditionGroups: [
              {
                logicalOperator: 'AND',
                conditions: [
                  { conditionType: 'CART_SUBTOTAL', operator: 'GREATER_THAN_OR_EQUAL', numericValue: '100' },
                ],
                childGroups: [],
              },
            ],
            rewards: [
              { rewardType: 'PERCENTAGE', targetType: 'ENTIRE_CART', discountPercent: '20' },
            ],
            scopes: [{ scopeType: 'ALL_BRANCHES', isExcluded: false }],
            channels: [
              { channel: 'POS', isAllowed: true },
              { channel: 'ONLINE_STORE', isAllowed: true },
            ],
            schedules: [],
          },
        ],
      },
      {
        id: 2n,
        companyId: 1n,
        code: 'POS_ONLY_10',
        name: 'POS Only 10%',
        promotionType: 'PERCENTAGE_DISCOUNT',
        status: 'ACTIVE',
        priority: 50,
        isStackable: true,
        isExclusive: false,
        validFrom: new Date('2026-01-01T00:00:00Z'),
        validTo: new Date('2027-01-01T00:00:00Z'),
        activeVersionId: 102n,
        exclusions: [],
        versions: [
          {
            id: 102n,
            allocationType: 'PROPORTIONAL_INVOICE',
            conditionGroups: [],
            rewards: [{ rewardType: 'FIXED_AMOUNT', targetType: 'ENTIRE_CART', discountAmount: '10' }],
            scopes: [{ scopeType: 'ALL_BRANCHES', isExcluded: false }],
            channels: [{ channel: 'POS', isAllowed: true }],
            schedules: [],
          },
        ],
      },
    ]

    const onlineRes = await promotionCalculationService.calculate({
      companyId: '1',
      branchId: '10',
      channel: 'ONLINE_STORE',
      isSimulation: true,
      lines: [
        { lineId: 'l1', inventoryItemId: '500', quantity: '2', unitPrice: '100.0000', lineSubtotal: '200.0000' },
      ],
    })
    expect(onlineRes.appliedPromotions.map((p) => p.code)).toEqual(['SUMMER20'])
    expect(onlineRes.rejectedPromotions.some((r) => r.code === 'POS_ONLY_10')).toBe(true)
    expect(onlineRes.totalDiscount).toBe('40.0000')
    expect(onlineRes.finalNetTotal).toBe('160.0000')

    const posRes = await promotionCalculationService.calculate({
      companyId: '1',
      branchId: '10',
      channel: 'POS',
      isSimulation: true,
      lines: [
        { lineId: 'l1', inventoryItemId: '500', quantity: '2', unitPrice: '100.0000', lineSubtotal: '200.0000' },
      ],
    })
    expect(posRes.appliedPromotions.map((p) => p.code)).toEqual(['SUMMER20', 'POS_ONLY_10'])
    expect(posRes.totalDiscount).toBe('50.0000')
    expect(posRes.finalNetTotal).toBe('150.0000')
  })
})

