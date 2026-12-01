/**
 * Unified Sales Settings Hub Aggregation & Governance Service
 * Feature: 022-sales-pricing-channels (US6: T063)
 *
 * Aggregates all 9 sections of /sales/settings:
 *  1. General Pricing & Order Behavior
 *  2. Sales Channels
 *  3. Default Channel Assignment (Company / Role / User)
 *  4. Price Override Policies
 *  5. Minimum Selling Price Policies
 *  6. Customer Pricing Rules
 *  7. Promotion Settings
 *  8. Price Change Audit Logs
 *  9. Approval & Dual-Control Rules
 */

import { prisma } from '@/lib/db/prisma'
import { updateAdvancedPricingSettingsSchema } from '@/modules/pricing/schemas/advanced-pricing.schema'
import { PricingResolutionService } from '@/modules/pricing/services/pricing-resolution.service'
import { priceOverridePolicyService } from '@/modules/pricing/services/price-override-policy.service'
import { customerPricingRuleService } from '@/modules/pricing/services/customer-pricing-rule.service'
import { minimumSellingPriceService } from '@/modules/pricing/services/minimum-selling-price.service'
import { priceChangeAuditService } from '@/modules/pricing/services/price-change-audit.service'
import { promotionSettingsService } from '@/modules/promotions/services/promotion-settings.service'
import { salesChannelResolutionService } from '@/modules/sales-channels/services/sales-channel-resolution.service'
import { salesAuthService } from './sales-auth.service'
import type { SalesSettingsSummaryDTO } from '@/modules/pricing/types/advanced-pricing.types'

export interface SalesSettingsHubPayload extends SalesSettingsSummaryDTO {
  priceLists: Array<{ id: string; code: string; name: string }>
  promotionSettings: any
  pendingApprovalsCount: {
    salesOrder: number
    posAction: number
    total: number
  }
}

