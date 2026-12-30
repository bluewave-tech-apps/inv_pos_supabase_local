/**
 * Unit & Integration Tests: Channel-Specific Promotions, Coupons & Draft Switching (T051 - Scenario E)
 */

import { describe, it, expect, vi, afterEach } from 'vitest'
import { ConditionEvaluatorService } from '@/modules/promotions/services/condition-evaluator.service'
import { PromotionCalculationService } from '@/modules/promotions/services/promotion-calculation.service'
import { CouponLifecycleService } from '@/modules/promotions/services/coupon-lifecycle.service'
import { promotionCacheService } from '@/modules/promotions/services/promotion-cache.service'
import { promotionSettingsService } from '@/modules/promotions/services/promotion-settings.service'
import { promotionAuditService } from '@/modules/promotions/services/promotion-audit.service'
import * as promotionAuthService from '@/modules/promotions/services/promotion-auth.service'
import { salesChannelExecutionService } from '@/modules/sales-channels/services/sales-channel-execution.service'
import { SalesOrderService } from '@/modules/sales/services/sales-order.service'
import { salesPolicyService } from '@/modules/sales/services/sales-policy.service'
import { salesAuditService } from '@/modules/sales/services/sales-audit.service'
import { prisma } from '@/lib/db/prisma'
import { createTestUuid } from './test-helpers'

