/**
 * TanStack Start Server Functions: Unified /sales/settings Hub
 * Feature: 022-sales-pricing-channels (US6: T063)
 */

import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { updateAdvancedPricingSettingsSchema } from '@/modules/pricing/schemas/advanced-pricing.schema'

export const getSalesSettingsHubServerFn = createServerFn({ method: 'GET' }).handler(async () => {
  const { getTenantContext } = await import('@/modules/products/api/tenant-context.server')
  const { requirePricingPermission } = await import('@/modules/pricing/utils/pricing-auth.server')
  const { salesSettingsService } = await import('../services/sales-settings.service')

  await requirePricingPermission('sales.settings.view')
  const ctx = await getTenantContext()
  return (await salesSettingsService.getHubSummary({
    companyId: ctx.companyId,
    actorEmployeeId: ctx.employeeId,
    enforceRbac: false,
  })) as any
})

export const updateSalesSettingsSectionServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    z
      .object({
        section: z.enum([
          'GENERAL',
          'MINIMUM_PRICE',
          'CUSTOMER_PRICING',
          'APPROVAL_RULES',
          'PRICE_OVERRIDE',
        ]),
        settings: updateAdvancedPricingSettingsSchema,
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    const { getTenantContext } = await import('@/modules/products/api/tenant-context.server')
    const { requirePricingPermission } = await import('@/modules/pricing/utils/pricing-auth.server')
    const { salesSettingsService } = await import('../services/sales-settings.service')

    const permMap: Record<typeof data.section, string> = {
      GENERAL: 'sales.settings.general.manage',
      MINIMUM_PRICE: 'sales.settings.minimum_price.manage',
      CUSTOMER_PRICING: 'sales.settings.customer_pricing.manage',
      APPROVAL_RULES: 'sales.settings.approvals.manage',
      PRICE_OVERRIDE: 'sales.settings.price_override.manage',
    }
    await requirePricingPermission(permMap[data.section])
    const ctx = await getTenantContext()
    if (!ctx.employeeId) throw new Error('Active employee context required.')

    await salesSettingsService.updatePricingSettingsSection({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      section: data.section,
      data: data.settings,
      enforceRbac: false,
    })

    return { ok: true }
  })

export const setCompanyDefaultSalesChannelServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    z.object({ salesChannelId: z.string().uuid().nullable() }).parse(data)
  )
  .handler(async ({ data }) => {
    const { getTenantContext } = await import('@/modules/products/api/tenant-context.server')
    const { requirePricingPermission } = await import('@/modules/pricing/utils/pricing-auth.server')
    const { salesSettingsService } = await import('../services/sales-settings.service')

    await requirePricingPermission('sales.settings.default_channel.manage')
    const ctx = await getTenantContext()
    if (!ctx.employeeId) throw new Error('Active employee context required.')

    return salesSettingsService.setCompanyDefaultChannel({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      salesChannelId: data.salesChannelId,
      enforceRbac: false,
    })
  })