export class SalesSettingsService {
  async getHubSummary(params: {
    companyId: string | bigint
    actorEmployeeId?: string | bigint | null
    enforceRbac?: boolean
  }): Promise<SalesSettingsHubPayload> {
    const companyIdBig = BigInt(String(params.companyId))
    const companyIdStr = companyIdBig.toString()

    if (params.enforceRbac && params.actorEmployeeId) {
      await salesAuthService.assertAuthorized({
        companyId: companyIdBig,
        employeeId: params.actorEmployeeId,
        requiredPermission: 'sales.settings.view',
      })
    }

    const p = prisma as any

    const [
      company,
      psRow,
      channels,
      roles,
      priceLists,
      overridePoliciesCount,
      customerRulesCount,
      minPricesCount,
      recentAuditCount,
      promotionSettings,
      pendingSoCount,
      pendingPosCount,
    ] = await Promise.all([
      typeof p.company?.findUnique === 'function'
        ? p.company
            .findUnique({
              where: { id: companyIdBig },
              select: { id: true, defaultSalesChannelId: true },
            })
            .catch(() => null)
        : Promise.resolve(null),
      typeof p.pricingSetting?.findUnique === 'function'
        ? p.pricingSetting.findUnique({ where: { companyId: companyIdBig } }).catch(() => null)
        : Promise.resolve(null),
      typeof p.salesChannel?.findMany === 'function'
        ? p.salesChannel
            .findMany({
              where: { companyId: companyIdBig, deactivatedAt: null },
              include: {
                channelType: { select: { code: true, promotionChannelMap: true } },
              },
              orderBy: [{ name: 'asc' }],
            })
            .catch(() => [])
        : Promise.resolve([]),
      typeof p.role?.findMany === 'function'
        ? p.role
            .findMany({
              where: { isActive: true },
              include: { salesChannels: { select: { salesChannelId: true } } },
              orderBy: [{ channelPriority: 'desc' }, { name: 'asc' }],
            })
            .catch(() => [])
        : Promise.resolve([]),
      typeof p.priceList?.findMany === 'function'
        ? p.priceList
            .findMany({
              where: { companyId: companyIdBig, status: 'ACTIVE', archivedAt: null },
              select: { id: true, code: true, name: true },
              orderBy: { name: 'asc' },
            })
            .catch(() => [])
        : Promise.resolve([]),
      typeof p.priceOverridePolicy?.count === 'function'
        ? p.priceOverridePolicy
            .count({ where: { companyId: companyIdBig, isActive: true } })
            .catch(() => 0)
        : Promise.resolve(0),
      typeof p.customerPricingRule?.count === 'function'
        ? p.customerPricingRule
            .count({ where: { companyId: companyIdBig, isActive: true } })
            .catch(() => 0)
        : Promise.resolve(0),
      typeof p.minimumSellingPrice?.count === 'function'
        ? p.minimumSellingPrice
            .count({ where: { companyId: companyIdBig, isActive: true } })
            .catch(() => 0)
        : Promise.resolve(0),
      typeof p.priceChangeAuditLog?.count === 'function'
        ? p.priceChangeAuditLog.count({ where: { companyId: companyIdBig } }).catch(() => 0)
        : Promise.resolve(0),
      promotionSettingsService.getSettings(companyIdStr).catch(() => ({})),
      typeof p.salesOrderApproval?.count === 'function'
        ? p.salesOrderApproval
            .count({ where: { companyId: companyIdBig, status: 'PENDING' } })
            .catch(() => 0)
        : Promise.resolve(0),
      typeof p.posActionApproval?.count === 'function'
        ? p.posActionApproval
            .count({ where: { companyId: companyIdBig, status: 'PENDING' } })
            .catch(() => 0)
        : Promise.resolve(0),
    ])

    const defaultChannelId: string | null = company?.defaultSalesChannelId ?? null

    return {
      companyId: companyIdStr,
      companyDefaultSalesChannelId: defaultChannelId,
      pricingSettings: {
        variantFallbackToProduct: Boolean(psRow?.variantFallbackToProduct ?? true),
        missingPriceBehavior: psRow?.missingPriceBehavior ?? 'BLOCK_SALE',
        customerGroupPricingEnabled: Boolean(psRow?.customerGroupPricingEnabled ?? true),
        quantityTiersEnabled: Boolean(psRow?.quantityTiersEnabled ?? true),
        requireCustomerChangeConfirmation: Boolean(psRow?.requireCustomerChangeConfirmation ?? true),
        allowPriceOverride: Boolean(psRow?.allowPriceOverride ?? false),
        requirePriceOverrideReason: Boolean(psRow?.requirePriceOverrideReason ?? true),
        allowZeroPrice: Boolean(psRow?.allowZeroPrice ?? false),
        defaultPriceListId: psRow?.defaultPriceListId ? String(psRow.defaultPriceListId) : null,
        customerPricingEnabled: Boolean(psRow?.customerPricingEnabled ?? true),
        customerPricingRequiresApproval: Boolean(psRow?.customerPricingRequiresApproval ?? false),
        defaultRecalculationPolicy: (psRow?.defaultRecalculationPolicy ??
          'PROMPT_ON_OVERRIDE') as any,
        missingMinPriceBehavior: (psRow?.missingMinPriceBehavior ?? 'ALLOW') as any,
        minPricePromoInteraction: (psRow?.minPricePromoInteraction ??
          'BLOCK_REQUIRE_APPROVAL') as any,
        freeItemMinPricePolicy: (psRow?.freeItemMinPricePolicy ??
          'EXEMPT_APPROVED_PROMO') as any,
        allowSelfApprovalOverride: Boolean(psRow?.allowSelfApprovalOverride ?? false),
        allowSelfApprovalMinPrice: Boolean(psRow?.allowSelfApprovalMinPrice ?? false),
        priceAuditRetentionDays: Number(psRow?.priceAuditRetentionDays ?? 2555),
      },
      salesChannels: (channels as any[]).map((ch) => ({
        id: ch.id,
        code: ch.code,
        name: ch.name,
        status: ch.status,
        channelTypeCode: ch.channelType?.code ?? 'CUSTOM',
        promotionChannelMap: ch.channelType?.promotionChannelMap ?? null,
        isCompanyDefault: Boolean(defaultChannelId && ch.id === defaultChannelId),
      })),
      roles: (roles as any[]).map((r) => ({
        id: String(r.id),
        key: r.key,
        name: r.name,
        defaultSalesChannelId: r.defaultSalesChannelId ?? null,
        channelPriority: Number(r.channelPriority ?? 0),
        allowedChannelIds: (r.salesChannels ?? []).map((sc: any) => String(sc.salesChannelId)),
      })),
      overridePoliciesCount: Number(overridePoliciesCount || 0),
      customerPricingRulesCount: Number(customerRulesCount || 0),
      minimumSellingPricesCount: Number(minPricesCount || 0),
      recentAuditCount: Number(recentAuditCount || 0),
      priceLists: (priceLists as any[]).map((pl) => ({
        id: String(pl.id),
        code: pl.code,
        name: pl.name,
      })),
      promotionSettings: promotionSettings as Record<string, unknown>,
      pendingApprovalsCount: {
        salesOrder: Number(pendingSoCount || 0),
        posAction: Number(pendingPosCount || 0),
        total: Number(pendingSoCount || 0) + Number(pendingPosCount || 0),
      },
    }
  }

