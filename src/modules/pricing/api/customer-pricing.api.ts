/**
 * TanStack Start Server Functions: Customer-Specific & Customer-Group Pricing Rules
 * Feature: 022-sales-pricing-channels (US2: T030)
 */

import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import {
  createCustomerPricingRuleSchema,
  updateCustomerPricingRuleSchema,
} from '../schemas/advanced-pricing.schema'

export const listCustomerPricingRulesServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        customerId: z.string().optional().nullable(),
        customerGroupId: z.string().optional().nullable(),
        productId: z.string().optional().nullable(),
        salesChannelId: z.string().uuid().optional().nullable(),
        activeOnly: z.boolean().optional(),
      })
      .optional()
      .parse(data)
  )
  .handler(async ({ data }) => {
    const { getTenantContext } = await import('@/modules/products/api/tenant-context.server')
    const { requirePricingPermission } = await import('../utils/pricing-auth.server')
    const { customerPricingRuleService } = await import(
      '../services/customer-pricing-rule.service'
    )

    await requirePricingPermission([
      'sales.pricing.customer_specific.view',
      'sales.pricing.view',
    ])
    const ctx = await getTenantContext()
    return customerPricingRuleService.listRules(ctx.companyId, data ?? {})
  })

export const getCustomerPricingLookupsServerFn = createServerFn({ method: 'GET' }).handler(
  async () => {
    const { getTenantContext } = await import('@/modules/products/api/tenant-context.server')
    const { requirePricingPermission } = await import('../utils/pricing-auth.server')
    const { prisma } = await import('@/lib/db/prisma')

    await requirePricingPermission([
      'sales.pricing.customer_specific.view',
      'sales.pricing.view',
    ])
    const ctx = await getTenantContext()

    const [products, channels, uoms, currencies, priceLists] = await Promise.all([
      prisma.product.findMany({
        where: { companyId: ctx.companyId, deletedAt: null },
        select: {
          id: true,
          productCode: true,
          name: true,
          baseUomId: true,
          variants: {
            where: { isActive: true, deletedAt: null },
            select: { id: true, sku: true, variantName: true },
          },
        },
        orderBy: { name: 'asc' },
        take: 250,
      }),
      prisma.salesChannel.findMany({
        where: { companyId: ctx.companyId, status: 'ACTIVE', deactivatedAt: null },
        select: { id: true, code: true, name: true },
        orderBy: { name: 'asc' },
      }),
      prisma.unitOfMeasure.findMany({
        where: { isActive: true },
        select: { id: true, code: true, name: true },
        orderBy: { code: 'asc' },
      }),
      prisma.currency.findMany({
        where: { isActive: true },
        select: { id: true, code: true, name: true },
        orderBy: { code: 'asc' },
      }),
      prisma.priceList.findMany({
        where: { companyId: ctx.companyId, status: 'ACTIVE', archivedAt: null },
        select: { id: true, code: true, name: true },
        orderBy: { name: 'asc' },
      }),
    ])

    return {
      products: products.map((p) => ({
        id: p.id.toString(),
        code: p.productCode,
        name: p.name,
        baseUomId: p.baseUomId.toString(),
        variants: p.variants.map((v) => ({
          id: v.id.toString(),
          sku: v.sku,
          name: v.variantName,
        })),
      })),
      channels,
      uoms: uoms.map((u) => ({ id: u.id.toString(), code: u.code, name: u.name })),
      currencies,
      priceLists: priceLists.map((pl) => ({ id: pl.id.toString(), code: pl.code, name: pl.name })),
    }
  }
)

export const createCustomerPricingRuleServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => createCustomerPricingRuleSchema.parse(data))
  .handler(async ({ data }) => {
    const { getTenantContext } = await import('@/modules/products/api/tenant-context.server')
    const { requirePricingPermission } = await import('../utils/pricing-auth.server')
    const { customerPricingRuleService } = await import(
      '../services/customer-pricing-rule.service'
    )

    await requirePricingPermission([
      'sales.pricing.customer_specific.create',
      'sales.settings.customer_pricing.manage',
    ])
    const ctx = await getTenantContext()
    if (!ctx.employeeId) throw new Error('Active employee context required.')

    return customerPricingRuleService.createRule({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      data,
    })
  })

export const updateCustomerPricingRuleServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => updateCustomerPricingRuleSchema.parse(data))
  .handler(async ({ data }) => {
    const { getTenantContext } = await import('@/modules/products/api/tenant-context.server')
    const { requirePricingPermission } = await import('../utils/pricing-auth.server')
    const { customerPricingRuleService } = await import(
      '../services/customer-pricing-rule.service'
    )

    await requirePricingPermission([
      'sales.pricing.customer_specific.update',
      'sales.settings.customer_pricing.manage',
    ])
    const ctx = await getTenantContext()
    if (!ctx.employeeId) throw new Error('Active employee context required.')

    return customerPricingRuleService.updateRule({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      data,
    })
  })

export const deactivateCustomerPricingRuleServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    z.object({ ruleId: z.string().min(1), notes: z.string().optional() }).parse(data)
  )
  .handler(async ({ data }) => {
    const { getTenantContext } = await import('@/modules/products/api/tenant-context.server')
    const { requirePricingPermission } = await import('../utils/pricing-auth.server')
    const { customerPricingRuleService } = await import(
      '../services/customer-pricing-rule.service'
    )

    await requirePricingPermission([
      'sales.pricing.customer_specific.delete',
      'sales.settings.customer_pricing.manage',
    ])
    const ctx = await getTenantContext()
    if (!ctx.employeeId) throw new Error('Active employee context required.')

    return customerPricingRuleService.deactivateRule({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      ruleId: data.ruleId,
      notes: data.notes,
    })
  })

export const getCustomerPricingHistoryServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => z.object({ ruleId: z.string().min(1) }).parse(data))
  .handler(async ({ data }) => {
    const { getTenantContext } = await import('@/modules/products/api/tenant-context.server')
    const { requirePricingPermission } = await import('../utils/pricing-auth.server')
    const { customerPricingRuleService } = await import(
      '../services/customer-pricing-rule.service'
    )

    await requirePricingPermission([
      'sales.pricing.customer_specific.view',
      'sales.pricing.audit.view',
    ])
    const ctx = await getTenantContext()
    return customerPricingRuleService.getRuleHistory(ctx.companyId, data.ruleId)
  })
