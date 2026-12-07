/**
 * Integration Tests: SalesSettingsService 9-Section Aggregation & RBAC Guards (T059)
 */

import { describe, it, expect, vi, afterEach } from 'vitest'
import { SalesSettingsService } from '@/modules/sales/services/sales-settings.service'
import { salesAuthService, SalesAuthError } from '@/modules/sales/services/sales-auth.service'
import { promotionSettingsService } from '@/modules/promotions/services/promotion-settings.service'
import { PricingResolutionService } from '@/modules/pricing/services/pricing-resolution.service'
import { prisma } from '@/lib/db/prisma'
import { createTestUuid } from './test-helpers'

describe('US6: Unified 9-Tab SalesSettingsService & RBAC Governance (T059)', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    PricingResolutionService.clearSettingsCache()
  })

  it('aggregates all 9 governance sections into SalesSettingsHubPayload', async () => {
    const posChId = createTestUuid()

    vi.spyOn(prisma.company, 'findUnique').mockResolvedValue({
      id: 1n,
      defaultSalesChannelId: posChId,
    } as any)
    vi.spyOn(prisma.pricingSetting, 'findUnique').mockResolvedValue({
      companyId: 1n,
      variantFallbackToProduct: true,
      missingPriceBehavior: 'FALLBACK_TO_DEFAULT',
      customerGroupPricingEnabled: true,
      quantityTiersEnabled: true,
      requireCustomerChangeConfirmation: true,
      allowPriceOverride: true,
      requirePriceOverrideReason: true,
      allowZeroPrice: false,
      defaultPriceListId: 5n,
      customerPricingEnabled: true,
      customerPricingRequiresApproval: false,
      defaultRecalculationPolicy: 'PROMPT_ON_OVERRIDE',
      missingMinPriceBehavior: 'WARN',
      minPricePromoInteraction: 'CAP_AT_MINIMUM',
      freeItemMinPricePolicy: 'EXEMPT_APPROVED_PROMO',
      allowSelfApprovalOverride: false,
      allowSelfApprovalMinPrice: false,
      priceAuditRetentionDays: 2555,
    } as any)
    vi.spyOn(prisma.salesChannel, 'findMany').mockResolvedValue([
      {
        id: posChId,
        code: 'POS-MAIN',
        name: 'POS Main',
        status: 'ACTIVE',
        channelType: { code: 'POS', promotionChannelMap: 'POS' },
      },
    ] as any)
    vi.spyOn(prisma.role, 'findMany').mockResolvedValue([
      {
        id: createTestUuid(),
        key: 'sales_manager',
        name: 'Sales Manager',
        defaultSalesChannelId: null,
        channelPriority: 50,
        salesChannels: [],
      },
    ] as any)
    vi.spyOn(prisma.priceList, 'findMany').mockResolvedValue([
      { id: 5n, code: 'STD', name: 'Standard' },
    ] as any)
    vi.spyOn(prisma.priceOverridePolicy, 'count').mockResolvedValue(4)
    vi.spyOn(prisma.customerPricingRule, 'count').mockResolvedValue(9)
    vi.spyOn(prisma.minimumSellingPrice, 'count').mockResolvedValue(12)
    vi.spyOn(prisma.priceChangeAuditLog, 'count').mockResolvedValue(33)
    vi.spyOn(prisma.salesOrderApproval, 'count').mockResolvedValue(2)
    vi.spyOn(prisma.posActionApproval, 'count').mockResolvedValue(1)
    vi.spyOn(promotionSettingsService, 'getSettings').mockResolvedValue({
      promotionsEnabled: true,
      maxStackingDepth: 3,
    } as any)

    const svc = new SalesSettingsService()
    const hub = await svc.getHubSummary({ companyId: '1', enforceRbac: false })

    expect(hub.companyDefaultSalesChannelId).toBe(posChId)
    expect(hub.salesChannels[0].isCompanyDefault).toBe(true)
    expect(hub.pricingSettings.minPricePromoInteraction).toBe('CAP_AT_MINIMUM')
    expect(hub.overridePoliciesCount).toBe(4)
    expect(hub.customerPricingRulesCount).toBe(9)
    expect(hub.minimumSellingPricesCount).toBe(12)
    expect(hub.recentAuditCount).toBe(33)
    expect(hub.pendingApprovalsCount).toEqual({ salesOrder: 2, posAction: 1, total: 3 })
  })

  it('enforces section-specific RBAC permissions and persists pricing setting updates', async () => {
    const svc = new SalesSettingsService()

    vi.spyOn(salesAuthService, 'assertAuthorized').mockRejectedValueOnce(
      new SalesAuthError('Missing permission sales.settings.approvals.manage', 'RBAC_DENIED')
    )

    await expect(
      svc.updatePricingSettingsSection({
        companyId: '1',
        actorEmployeeId: '10',
        section: 'APPROVAL_RULES',
        data: { allowSelfApprovalOverride: true },
        enforceRbac: true,
      })
    ).rejects.toThrow(/sales\.settings\.approvals\.manage|RBAC_DENIED/i)

    vi.spyOn(salesAuthService, 'assertAuthorized').mockResolvedValue({ allowed: true } as any)
    const upsertSpy = vi
      .spyOn(prisma.pricingSetting, 'upsert')
      .mockResolvedValue({ companyId: 1n, allowSelfApprovalMinPrice: true } as any)
    vi.spyOn(prisma.priceChangeAuditLog, 'create').mockResolvedValue({
      id: 1n,
      companyId: 1n,
      eventType: 'PRICING_RULE_CHANGED',
      actorEmployeeId: 20n,
      correlationId: 'c1',
      createdAt: new Date(),
    } as any)

    await svc.updatePricingSettingsSection({
      companyId: '1',
      actorEmployeeId: '20',
      section: 'APPROVAL_RULES',
      data: { allowSelfApprovalMinPrice: true },
      enforceRbac: true,
    })

    expect(upsertSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        update: { allowSelfApprovalMinPrice: true },
      })
    )
  })
})
