import { describe, it, expect, vi, beforeEach } from 'vitest'

const mockState = vi.hoisted(() => ({
  promotions: [] as any[],
  coupons: [] as any[],
  redemptions: [] as any[],
}))

vi.mock('@/modules/rbac/services/operation-authorizer.server', () => ({
  authorizeOperation: vi.fn(async () => ({ allowed: true, reason: 'AUTHORIZED', employeeId: '1' })),
}))

vi.mock('@/lib/events/outbox', () => ({
  stageEventInOutbox: vi.fn(async () => ({})),
}))

vi.mock('@/lib/db/prisma', () => {
  const txMock: any = {
    coupon: {
      findFirst: vi.fn(async ({ where }: any) =>
        mockState.coupons.find((c) => c.codeNormalized === where.codeNormalized) ?? null
      ),
      updateMany: vi.fn(async ({ where, data }: any) => {
        const c = mockState.coupons.find((x) => x.id === where.id)
        if (!c) return { count: 0 }
        c.currentRedemptions += data.currentRedemptions?.increment ?? 0
        return { count: 1 }
      }),
    },
    couponRedemption: {
      findFirst: vi.fn(async ({ where }: any) =>
        mockState.redemptions.find((r) => r.idempotencyKey === where.idempotencyKey) ?? null
      ),
      create: vi.fn(async ({ data }: any) => {
        const row = { id: BigInt(mockState.redemptions.length + 1), ...data }
        mockState.redemptions.push(row)
        return row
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
          couponValidationRateLimitPerMin: 1000,
          giftOutOfStockBehavior: 'SKIP_GIFT',
          defaultReturnPolicy: 'RECALCULATE_ELIGIBILITY',
          fallbackCalculationBehavior: 'ALLOW_WITHOUT_PROMOS',
          requirePromotionApproval: true,
          autoExpireEnabled: true,
        })),
      },
      promotion: {
        findMany: vi.fn(async () => mockState.promotions),
        count: vi.fn(async () => mockState.promotions.length),
      },
      coupon: txMock.coupon,
      stockBalance: { findFirst: vi.fn(async () => null) },
      promotionCalculationLog: { create: vi.fn(async () => ({})) },
      $transaction: vi.fn(async (cb: any) => cb(txMock)),
    },
  }
})

import { promotionCalculationService } from '@/modules/promotions/services/promotion-calculation.service'
import { couponLifecycleService } from '@/modules/promotions/services/coupon-lifecycle.service'
import { promotionManagementService } from '@/modules/promotions/services/promotion-management.service'
import { promotionCacheService } from '@/modules/promotions/services/promotion-cache.service'

function p95(samplesMs: number[]): number {
  const sorted = [...samplesMs].sort((a, b) => a - b)
  const idx = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))
  return sorted[idx]
}

describe('Promotions Engine P95 Latency Benchmarks', () => {
  beforeEach(() => {
    mockState.promotions = Array.from({ length: 20 }, (_, i) => ({
      id: BigInt(i + 1),
      companyId: 1n,
      code: `BENCH_${i + 1}`,
      name: `Bench Promo ${i + 1}`,
      promotionType: 'PERCENTAGE_DISCOUNT',
      status: 'ACTIVE',
      priority: 10 + i,
      isStackable: true,
      isExclusive: false,
      validFrom: new Date('2026-01-01T00:00:00Z'),
      validTo: new Date('2027-01-01T00:00:00Z'),
      activeVersionId: BigInt(100 + i),
      exclusions: [],
      versions: [
        {
          id: BigInt(100 + i),
          allocationType: 'PROPORTIONAL_INVOICE',
          conditionGroups: [],
          rewards: [{ rewardType: 'PERCENTAGE', targetType: 'ENTIRE_CART', discountPercent: '5' }],
          scopes: [{ scopeType: 'ALL_BRANCHES', isExcluded: false }],
          channels: [{ channel: 'POS', isAllowed: true }],
          schedules: [],
        },
      ],
    }))
    mockState.coupons = [
      {
        id: 1n,
        companyId: 1n,
        codeNormalized: 'FAST10',
        status: 'ISSUED',
        maxRedemptions: 1000,
        currentRedemptions: 0,
        reservedCount: 0,
        validFrom: new Date('2026-01-01T00:00:00Z'),
        validTo: new Date('2027-01-01T00:00:00Z'),
        campaign: { promotionId: 1n },
      },
    ]
    mockState.redemptions = []
    couponLifecycleService.clearRateLimits()
    promotionCacheService.invalidateCompany('1')
  })

  it('meets P95 latency SLOs for Calculation (<=200ms), Validation (<=100ms), Redemption (<=250ms), and List (<=300ms)', async () => {
    const iterations = 40

    const calcTimes: number[] = []
    for (let i = 0; i < iterations; i++) {
      const t0 = performance.now()
      await promotionCalculationService.calculate({
        companyId: '1',
        branchId: '1',
        channel: 'POS',
        lines: [
          { lineId: 'l1', inventoryItemId: '1', quantity: '2', unitPrice: '100.00' },
          { lineId: 'l2', inventoryItemId: '2', quantity: '1', unitPrice: '50.00' },
        ],
      })
      calcTimes.push(performance.now() - t0)
    }
    expect(p95(calcTimes)).toBeLessThanOrEqual(200)

    const valTimes: number[] = []
    for (let i = 0; i < iterations; i++) {
      const t0 = performance.now()
      await couponLifecycleService.validateCoupon({
        companyId: '1',
        code: 'FAST10',
        channel: 'POS',
      })
      valTimes.push(performance.now() - t0)
    }
    expect(p95(valTimes)).toBeLessThanOrEqual(100)

    const redeemTimes: number[] = []
    for (let i = 0; i < iterations; i++) {
      const t0 = performance.now()
      await couponLifecycleService.redeemCoupon({
        companyId: '1',
        code: 'FAST10',
        promotionId: '1',
        channel: 'POS',
        discountAmount: '10.0000',
        idempotencyKey: `BENCH-RED-${i}`,
      })
      redeemTimes.push(performance.now() - t0)
    }
    expect(p95(redeemTimes)).toBeLessThanOrEqual(250)

    const listTimes: number[] = []
    for (let i = 0; i < iterations; i++) {
      const t0 = performance.now()
      await promotionManagementService.listPromotions({ companyId: '1', page: 1, pageSize: 25 })
      listTimes.push(performance.now() - t0)
    }
    expect(p95(listTimes)).toBeLessThanOrEqual(300)
  })
})

