import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { couponLifecycleService } from '@/modules/promotions/services/coupon-lifecycle.service'

describe('Coupon Codes Server-Side Pagination & Multi-Criteria Filtering', () => {
  let companyId = '1'
  let promotionId: bigint | null = null
  let campaignId: bigint | null = null
  const createdCouponIds: bigint[] = []

  beforeAll(async () => {
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } })
    companyId = company.id.toString()

    const uniqueSuffix = Date.now().toString(36).toUpperCase()
    const now = new Date()
    const past = new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000)
    const pastEnd = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000)
    const futureStart = new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000)
    const futureEnd = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000)

    const promo = await prisma.promotion.create({
      data: {
        companyId: company.id,
        code: `TEST_PAGE_PROMO_${uniqueSuffix}`,
        name: `Pagination Test Promo ${uniqueSuffix}`,
        promotionType: 'COUPON_BASED',
        status: 'ACTIVE',
        priority: 100,
        validFrom: past,
        validTo: futureEnd,
      },
    })
    promotionId = promo.id

    const camp = await prisma.couponCampaign.create({
      data: {
        companyId: company.id,
        promotionId: promo.id,
        name: `Test Campaign ${uniqueSuffix}`,
        campaignType: 'UNIQUE_BULK_CODES',
        codePrefix: `PG${uniqueSuffix.slice(-4)}`,
        codeLength: 6,
        maxUsesPerCoupon: 3,
        maxUsesPerCustomer: 3,
        validFrom: past,
        validTo: futureEnd,
        status: 'ACTIVE',
      },
    })
    campaignId = camp.id

    const fixtures = [
      {
        code: `PG-${uniqueSuffix}-UNUSED`,
        status: 'CREATED' as const,
        maxRedemptions: 3,
        currentRedemptions: 0,
        reservedCount: 0,
        validFrom: past,
        validTo: futureEnd,
      },
      {
        code: `PG-${uniqueSuffix}-PARTIAL`,
        status: 'PARTIALLY_REDEEMED' as const,
        maxRedemptions: 3,
        currentRedemptions: 1,
        reservedCount: 0,
        validFrom: past,
        validTo: futureEnd,
      },
      {
        code: `PG-${uniqueSuffix}-EXHAUSTED`,
        status: 'REDEEMED' as const,
        maxRedemptions: 3,
        currentRedemptions: 3,
        reservedCount: 0,
        validFrom: past,
        validTo: futureEnd,
      },
      {
        code: `PG-${uniqueSuffix}-RESERVED`,
        status: 'RESERVED' as const,
        maxRedemptions: 3,
        currentRedemptions: 0,
        reservedCount: 1,
        validFrom: past,
        validTo: futureEnd,
      },
      {
        code: `PG-${uniqueSuffix}-EXPIRED`,
        status: 'EXPIRED' as const,
        maxRedemptions: 3,
        currentRedemptions: 0,
        reservedCount: 0,
        validFrom: past,
        validTo: pastEnd,
      },
      {
        code: `PG-${uniqueSuffix}-UPCOMING`,
        status: 'CREATED' as const,
        maxRedemptions: 3,
        currentRedemptions: 0,
        reservedCount: 0,
        validFrom: futureStart,
        validTo: futureEnd,
      },
    ]

    for (const f of fixtures) {
      const cpn = await prisma.coupon.create({
        data: {
          companyId: company.id,
          campaignId: camp.id,
          code: f.code,
          codeNormalized: f.code.toUpperCase(),
          status: f.status,
          maxRedemptions: f.maxRedemptions,
          currentRedemptions: f.currentRedemptions,
          reservedCount: f.reservedCount,
          validFrom: f.validFrom,
          validTo: f.validTo,
        },
      })
      createdCouponIds.push(cpn.id)
    }
  })

  afterAll(async () => {
    if (createdCouponIds.length > 0) {
      await prisma.coupon.deleteMany({ where: { id: { in: createdCouponIds } } })
    }
    if (campaignId) {
      await prisma.couponCampaign.deleteMany({ where: { id: campaignId } })
    }
    if (promotionId) {
      await prisma.promotion.deleteMany({ where: { id: promotionId } })
    }
  })

  it('paginates coupons without overlapping items across pages', async () => {
    if (!campaignId) throw new Error('campaignId missing')
    const campStr = campaignId.toString()
    const p1 = await couponLifecycleService.listCouponsPaginated({
      companyId,
      campaignId: campStr,
      page: 1,
      pageSize: 2,
    })
    const p2 = await couponLifecycleService.listCouponsPaginated({
      companyId,
      campaignId: campStr,
      page: 2,
      pageSize: 2,
    })

    expect(p1.total).toBe(6)
    expect(p1.totalPages).toBe(3)
    expect(p1.items).toHaveLength(2)
    expect(p2.items).toHaveLength(2)

    const ids1 = new Set(p1.items.map((i) => i.id.toString()))
    for (const row of p2.items) {
      expect(ids1.has(row.id.toString())).toBe(false)
    }
  })

  it('filters by code search, status, validity window, and redemption usage', async () => {
    if (!campaignId) throw new Error('campaignId missing')
    const campStr = campaignId.toString()

    const bySearch = await couponLifecycleService.listCouponsPaginated({
      companyId,
      campaignId: campStr,
      search: 'partial',
    })
    expect(bySearch.total).toBe(1)
    expect(bySearch.items[0].code).toContain('PARTIAL')

    const byStatus = await couponLifecycleService.listCouponsPaginated({
      companyId,
      campaignId: campStr,
      status: 'REDEEMED',
    })
    expect(byStatus.total).toBe(1)
    expect(byStatus.items[0].code).toContain('EXHAUSTED')

    const activeWindow = await couponLifecycleService.listCouponsPaginated({
      companyId,
      campaignId: campStr,
      validity: 'ACTIVE',
    })
    expect(activeWindow.total).toBe(4)

    const expiredWindow = await couponLifecycleService.listCouponsPaginated({
      companyId,
      campaignId: campStr,
      validity: 'EXPIRED',
    })
    expect(expiredWindow.total).toBe(1)
    expect(expiredWindow.items[0].code).toContain('EXPIRED')

    const upcomingWindow = await couponLifecycleService.listCouponsPaginated({
      companyId,
      campaignId: campStr,
      validity: 'UPCOMING',
    })
    expect(upcomingWindow.total).toBe(1)
    expect(upcomingWindow.items[0].code).toContain('UPCOMING')

    const partialUsage = await couponLifecycleService.listCouponsPaginated({
      companyId,
      campaignId: campStr,
      usage: 'PARTIALLY_USED',
    })
    expect(partialUsage.total).toBe(1)
    expect(partialUsage.items[0].code).toContain('PARTIAL')

    const exhaustedUsage = await couponLifecycleService.listCouponsPaginated({
      companyId,
      campaignId: campStr,
      usage: 'EXHAUSTED',
    })
    expect(exhaustedUsage.total).toBe(1)
    expect(exhaustedUsage.items[0].code).toContain('EXHAUSTED')

    const reservedUsage = await couponLifecycleService.listCouponsPaginated({
      companyId,
      campaignId: campStr,
      usage: 'RESERVED',
    })
    expect(reservedUsage.total).toBe(1)
    expect(reservedUsage.items[0].code).toContain('RESERVED')

    const unusedUsage = await couponLifecycleService.listCouponsPaginated({
      companyId,
      campaignId: campStr,
      usage: 'UNUSED',
    })
    expect(unusedUsage.total).toBe(3)
  })
})
