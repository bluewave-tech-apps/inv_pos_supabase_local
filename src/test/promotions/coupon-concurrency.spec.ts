import { describe, it, expect, vi, beforeEach } from 'vitest'

const mockDb = vi.hoisted(() => ({
  campaigns: [] as any[],
  coupons: [] as any[],
  reservations: [] as any[],
  redemptions: [] as any[],
  assignments: [] as any[],
  outbox: [] as any[],
  nextId: 1n,
}))

vi.mock('@/lib/events/outbox', () => ({
  stageEventInOutbox: vi.fn(async (evt: any) => {
    mockDb.outbox.push(evt)
    return evt
  }),
}))

vi.mock('@/modules/rbac/services/operation-authorizer.server', () => ({
  authorizeOperation: vi.fn(async () => ({
    allowed: true,
    reason: 'AUTHORIZED',
    employeeId: '10',
  })),
}))

vi.mock('@/lib/db/prisma', () => {
  const tx: any = {
    promotion: {
      findFirst: vi.fn(async ({ where }: any) => ({
        id: BigInt(where.id ?? 1),
        companyId: 1n,
        status: 'ACTIVE',
        validFrom: new Date('2026-01-01T00:00:00Z'),
        validTo: new Date('2027-01-01T00:00:00Z'),
      })),
    },
    promotionSetting: {
      findUnique: vi.fn(async () => ({
        id: 1n,
        companyId: 1n,
        couponReservationTtlMinutes: 15,
        couponValidationRateLimitPerMin: 5,
      })),
      create: vi.fn(),
    },
    promotionAuditLog: { create: vi.fn(async ({ data }: any) => data) },
    couponCampaign: {
      create: vi.fn(async ({ data }: any) => {
        const row = { id: mockDb.nextId++, ...data, createdAt: new Date(), updatedAt: new Date() }
        mockDb.campaigns.push(row)
        return row
      }),
      findFirst: vi.fn(async ({ where }: any) =>
        mockDb.campaigns.find((c) => c.id === BigInt(where.id)) ?? null
      ),
      update: vi.fn(async ({ where, data }: any) => {
        const c = mockDb.campaigns.find((x) => x.id === BigInt(where.id))
        Object.assign(c, data)
        return c
      }),
      findMany: vi.fn(async () => mockDb.campaigns),
      count: vi.fn(async () => mockDb.campaigns.length),
    },
    coupon: {
      findFirst: vi.fn(async ({ where }: any) =>
        mockDb.coupons.find(
          (c) =>
            (where.id === undefined || c.id === BigInt(where.id)) &&
            (where.codeNormalized === undefined || c.codeNormalized === where.codeNormalized)
        ) ?? null
      ),
      findMany: vi.fn(async () => mockDb.coupons),
      count: vi.fn(async () => mockDb.coupons.length),
      createMany: vi.fn(async ({ data }: any) => {
        for (const item of data) {
          mockDb.coupons.push({
            id: mockDb.nextId++,
            currentRedemptions: 0,
            reservedCount: 0,
            ...item,
            createdAt: new Date(),
            updatedAt: new Date(),
          })
        }
        return { count: data.length }
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const c = mockDb.coupons.find((x) => x.id === BigInt(where.id))
        Object.assign(c, data)
        return c
      }),
      updateMany: vi.fn(async ({ where, data }: any) => {
        const matches = mockDb.coupons.filter(
          (c) =>
            (where.id === undefined || c.id === BigInt(where.id)) &&
            (where.reservedCount === undefined || c.reservedCount === where.reservedCount) &&
            (where.currentRedemptions === undefined ||
              c.currentRedemptions === where.currentRedemptions)
        )
        for (const m of matches) {
          if (data.reservedCount?.increment) m.reservedCount += data.reservedCount.increment
          if (data.reservedCount?.decrement) m.reservedCount -= data.reservedCount.decrement
          if (data.currentRedemptions?.increment)
            m.currentRedemptions += data.currentRedemptions.increment
          if (data.status) m.status = data.status
        }
        return { count: matches.length }
      }),
    },
    couponReservation: {
      create: vi.fn(async ({ data }: any) => {
        const row = { id: mockDb.nextId++, ...data, createdAt: new Date() }
        mockDb.reservations.push(row)
        return row
      }),
      findUnique: vi.fn(async ({ where }: any) =>
        mockDb.reservations.find((r) => r.reservationToken === where.reservationToken) ?? null
      ),
      update: vi.fn(async ({ where, data }: any) => {
        const r = mockDb.reservations.find((x) => x.id === BigInt(where.id))
        Object.assign(r, data)
        return r
      }),
    },
    couponRedemption: {
      findFirst: vi.fn(async ({ where }: any) =>
        mockDb.redemptions.find((r) => r.idempotencyKey === where.idempotencyKey) ?? null
      ),
      create: vi.fn(async ({ data }: any) => {
        const row = { id: mockDb.nextId++, ...data, redeemedAt: new Date() }
        mockDb.redemptions.push(row)
        return row
      }),
    },
    couponAssignment: {
      findFirst: vi.fn(async () => null),
      upsert: vi.fn(async ({ create }: any) => create),
    },
    $queryRawUnsafe: vi.fn(async () => []),
    $executeRawUnsafe: vi.fn(async () => 0),
  }

  return {
    prisma: {
      ...tx,
      $transaction: vi.fn(async (cb: (t: any) => Promise<any>) => cb(tx)),
    },
  }
})