  async updatePricingSettingsSection(params: {
    companyId: string | bigint
    actorEmployeeId: string | bigint
    section:
      | 'GENERAL'
      | 'MINIMUM_PRICE'
      | 'CUSTOMER_PRICING'
      | 'APPROVAL_RULES'
      | 'PRICE_OVERRIDE'
    data: unknown
    enforceRbac?: boolean
  }) {
    const companyIdBig = BigInt(String(params.companyId))
    const parsed = updateAdvancedPricingSettingsSchema.parse(params.data)

    if (params.enforceRbac) {
      const permBySection: Record<typeof params.section, string> = {
        GENERAL: 'sales.settings.general.manage',
        MINIMUM_PRICE: 'sales.settings.minimum_price.manage',
        CUSTOMER_PRICING: 'sales.settings.customer_pricing.manage',
        APPROVAL_RULES: 'sales.settings.approvals.manage',
        PRICE_OVERRIDE: 'sales.settings.price_override.manage',
      }
      await salesAuthService.assertAuthorized({
        companyId: companyIdBig,
        employeeId: params.actorEmployeeId,
        requiredPermission: permBySection[params.section],
      })
    }

    const p = prisma as any
    const updateData: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(parsed)) {
      if (v === undefined) continue
      if (k === 'defaultPriceListId') {
        updateData[k] = v ? BigInt(String(v)) : null
      } else {
        updateData[k] = v
      }
    }

    const saved = await p.pricingSetting.upsert({
      where: { companyId: companyIdBig },
      create: {
        companyId: companyIdBig,
        ...updateData,
      },
      update: updateData,
    })

    PricingResolutionService.clearSettingsCache()

    await priceChangeAuditService.recordEvent({
      companyId: companyIdBig,
      eventType: 'PRICING_RULE_CHANGED',
      actorEmployeeId: params.actorEmployeeId,
      overrideReason: `Sales settings updated (${params.section})`,
      pricingSnapshot: { section: params.section, updatedFields: Object.keys(updateData) },
    })

    return saved
  }

  async setCompanyDefaultChannel(params: {
    companyId: string | bigint
    actorEmployeeId: string | bigint
    salesChannelId: string | null
    enforceRbac?: boolean
  }) {
    if (params.enforceRbac) {
      await salesAuthService.assertAuthorized({
        companyId: params.companyId,
        employeeId: params.actorEmployeeId,
        requiredPermission: 'sales.settings.default_channel.manage',
      })
    }
    return salesChannelResolutionService.setCompanyDefaultChannel(
      params.companyId,
      params.salesChannelId
    )
  }

  async getSectionCollections(companyId: string | bigint) {
    const [policies, minPrices, rules, conflicts, recentAudits] = await Promise.all([
      priceOverridePolicyService.listPolicies(companyId).catch(() => []),
      minimumSellingPriceService.listMinimumPrices(companyId).catch(() => []),
      customerPricingRuleService.listRules(companyId).catch(() => []),
      minimumSellingPriceService.scanPriceListConflicts(companyId).catch(() => []),
      priceChangeAuditService.listAuditLogs(companyId, { page: 1, pageSize: 25 }).catch(() => ({
        items: [],
        total: 0,
      })),
    ])

    return {
      policies,
      minPrices,
      rules,
      conflicts,
      recentAudits,
    }
  }
}

export const salesSettingsService = new SalesSettingsService()
