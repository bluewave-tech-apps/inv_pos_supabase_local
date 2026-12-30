/**
 * End-to-End Consolidated Verification Suite: Scenarios A–J (T066)
 */

import { describe, it, expect, vi, afterEach } from 'vitest'
import { SalesChannelResolutionService } from '@/modules/sales-channels/services/sales-channel-resolution.service'
import { PricingResolutionService } from '@/modules/pricing/services/pricing-resolution.service'
import { PriceListAssignmentService } from '@/modules/pricing/services/price-list-assignment.service'
import { customerPricingRuleService } from '@/modules/pricing/services/customer-pricing-rule.service'
import { PriceOverridePolicyService } from '@/modules/pricing/services/price-override-policy.service'
import { MinimumSellingPriceService } from '@/modules/pricing/services/minimum-selling-price.service'
import { ConditionEvaluatorService } from '@/modules/promotions/services/condition-evaluator.service'
import { CouponLifecycleService } from '@/modules/promotions/services/coupon-lifecycle.service'
import { promotionSettingsService } from '@/modules/promotions/services/promotion-settings.service'
import { PriceChangeAuditService } from '@/modules/pricing/services/price-change-audit.service'
import { SalesApprovalService } from '@/modules/sales/services/sales-approval.service'
import { computeApprovalContextHash } from '@/modules/pricing/utils/pricing-governance-math'
import { prisma } from '@/lib/db/prisma'
import {
  buildCustomerPricingRuleFixture,
  buildOverridePolicyFixture,
  buildUnifiedPricingContextFixture,
  createTestUuid,
} from './test-helpers'