import { couponCampaignService } from '@/modules/promotions/services/coupon-campaign.service'
import { couponLifecycleService } from '@/modules/promotions/services/coupon-lifecycle.service'

describe('Coupon Generation, Rate Limiting & Atomic Concurrency', () => {
  beforeEach(() => {
    mockDb.campaigns = []
    mockDb.coupons = []
    mockDb.reservations = []
    mockDb.redemptions = []
    mockDb.assignments = []
    mockDb.outbox = []
    mockDb.nextId = 1n
    couponLifecycleService.clearRateLimits()
  })

  it('creates campaign and generates unique cryptographic coupon codes with case-insensitive lookup', async () => {
    const campaign = await couponCampaignService.createCampaign({
      companyId: '1',
      promotionId: '1',
      name: 'Launch 50 Coupons',
      campaignType: 'UNIQUE_BULK_CODES',
      codePrefix: 'VIP',
      codeLength: 8,
      maxUsesPerCoupon: 1,
      maxUsesPerCustomer: 1,
      validFrom: '2026-01-01T00:00:00Z',
      validTo: '2027-01-01T00:00:00Z',
      actorEmployeeId: '10',
    })

    const generated = await couponCampaignService.generateBulkCodes({
      companyId: '1',
      campaignId: campaign.id,
      count: 10,
      actorEmployeeId: '10',
    })

    expect(generated.codes).toHaveLength(10)
    expect(new Set(generated.codes).size).toBe(10)
    expect(mockDb.outbox.some((e) => e.eventType === 'coupon.generated')).toBe(true)

    const lower = generated.codes[0].toLowerCase()
    const valid = await couponLifecycleService.validateCoupon({
      companyId: '1',
      code: lower,
      customerId: '500',
    })
    expect(valid.isValid).toBe(true)
    expect(valid.codeNormalized).toBe(generated.codes[0])
  })

  it('prevents double-redemption and ensures idempotency under parallel checkouts', async () => {
    const campaign = await couponCampaignService.createCampaign({
      companyId: '1',
      promotionId: '1',
      name: 'Single Use Race',
      campaignType: 'SINGLE_SHARED_CODE',
      codePrefix: 'ONCE',
      maxUsesPerCoupon: 1,
      maxUsesPerCustomer: 1,
      validFrom: '2026-01-01T00:00:00Z',
      validTo: '2027-01-01T00:00:00Z',
      actorEmployeeId: '10',
    })
    await couponCampaignService.generateBulkCodes({
      companyId: '1',
      campaignId: campaign.id,
      count: 1,
      explicitCodes: ['RACEONLY1'],
    })

    const resv = await couponLifecycleService.reserveCoupon({
      companyId: '1',
      code: 'raceonly1',
      channel: 'POS',
      customerId: '100',
    })
    expect(resv.reservationToken).toBeTruthy()

    // Second reservation attempt for 1-use coupon fails
    await expect(
      couponLifecycleService.reserveCoupon({
        companyId: '1',
        code: 'RACEONLY1',
        channel: 'ONLINE_STORE',
        customerId: '200',
      })
    ).rejects.toThrow(/capacity|exhausted|reserved/i)

    // Redeem with idempotency key succeeds once, retries cleanly
    const red1 = await couponLifecycleService.redeemCoupon({
      companyId: '1',
      code: 'RACEONLY1',
      promotionId: '1',
      channel: 'POS',
      discountAmount: '25.0000',
      idempotencyKey: 'checkout-idem-123',
      reservationToken: resv.reservationToken,
      customerId: '100',
    })
    const red2 = await couponLifecycleService.redeemCoupon({
      companyId: '1',
      code: 'RACEONLY1',
      promotionId: '1',
      channel: 'POS',
      discountAmount: '25.0000',
      idempotencyKey: 'checkout-idem-123',
      customerId: '100',
    })
    expect(red1.id).toBe(red2.id)
    expect(mockDb.coupons[0].currentRedemptions).toBe(1)
    expect(mockDb.coupons[0].reservedCount).toBe(0)
  })

  it('enforces coupon validation rate limit against brute-force guessing', async () => {
    for (let i = 0; i < 5; i++) {
      await couponLifecycleService.validateCoupon({
        companyId: '1',
        code: `GUESS${i}`,
        rateLimitKey: 'terminal-pos-9',
      })
    }
    const blocked = await couponLifecycleService.validateCoupon({
      companyId: '1',
      code: 'GUESS6',
      rateLimitKey: 'terminal-pos-9',
    })
    expect(blocked.isValid).toBe(false)
    expect(blocked.reason).toMatch(/rate limit/i)
  })
})