describe('US5: Channel-Specific Promotions & Coupon Validation (T051)', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('evaluates instance-level SALES_CHANNEL UUID inclusion and exclusion in ConditionEvaluatorService', () => {
    const evaluator = new ConditionEvaluatorService()
    const posChannelId = createTestUuid()
    const webChannelId = createTestUuid()

    const baseCtx: any = {
      companyId: '1',
      branchId: '1',
      channel: 'POS',
      salesChannelId: posChannelId,
      salesChannelCode: 'POS-MAIN',
      couponCodes: [],
      evaluatedAt: new Date().toISOString(),
      isSimulation: true,
      cartSubtotal: '1000.0000',
      lines: [],
    }

    // Included SALES_CHANNEL matches
    const matchRes = evaluator.evaluateScopesAndChannels(
      [{ scopeType: 'SALES_CHANNEL', salesChannelId: posChannelId, isExcluded: false }],
      [],
      baseCtx
    )
    expect(matchRes.matched).toBe(true)

    // Excluded SALES_CHANNEL blocks
    const exclRes = evaluator.evaluateScopesAndChannels(
      [{ scopeType: 'SALES_CHANNEL', salesChannelId: posChannelId, isExcluded: true }],
      [],
      baseCtx
    )
    expect(exclRes.matched).toBe(false)

    // Included another SALES_CHANNEL does not match
    const otherRes = evaluator.evaluateScopesAndChannels(
      [{ scopeType: 'SALES_CHANNEL', salesChannelId: webChannelId, isExcluded: false }],
      [],
      baseCtx
    )
    expect(otherRes.matched).toBe(false)
  })

  it('Scenario E: resolves chCtx.code & chCtx.promotionChannel to apply POS-only promo on POS and reject on DIRECT_SALES & ONLINE_STORE', async () => {
    const posChannelId = createTestUuid()
    const directChannelId = createTestUuid()

    vi.spyOn(promotionSettingsService, 'getSettings').mockResolvedValue({
      promotionsEnabled: true,
      maxStackingDepth: 5,
      maxCombinedDiscountPercent: '100',
      allowCouponPlusAutomatic: true,
      manualDiscountPolicy: 'ALLOW_WITH_SUPERVISOR',
      fallbackOnEngineError: false,
      giftOutOfStockBehavior: 'SKIP_GIFT',
      couponValidationRateLimitPerMin: 60,
    } as any)

    vi.spyOn(salesChannelExecutionService, 'resolveChannelContext').mockImplementation(
      async (_db, { channelId }) =>
        ({
          id: channelId,
          companyId: '1',
          code: channelId === posChannelId ? 'POS-STORE' : 'B2B-DIRECT',
          name: channelId === posChannelId ? 'POS Store' : 'Direct Sales',
          channelTypeCode: channelId === posChannelId ? 'POS' : 'DIRECT_SALES',
          promotionChannel: channelId === posChannelId ? 'POS' : 'DIRECT_SALES',
          requireOpenSession: false,
          allowManualPriceOverride: true,
          settings: {} as any,
          orderSettings: {} as any,
        }) as any
    )

    vi.spyOn(promotionCacheService, 'getActivePromotions').mockResolvedValue([
      {
        id: 401n,
        code: 'POS10',
        name: 'POS Only 10%',
        promotionType: 'PERCENTAGE_DISCOUNT',
        priority: 10,
        isStackable: true,
        isExclusive: false,
        stackingGroup: null,
        allocationType: 'PROPORTIONAL_INVOICE',
        discountCapAmount: null,
        applyOncePerOrder: false,
        exclusions: [],
        versions: [
          {
            id: 1n,
            isLocked: true,
            channels: [{ channel: 'POS', isAllowed: true }],
            scopes: [{ scopeType: 'SALES_CHANNEL', salesChannelId: posChannelId, isExcluded: false }],
            schedules: [],
            conditionGroups: [],
            rewards: [
              {
                rewardType: 'PERCENTAGE',
                targetType: 'ENTIRE_CART',
                discountPercent: '10',
              },
            ],
          },
        ],
      },
    ] as any)

    vi.spyOn(prisma.promotionUsage, 'findMany').mockResolvedValue([])
    vi.spyOn(promotionAuditService, 'recordCalculationLog').mockResolvedValue(undefined as any)

    const calcService = new PromotionCalculationService()

    const posResult = await calcService.calculate({
      companyId: '1',
      branchId: '1',
      channel: 'POS',
      salesChannelId: posChannelId,
      isSimulation: true,
      lines: [
        {
          lineId: 'l1',
          inventoryItemId: '1',
          productId: '500',
          quantity: '1',
          unitPrice: '1000.0000',
          lineSubtotal: '1000.0000',
        },
      ],
    })
    expect(posResult.appliedPromotions).toHaveLength(1)
    expect(posResult.appliedPromotions[0].code).toBe('POS10')
    expect(posResult.totalDiscount).toBe('100.0000')

    const directResult = await calcService.calculate({
      companyId: '1',
      branchId: '1',
      channel: 'DIRECT_SALES',
      salesChannelId: directChannelId,
      isSimulation: true,
      lines: [
        {
          lineId: 'l1',
          inventoryItemId: '1',
          productId: '500',
          quantity: '1',
          unitPrice: '1000.0000',
          lineSubtotal: '1000.0000',
        },
      ],
    })
    expect(directResult.appliedPromotions).toHaveLength(0)
    expect(directResult.totalDiscount).toBe('0.0000')
    expect(directResult.rejectedPromotions[0]?.code).toBe('POS10')
  })

  it('rejects Online-only coupon on POS and Direct Sales during validateCoupon and redeemCoupon', async () => {
    const couponService = new CouponLifecycleService()
    couponService.clearRateLimits()

    vi.spyOn(promotionSettingsService, 'getSettings').mockResolvedValue({
      couponValidationRateLimitPerMin: 100,
    } as any)

    const couponMock = {
      id: 77n,
      campaignId: 88n,
      codeNormalized: 'ONLINEONLY',
      status: 'CREATED',
      validFrom: new Date('2026-01-01'),
      validTo: new Date('2027-01-01'),
      maxRedemptions: 100,
      currentRedemptions: 0,
      reservedCount: 0,
      assignedCustomerId: null,
      campaign: {
        id: 88n,
        promotionId: 901n,
        promotion: {
          id: 901n,
          versions: [
            {
              channels: [{ channel: 'ONLINE_STORE', isAllowed: true }],
              scopes: [],
            },
          ],
        },
      },
    }

    vi.spyOn(prisma.coupon, 'findFirst').mockResolvedValue(couponMock as any)

    const posValidation = await couponService.validateCoupon({
      companyId: '1',
      code: 'ONLINEONLY',
      channel: 'POS',
    })
    expect(posValidation.isValid).toBe(false)
    expect(posValidation.reason).toMatch(/channel/i)

    const directValidation = await couponService.validateCoupon({
      companyId: '1',
      code: 'ONLINEONLY',
      channel: 'DIRECT_SALES',
    })
    expect(directValidation.isValid).toBe(false)

    const onlineValidation = await couponService.validateCoupon({
      companyId: '1',
      code: 'ONLINEONLY',
      channel: 'ONLINE_STORE',
    })
    expect(onlineValidation.isValid).toBe(true)

    // redeemCoupon also rejects POS attempt server-side
    vi.spyOn(promotionAuthService, 'authorizePromotionOperation').mockResolvedValue(
      undefined as any
    )
    const txMock: any = {
      couponRedemption: { findFirst: vi.fn().mockResolvedValue(null) },
      coupon: { findFirst: vi.fn().mockResolvedValue(couponMock) },
    }
    vi.spyOn(prisma, '$transaction').mockImplementation(async (cb: any) => cb(txMock))

    await expect(
      couponService.redeemCoupon(
        {
          companyId: '1',
          code: 'ONLINEONLY',
          promotionId: '901',
          channel: 'POS',
          discountAmount: '50.00',
          idempotencyKey: `idem-${Date.now()}`,
        },
        txMock
      )
    ).rejects.toThrow(/channel/i)
  })

  it('re-evaluates promotions on Draft SalesOrder channel switch and drops ineligible POS discount', async () => {
    const posChannelId = createTestUuid()
    const directChannelId = createTestUuid()

    vi.spyOn(salesPolicyService, 'resolveEffectivePolicy').mockResolvedValue({
      requiresManagerApprovalForDiscount: true,
      maxUnapprovedDiscountPercent: '10',
    } as any)
    vi.spyOn(salesAuditService, 'recordInTx').mockResolvedValue(undefined as any)

    const { salesAuthService } = await import('@/modules/sales/services/sales-auth.service')
    const { salesChannelResolutionService } = await import(
      '@/modules/sales-channels/services/sales-channel-resolution.service'
    )
    const { promotionCalculationService } = await import(
      '@/modules/promotions/services/promotion-calculation.service'
    )

    vi.spyOn(salesAuthService, 'assertAuthorized').mockResolvedValue(undefined as any)
    vi.spyOn(salesChannelResolutionService, 'assertUserChannelAccess').mockResolvedValue(
      undefined as any
    )

    const calcSpy = vi
      .spyOn(promotionCalculationService, 'calculate')
      .mockResolvedValue({
        appliedPromotions: [],
        rejectedPromotions: [
          { promotionId: '401', code: 'POS10', name: 'POS Only', reason: 'Channel excluded' },
        ],
        giftLines: [],
        lineAllocations: [],
        couponValidationResults: [],
        totalDiscount: '0.0000',
        fallbackUsed: false,
      } as any)

    let createdLinesData: any[] = []
    let updatedOrderData: any = null

    const txMock: any = {
      salesOrder: {
        findUnique: vi.fn().mockResolvedValue({
          id: 55n,
          companyId: 1n,
          branchId: 1n,
          customerId: 100n,
          orderNumber: 'SO-055',
          status: 'DRAFT',
          approvalStatus: 'NONE',
          salesChannel: 'POS',
          salesChannelId: posChannelId,
          salesTypeId: null,
          subtotal: '1000.0000',
          discountTotal: '100.0000',
          taxTotal: '0.0000',
          grandTotal: '900.0000',
          lines: [
            {
              id: 1n,
              inventoryItemId: 1n,
              warehouseId: 1n,
              orderedQuantity: '1.0000',
              unitOfMeasureId: 1n,
              unitPrice: '1000.0000',
              discountPercent: '0.00',
              taxRate: '0.00',
            },
          ],
        }),
        update: vi.fn().mockImplementation(async ({ data }: any) => {
          updatedOrderData = data
          return {
            id: 55n,
            companyId: 1n,
            branchId: 1n,
            customerId: 100n,
            orderNumber: 'SO-055',
            orderDate: new Date(),
            createdAt: new Date(),
            updatedAt: new Date(),
            status: 'DRAFT',
            approvalStatus: data.approvalStatus,
            paymentStatus: 'UNPAID',
            fulfillmentStatus: 'UNFULFILLED',
            currencyId: 1,
            exchangeRate: '1.000000',
            subtotal: data.subtotal,
            discountTotal: data.discountTotal,
            taxTotal: data.taxTotal,
            grandTotal: data.grandTotal,
            salesChannel: 'DIRECT_SALES',
            salesChannelId: directChannelId,
            customer: { id: 100n, name: 'Test Cust', customerCode: 'C1' },
            branch: { id: 1n, name: 'Main' },
            approvals: [],
            salesInvoices: [],
            lines: [
              {
                id: 2n,
                inventoryItemId: 1n,
                warehouseId: 1n,
                orderedQuantity: 1,
                fulfilledQuantity: 0,
                reservedQuantity: 0,
                invoicedQuantity: 0,
                returnedQuantity: 0,
                unitPrice: 1000,
                discountPercent: 0,
                taxRate: 0,
                lineTotal: 1000,
                inventoryItem: { inventoryCode: 'SKU-1', productVariant: { sku: 'SKU-1', product: { name: 'Item' } } },
                warehouse: { name: 'Main WH' },
              },
            ],
          }
        }),
      },
      inventoryItem: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 1n,
            inventoryCode: 'SKU-1',
            stockUomId: 1n,
            productVariantId: 11n,
            productVariant: { id: 11n, sku: 'SKU-1', productId: 500n, product: { id: 500n, name: 'Item' } },
          },
        ]),
      },
      salesOrderLine: {
        deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
        createMany: vi.fn().mockImplementation(async ({ data }: any) => {
          createdLinesData = data
          return { count: data.length }
        }),
      },
      salesOrderApproval: { updateMany: vi.fn().mockResolvedValue({ count: 0 }) },
    }
    vi.spyOn(prisma, '$transaction').mockImplementation(async (cb: any) => cb(txMock))

    const soService = new SalesOrderService()
    const res = await soService.updateDraftOrder(
      {
        salesOrderId: '55',
        salesChannelId: directChannelId,
        channel: 'DIRECT_SALES',
      },
      '10'
    )

    expect(calcSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        salesChannelId: directChannelId,
        channel: 'DIRECT_SALES',
      })
    )
    expect(createdLinesData[0].promotionDiscountAmount.toString()).toBe('0')
    expect(updatedOrderData.discountTotal.toString()).toBe('0')
    expect(res.grandTotal).toBe('1000.0000')
  })
})
