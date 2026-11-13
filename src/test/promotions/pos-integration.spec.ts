import { describe, it, expect, vi, beforeEach } from 'vitest'

const mockState = vi.hoisted(() => ({
  promotions: [] as any[],
  coupons: [] as any[],
  stockBalances: [] as any[],
  applications: [] as any[],
  usages: [] as any[],
  redemptions: [] as any[],
  outbox: [] as any[],
  allowAuth: true,
  fallbackBehavior: 'ALLOW_WITHOUT_PROMOS' as 'ALLOW_WITHOUT_PROMOS' | 'BLOCK_CHECKOUT',
  forceDbFailure: false,
}))

vi.mock('@/modules/rbac/services/operation-authorizer.server', () => ({
  authorizeOperation: vi.fn(async ({ permission, employeeId }: any) => {
    if (!mockState.allowAuth || (permission === 'promotions.pos.override_stacking' && !employeeId)) {
      return { allowed: false, reason: `Denied ${permission}`, employeeId }
    }
    return { allowed: true, reason: 'AUTHORIZED', employeeId: employeeId ?? '10' }
  }),
}))

vi.mock('@/lib/events/outbox', () => ({
  stageEventInOutbox: vi.fn(async (ev: any) => {
    mockState.outbox.push(ev)
    return ev
  }),
}))

vi.mock('@/lib/db/prisma', () => {
  const txMock: any = {
    coupon: {
      findFirst: vi.fn(async ({ where }: any) =>
        mockState.coupons.find((c) => c.codeNormalized === where.codeNormalized) ?? null
      ),
      updateMany: vi.fn(async ({ where, data }: any) => {
        const c = mockState.coupons.find(
          (x) => x.id === where.id && x.currentRedemptions === where.currentRedemptions
        )
        if (!c) return { count: 0 }
        if (data.currentRedemptions?.increment) c.currentRedemptions += data.currentRedemptions.increment
        c.status = data.status ?? c.status
        return { count: 1 }
      }),
    },
    couponRedemption: {
      findFirst: vi.fn(async ({ where }: any) =>
        mockState.redemptions.find((r) => r.idempotencyKey === where.idempotencyKey) ?? null
      ),
      create: vi.fn(async ({ data }: any) => {
        const r = { id: BigInt(mockState.redemptions.length + 1), ...data }
        mockState.redemptions.push(r)
        return r
      }),
    },
    promotionApplication: {
      create: vi.fn(async ({ data }: any) => {
        const app = { id: BigInt(mockState.applications.length + 1), ...data }
        mockState.applications.push(app)
        return app
      }),
    },
    promotionUsage: {
      findMany: vi.fn(async () => mockState.usages),
      findFirst: vi.fn(async ({ where }: any) =>
        mockState.usages.find(
          (u) =>
            u.promotionId === where.promotionId &&
            (u.customerId ?? null) === (where.customerId ?? null)
        ) ?? null
      ),
      create: vi.fn(async ({ data }: any) => {
        const u = { id: BigInt(mockState.usages.length + 1), ...data }
        mockState.usages.push(u)
        return u
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const u = mockState.usages.find((x) => x.id === where.id)
        if (u) Object.assign(u, data)
        return u
      }),
    },
  }

  return {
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
          fallbackCalculationBehavior: mockState.fallbackBehavior,
          requirePromotionApproval: true,
          autoExpireEnabled: true,
        })),
      },
      promotion: {
        findMany: vi.fn(async () => {
          if (mockState.forceDbFailure) throw new Error('Simulated promotion engine timeout')
          return mockState.promotions
        }),
      },
      coupon: txMock.coupon,
      stockBalance: {
        findFirst: vi.fn(async ({ where }: any) =>
          mockState.stockBalances.find((s) => s.inventoryItemId === where.inventoryItemId) ?? null
        ),
      },
      promotionCalculationLog: { create: vi.fn(async () => ({})) },
      $transaction: vi.fn(async (cb: any) => cb(txMock)),
    },
  }
})

