/**
 * TanStack Start Server Functions: Minimum Selling Price Rules & Price List Conflict Scan
 * Feature: 022-sales-pricing-channels (US4: T048)
 */

import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { upsertMinimumSellingPriceSchema } from '../schemas/advanced-pricing.schema'

export const listMinimumSellingPricesServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        productId: z.string().optional().nullable(),
        productVariantId: z.string().optional().nullable(),
      })
      .optional()
      .parse(data)
  )
  .handler(async ({ data }) => {
    const { getTenantContext } = await import('@/modules/products/api/tenant-context.server')
    const { requirePricingPermission } = await import('../utils/pricing-auth.server')
    const { minimumSellingPriceService } = await import(
      '../services/minimum-selling-price.service'
    )

    await requirePricingPermission([
      'sales.pricing.minimum_price.view',
      'sales.pricing.view',
    ])
    const ctx = await getTenantContext()
    return minimumSellingPriceService.listMinimumPrices(ctx.companyId, data ?? {})
  })

export const upsertMinimumSellingPriceServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => upsertMinimumSellingPriceSchema.parse(data))
  .handler(async ({ data }) => {
    const { getTenantContext } = await import('@/modules/products/api/tenant-context.server')
    const { requirePricingPermission } = await import('../utils/pricing-auth.server')
    const { minimumSellingPriceService } = await import(
      '../services/minimum-selling-price.service'
    )

    await requirePricingPermission([
      'sales.pricing.minimum_price.manage',
      'sales.settings.minimum_price.manage',
    ])
    const ctx = await getTenantContext()
    if (!ctx.employeeId) throw new Error('Active employee context required.')

    return minimumSellingPriceService.upsertMinimumPrice({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      data,
    })
  })

export const deactivateMinimumSellingPriceServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => z.object({ id: z.string().min(1) }).parse(data))
  .handler(async ({ data }) => {
    const { getTenantContext } = await import('@/modules/products/api/tenant-context.server')
    const { requirePricingPermission } = await import('../utils/pricing-auth.server')
    const { minimumSellingPriceService } = await import(
      '../services/minimum-selling-price.service'
    )

    await requirePricingPermission([
      'sales.pricing.minimum_price.manage',
      'sales.settings.minimum_price.manage',
    ])
    const ctx = await getTenantContext()
    if (!ctx.employeeId) throw new Error('Active employee context required.')

    return minimumSellingPriceService.deactivateMinimumPrice({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      id: data.id,
    })
  })

export const scanPriceListMinimumConflictsServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z.object({ priceListVersionId: z.string().optional().nullable() }).optional().parse(data)
  )
  .handler(async ({ data }) => {
    const { getTenantContext } = await import('@/modules/products/api/tenant-context.server')
    const { requirePricingPermission } = await import('../utils/pricing-auth.server')
    const { minimumSellingPriceService } = await import(
      '../services/minimum-selling-price.service'
    )

    await requirePricingPermission([
      'sales.pricing.minimum_price.view',
      'products.price_list.view',
    ])
    const ctx = await getTenantContext()
    return minimumSellingPriceService.scanPriceListConflicts(
      ctx.companyId,
      data?.priceListVersionId ?? null
    )
  })