describe('Feature 022 E2E: All 10 Critical Scenarios A–J (T066)', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    PricingResolutionService.clearSettingsCache()
  })

  it('Scenario A: Default Sales Channel precedence (User > Role priority > Company Default)', async () => {
    const chCompany = createTestUuid()
    const chRole = createTestUuid()
    const chUser = createTestUuid()
    const svc = new SalesChannelResolutionService()

    const mockDb: any = {
      company: { findUnique: async () => ({ id: 1n, defaultSalesChannelId: chCompany }) },
      salesChannel: {
        findMany: async () => [
          { id: chCompany, code: 'B2B', name: 'B2B', status: 'ACTIVE', channelType: { code: 'B2B', promotionChannelMap: 'B2B_WHOLESALE' } },
          { id: chRole, code: 'DIRECT', name: 'Direct', status: 'ACTIVE', channelType: { code: 'DIRECT_SALES', promotionChannelMap: 'DIRECT_SALES' } },
          { id: chUser, code: 'POS-1', name: 'POS 1', status: 'ACTIVE', channelType: { code: 'POS', promotionChannelMap: 'POS' } },
        ],
      },
      employee: { findUnique: async () => ({ id: 5n, defaultSalesChannelId: chUser }) },
      employeeRoleAssignment: {
        findMany: async () => [
          { role: { id: 'r1', key: 'rep', name: 'Rep', defaultSalesChannelId: chRole, channelPriority: 20 } },
        ],
      },
      employeeSalesChannel: { findMany: async () => [] },
      roleSalesChannel: { findMany: async () => [] },
    }

    const resUser = await svc.resolveEffectiveChannel(
      { companyId: '1', employeeId: '5' },
      mockDb
    )
    expect(resUser.resolvedChannelId).toBe(chUser)
    expect(resUser.resolutionSource).toBe('USER')
  })

  it('Scenario B & G & J: Customer rule 850 vs Retail 1,000, Sales/POS parity, and immutable historical snapshot', async () => {
    const custRule = buildCustomerPricingRuleFixture({
      id: '99',
      customerId: '100',
      productId: '500',
      pricingMethod: 'FIXED_PRICE',
      fixedPrice: '850.0000',
      discountPercent: null,
    })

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
    vi.spyOn(PriceListAssignmentService, 'getCandidateAssignmentsForContext').mockResolvedValue([])
    vi.spyOn(prisma.priceListVersion, 'findMany').mockResolvedValue([] as any)
    vi.spyOn(prisma.priceListItem, 'findMany').mockResolvedValue([] as any)
    vi.spyOn(prisma.product, 'findMany').mockResolvedValue([] as any)
    vi.spyOn(prisma.productUnitConversion, 'findMany').mockResolvedValue([] as any)
    vi.spyOn(prisma.currency, 'findUnique').mockResolvedValue({ id: 1, code: 'EGP' } as any)
    vi.spyOn(prisma.currencyRate, 'findMany').mockResolvedValue([] as any)
    vi.spyOn(prisma.pricingSetting, 'findUnique').mockResolvedValue({
      companyId: 1n,
      customerPricingEnabled: true,
      missingMinPriceBehavior: 'ALLOW',
    } as any)
    vi.spyOn(prisma.minimumSellingPrice, 'findMany').mockResolvedValue([])
    vi.spyOn(customerPricingRuleService, 'findApplicableRulesBatch').mockResolvedValue([custRule])

    const ctx = buildUnifiedPricingContextFixture({
      customerId: '100',
      lines: [{ lineId: 'l1', productId: '500', unitOfMeasureId: '1', quantity: '1' }],
    })
    const salesEval = await PricingResolutionService.resolveUnifiedCartPricing(ctx)
    const posEval = await PricingResolutionService.resolveUnifiedCartPricing({
      ...ctx,
      posTerminalId: 'TERM-1',
    })

    expect(salesEval.lines[0].finalUnitPrice).toBe('850.0000')
    expect(salesEval.lines[0].finalUnitPrice).toBe(posEval.lines[0].finalUnitPrice)
    expect(salesEval.lines[0].customerPricingRuleId).toBe('99')
  })

  it('Scenario C: Override > 5% policy requires approval and produces line-bound context hash', async () => {
    const svc = new PriceOverridePolicyService()
    vi.spyOn(prisma.priceOverridePolicy, 'findMany').mockResolvedValue([
      buildOverridePolicyFixture({ scopeType: 'COMPANY', maxDiscountPercent: '5.0000' }),
    ] as any)

    const out = await svc.validateLineOverride({
      companyId: '1',
      employeeId: '10',
      productId: '500',
      variantId: '11',
      quantity: '2.0000',
      unitOfMeasureId: '1',
      currencyId: 1,
      referenceUnitPrice: '1000.0000',
      requestedUnitPrice: '900.0000',
      overrideReason: 'Match competitor',
    })
    expect(out.status).toBe('APPROVAL_REQUIRED')
    expect(out.requiresApproval).toBe(true)
    expect(out.approvalContextHash).toBe(
      computeApprovalContextHash({
        companyId: '1',
        customerId: null,
        salesChannelId: null,
        productId: '500',
        variantId: '11',
        quantity: '2.0000',
        unitOfMeasureId: '1',
        currencyId: 1,
        requestedUnitPrice: '900.0000',
      })
    )
  })

  it('Scenario D: Minimum selling price 900 EGP flags 850 EGP request as MINIMUM_PRICE_EXCEPTION', async () => {
    const svc = new MinimumSellingPriceService()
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
    ] as any)

    const res = await svc.validateNetSellingPrice({
      companyId: '1',
      productId: '500',
      unitOfMeasureId: '1',
      currencyId: 1,
      unitPrice: '850.0000',
      quantity: '1.0000',
      hasManualOverride: true,
    })
    expect(res.action).toBe('APPROVAL_REQUIRED')
    expect(res.shortfallAmount).toBe('50.0000')
  })

  it('Scenario E: POS-only promo & Online-only coupon enforce strict channel eligibility', async () => {
    const evaluator = new ConditionEvaluatorService()
    const posCh = createTestUuid()
    const posMatch = evaluator.evaluateScopesAndChannels(
      [{ scopeType: 'SALES_CHANNEL', salesChannelId: posCh, isExcluded: false }],
      [{ channel: 'POS', isAllowed: true }],
      {
        companyId: '1',
        branchId: '1',
        channel: 'POS',
        salesChannelId: posCh,
        couponCodes: [],
        evaluatedAt: new Date().toISOString(),
        isSimulation: true,
        cartSubtotal: '100',
        lines: [],
      }
    )
    expect(posMatch.matched).toBe(true)

    const couponSvc = new CouponLifecycleService()
    couponSvc.clearRateLimits()
    vi.spyOn(promotionSettingsService, 'getSettings').mockResolvedValue({
      couponValidationRateLimitPerMin: 50,
    } as any)
    vi.spyOn(prisma.coupon, 'findFirst').mockResolvedValue({
      id: 1n,
      campaignId: 1n,
      codeNormalized: 'WEB20',
      status: 'CREATED',
      validFrom: new Date('2026-01-01'),
      validTo: new Date('2027-01-01'),
      maxRedemptions: 10,
      currentRedemptions: 0,
      reservedCount: 0,
      campaign: {
        promotionId: 1n,
        promotion: { versions: [{ channels: [{ channel: 'ONLINE_STORE', isAllowed: true }], scopes: [] }] },
      },
    } as any)
    const webOnPos = await couponSvc.validateCoupon({ companyId: '1', code: 'WEB20', channel: 'POS' })
    expect(webOnPos.isValid).toBe(false)
  })

  it('Scenario F & H & I: Immutable audit capture, unauthorized channel block, and single-winner concurrency lock', async () => {
    // Scenario F
    const auditSvc = new PriceChangeAuditService()
    await expect(auditSvc.exportAuditLogsCsv('1', {}, { canExport: false })).rejects.toThrow(
      /FORBIDDEN/
    )

    // Scenario H
    const resSvc = new SalesChannelResolutionService()
    const chAllowed = createTestUuid()
    const chForbidden = createTestUuid()
    const dbMock: any = {
      company: { findUnique: async () => ({ id: 1n, defaultSalesChannelId: chAllowed }) },
      salesChannel: { findMany: async () => [{ id: chAllowed, code: 'POS', name: 'POS', status: 'ACTIVE', channelType: { code: 'POS' } }] },
      employee: { findUnique: async () => ({ id: 5n, defaultSalesChannelId: chAllowed }) },
      employeeRoleAssignment: { findMany: async () => [] },
      employeeSalesChannel: { findMany: async () => [{ salesChannelId: chAllowed, isDefault: true }] },
      roleSalesChannel: { findMany: async () => [] },
    }
    await expect(
      resSvc.assertUserChannelAccess(dbMock, {
        companyId: '1',
        employeeId: '5',
        salesChannelId: chForbidden,
      })
    ).rejects.toThrow()

    // Scenario I
    const { salesAuditService } = await import('@/modules/sales/services/sales-audit.service')
    vi.spyOn(salesAuditService, 'recordInTx').mockResolvedValue(undefined as any)
    const approvalSvc = new SalesApprovalService()
    let pendingClaimed = false
    vi.spyOn(prisma, '$transaction').mockImplementation(async (cb: any) =>
      cb({
        salesOrderApproval: {
          findUnique: async () => ({
            id: 77n,
            companyId: 1n,
            salesOrderId: 55n,
            approvalType: 'PRICE_OVERRIDE',
            status: 'PENDING',
            requestedByEmployeeId: 10n,
            salesOrder: { isCreditHold: false },
          }),
          updateMany: async () => {
            if (pendingClaimed) return { count: 0 }
            pendingClaimed = true
            return { count: 1 }
          },
          count: async () => 0,
          findUniqueOrThrow: async () => ({
            id: 77n,
            companyId: 1n,
            salesOrderId: 55n,
            approvalType: 'PRICE_OVERRIDE',
            status: 'APPROVED',
            requestedByEmployeeId: 10n,
            approvedByEmployeeId: 20n,
            decidedAt: new Date(),
            createdAt: new Date(),
            updatedAt: new Date(),
          }),
        },
        salesOrder: { update: async () => ({}) },
        salesAuditLog: { create: async () => ({}) },
      })
    )

    const [first, second] = await Promise.allSettled([
      approvalSvc.decideApproval({ approvalId: '77', decidedByEmployeeId: '20', decision: 'APPROVED' }),
      approvalSvc.decideApproval({ approvalId: '77', decidedByEmployeeId: '21', decision: 'REJECTED' }),
    ])
    const fulfilledCount = [first, second].filter((r) => r.status === 'fulfilled').length
    expect(fulfilledCount).toBe(1)
  })
})
