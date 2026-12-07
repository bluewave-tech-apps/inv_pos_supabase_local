/**
 * TanStack Start Server Functions: Price Change Audit Logs & Export
 * Feature: 022-sales-pricing-channels (US6: T060)
 */

import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { priceChangeAuditFilterSchema } from '../schemas/advanced-pricing.schema'

export const listPriceAuditLogsServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => priceChangeAuditFilterSchema.optional().parse(data))
  .handler(async ({ data }) => {
    const { getTenantContext } = await import('@/modules/products/api/tenant-context.server')
    const { requirePricingPermission } = await import('../utils/pricing-auth.server')
    const { priceChangeAuditService } = await import('../services/price-change-audit.service')

    await requirePricingPermission([
      'sales.pricing.audit.view',
      'sales.settings.view',
    ])
    const ctx = await getTenantContext()
    return priceChangeAuditService.listAuditLogs(ctx.companyId, data ?? {})
  })

export const listOrderPriceHistoryServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        salesOrderId: z.string().optional(),
        salesInvoiceId: z.string().optional(),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    const { getTenantContext } = await import('@/modules/products/api/tenant-context.server')
    const { requirePricingPermission } = await import('../utils/pricing-auth.server')
    const { priceChangeAuditService } = await import('../services/price-change-audit.service')

    await requirePricingPermission([
      'sales.pricing.audit.view',
      'sales.orders.view',
      'pos.sale.view',
    ])
    const ctx = await getTenantContext()
    return priceChangeAuditService.listOrderPriceHistory(ctx.companyId, data)
  })

export const exportPriceAuditCsvServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => priceChangeAuditFilterSchema.optional().parse(data))
  .handler(async ({ data }) => {
    const { getTenantContext } = await import('@/modules/products/api/tenant-context.server')
    const { requirePricingPermission } = await import('../utils/pricing-auth.server')
    const { priceChangeAuditService } = await import('../services/price-change-audit.service')

    await requirePricingPermission('sales.pricing.audit.export')
    const ctx = await getTenantContext()
    return priceChangeAuditService.exportAuditLogsCsv(ctx.companyId, data ?? {}, {
      canExport: true,
    })
  })