import { posPromotionService } from '@/modules/pos/services/pos-promotion.service'
import { promotionApplicationService } from '@/modules/promotions/services/promotion-application.service'
import { promotionCacheService } from '@/modules/promotions/services/promotion-cache.service'
import { usePOSCartStore } from '@/modules/pos/stores/pos-cart.store'
import { prisma } from '@/lib/db/prisma'

describe('POS Promotion, Coupon, Manual Discount & Fallback Integration', () => {
  beforeEach(() => {
    mockState.promotions = [
      {
        id: 10n,
        companyId: 1n,
        code: 'VIP15',
        name: 'VIP 15% Off',
        promotionType: 'PERCENTAGE_DISCOUNT',
        status: 'ACTIVE',
        priority: 10,
        isStackable: true,
        isExclusive: false,
        validFrom: new Date('2026-01-01T00:00:00Z'),
        validTo: new Date('2027-01-01T00:00:00Z'),
        activeVersionId: 110n,
        exclusions: [],
        versions: [
          {
            id: 110n,
            allocationType: 'PROPORTIONAL_INVOICE',
            conditionGroups: [
              {
                logicalOperator: 'AND',
                conditions: [{ conditionType: 'CUSTOMER_GROUP', operator: 'EQUALS', entityId: '7' }],
                childGroups: [],
              },
            ],
            rewards: [{ rewardType: 'PERCENTAGE', targetType: 'ENTIRE_CART', discountPercent: '15' }],
            scopes: [{ scopeType: 'ALL_BRANCHES', isExcluded: false }],
            channels: [{ channel: 'POS', isAllowed: true }],
            schedules: [],
          },
        ],
      },
      {
        id: 20n,
        companyId: 1n,
        code: 'SAVE10C',
        name: '$10 Coupon',
        promotionType: 'COUPON_DISCOUNT',
        status: 'ACTIVE',
        priority: 20,
        isStackable: true,
        isExclusive: false,
        isCouponRequired: true,
        validFrom: new Date('2026-01-01T00:00:00Z'),
        validTo: new Date('2027-01-01T00:00:00Z'),
        activeVersionId: 120n,
        exclusions: [],
        versions: [
          {
            id: 120n,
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
    mockState.coupons = [
      {
        id: 500n,
        companyId: 1n,
        codeNormalized: 'SAVE10',
        status: 'ISSUED',
        maxRedemptions: 10,
        currentRedemptions: 0,
        reservedCount: 0,
        validFrom: new Date('2026-01-01T00:00:00Z'),
        validTo: new Date('2027-01-01T00:00:00Z'),
        campaign: { promotionId: 20n },
      },
    ]
    mockState.applications = []
    mockState.usages = []
    mockState.redemptions = []
    mockState.outbox = []
    mockState.allowAuth = true
    mockState.forceDbFailure = false
    mockState.fallbackBehavior = 'ALLOW_WITHOUT_PROMOS'
    promotionCacheService.invalidateCompany('1')
    usePOSCartStore.getState().clearCart()
  })

  it('recalculates POS preview on customer group change and coupon apply/remove', async () => {
    const walkIn = await posPromotionService.previewCartPromotions({
      branchId: '1',
      customerGroupId: null,
      couponCodes: [],
      lines: [{ lineId: 'l1', inventoryItemId: '101', quantity: '1', unitPrice: '100.0000' }],
    })
    expect(walkIn.totalDiscount).toBe('0.0000')

    // Switching to VIP Customer Group 7 triggers 15% + SAVE10 coupon adds $10 = $25.00
    const vipWithCoupon = await posPromotionService.previewCartPromotions({
      branchId: '1',
      customerGroupId: '7',
      couponCodes: ['SAVE10'],
      lines: [{ lineId: 'l1', inventoryItemId: '101', quantity: '1', unitPrice: '100.0000' }],
    })
    expect(vipWithCoupon.appliedPromotions.map((p) => p.code)).toEqual(['VIP15', 'SAVE10C'])
    expect(vipWithCoupon.totalDiscount).toBe('25.0000')
    expect(vipWithCoupon.finalNetTotal).toBe('75.0000')

    // Zero DB mutation on preview
    expect(mockState.redemptions.length).toBe(0)
    expect(mockState.applications.length).toBe(0)

    // Zustand cart store coupon add/remove
    const store = usePOSCartStore.getState()
    store.addCouponCode('save10')
    expect(usePOSCartStore.getState().appliedCoupons).toEqual(['SAVE10'])
    store.removeCouponCode('SAVE10')
    expect(usePOSCartStore.getState().appliedCoupons).toEqual([])
  })

  it('enforces manual discount policy (blocks combining w/ promo & checks supervisor approval)', async () => {
    // Blocked when promo applied and allowManualDiscountWithPromo = false
    const combinedCheck = await posPromotionService.authorizeManualDiscount({
      companyId: '1',
      branchId: '1',
      cashierEmployeeId: '10',
      cartSubtotal: '100.00',
      manualDiscountAmount: '10.00',
      appliedPromotionsCount: 1,
    })
    expect(combinedCheck.allowed).toBe(false)

    // Above 20% threshold blocked without supervisor
    const unapprovedOverCap = await posPromotionService.authorizeManualDiscount({
      companyId: '1',
      branchId: '1',
      cashierEmployeeId: '10',
      cartSubtotal: '100.00',
      manualDiscountAmount: '30.00',
      appliedPromotionsCount: 0,
    })
    expect(unapprovedOverCap.allowed).toBe(false)
    expect(unapprovedOverCap.requiresSupervisorApproval).toBe(true)

    // Supervisor approval succeeds
    const approvedOverCap = await posPromotionService.authorizeManualDiscount({
      companyId: '1',
      branchId: '1',
      cashierEmployeeId: '10',
      approvedByEmployeeId: '2',
      cartSubtotal: '100.00',
      manualDiscountAmount: '30.00',
      appliedPromotionsCount: 0,
    })
    expect(approvedOverCap.allowed).toBe(true)
  })

  it('persists PromotionApplication, redeems coupons & emits outbox atomically; gracefully falls back on outage', async () => {
    const calc = await posPromotionService.previewCartPromotions({
      branchId: '1',
      customerId: '88',
      customerGroupId: '7',
      couponCodes: ['SAVE10'],
      lines: [{ lineId: 'l1', inventoryItemId: '101', quantity: '1', unitPrice: '100.0000' }],
    })

    await prisma.$transaction(async (tx: any) => {
      await promotionApplicationService.persistApplicationsInTx(tx, {
        companyId: '1',
        branchId: '1',
        channel: 'POS',
        salesInvoiceId: '999',
        customerId: '88',
        cashierEmployeeId: '10',
        idempotencyKey: 'CHK-1',
        calculationResult: calc,
        persistedLines: [
          {
            lineId: 'l1',
            salesInvoiceLineId: '9991',
            inventoryItemId: '101',
            quantity: '1.0000',
            unitPriceBefore: '100.0000',
          },
        ],
      })
    })

    expect(mockState.applications.length).toBe(2)
    expect(mockState.redemptions.length).toBe(1)
    expect(mockState.usages.length).toBe(2)
    expect(mockState.outbox.some((e) => e.eventType === 'coupon.redeemed')).toBe(true)
    expect(mockState.outbox.some((e) => e.eventType === 'promotion.applied')).toBe(true)

    // Fallback test when engine fails
    promotionCacheService.invalidateCompany('1')
    mockState.forceDbFailure = true
    const fallback = await posPromotionService.previewCartPromotions({
      branchId: '1',
      lines: [{ lineId: 'l1', inventoryItemId: '101', quantity: '1', unitPrice: '100.0000' }],
    })
    expect(fallback.fallbackUsed).toBe(true)
    expect(fallback.totalDiscount).toBe('0.0000')
    expect(fallback.finalNetTotal).toBe('100.0000')
  })
})

