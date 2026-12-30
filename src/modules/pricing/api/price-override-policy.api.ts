/**
 * TanStack Start Server Functions: Price Override Policies & Effective Limit Preview
 * Feature: 022-sales-pricing-channels (US3: T041)
 */

import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import {
  createPriceOverridePolicySchema,
  updatePriceOverridePolicySchema,
} from '../schemas/advanced-pricing.schema'

export const listPriceOverridePoliciesServerFn = createServerFn({ method: 'GET' }).handler(
  async () => {
    const { getTenantContext } = await import('@/modules/products/api/tenant-context.server')
    const { requirePricingPermission } = await import('../utils/pricing-auth.server')
    const { priceOverridePolicyService } = await import(
      '../services/price-override-policy.service'
    )

    await requirePricingPermission([
      'sales.settings.view',
      'sales.pricing.view',
    ])
    const ctx = await getTenantContext()
    return priceOverridePolicyService.listPolicies(ctx.companyId)
  }
)

export const createPriceOverridePolicyServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => createPriceOverridePolicySchema.parse(data))
  .handler(async ({ data }) => {
    const { getTenantContext } = await import('@/modules/products/api/tenant-context.server')
    const { requirePricingPermission } = await import('../utils/pricing-auth.server')
    const { priceOverridePolicyService } = await import(
      '../services/price-override-policy.service'
    )

    await requirePricingPermission([
      'sales.settings.override_limits.manage',
      'users.pricing_policy.manage',
      'roles.pricing_policy.manage',
    ])
    const ctx = await getTenantContext()
    if (!ctx.employeeId) throw new Error('Active employee context required.')

    return priceOverridePolicyService.createPolicy({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      data,
    })
  })

export const updatePriceOverridePolicyServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => updatePriceOverridePolicySchema.parse(data))
  .handler(async ({ data }) => {
    const { getTenantContext } = await import('@/modules/products/api/tenant-context.server')
    const { requirePricingPermission } = await import('../utils/pricing-auth.server')
    const { priceOverridePolicyService } = await import(
      '../services/price-override-policy.service'
    )

    await requirePricingPermission([
      'sales.settings.override_limits.manage',
      'users.pricing_policy.manage',
      'roles.pricing_policy.manage',
    ])
    const ctx = await getTenantContext()
    if (!ctx.employeeId) throw new Error('Active employee context required.')

    return priceOverridePolicyService.updatePolicy({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      data,
    })
  })

export const deactivatePriceOverridePolicyServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => z.object({ policyId: z.string().min(1) }).parse(data))
  .handler(async ({ data }) => {
    const { getTenantContext } = await import('@/modules/products/api/tenant-context.server')
    const { requirePricingPermission } = await import('../utils/pricing-auth.server')
    const { priceOverridePolicyService } = await import(
      '../services/price-override-policy.service'
    )

    await requirePricingPermission([
      'sales.settings.override_limits.manage',
      'users.pricing_policy.manage',
      'roles.pricing_policy.manage',
    ])
    const ctx = await getTenantContext()
    if (!ctx.employeeId) throw new Error('Active employee context required.')

    return priceOverridePolicyService.deactivatePolicy({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      policyId: data.policyId,
    })
  })

export const getEffectiveOverrideLimitPreviewServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        employeeId: z.string().optional(),
        salesChannelId: z.string().uuid().optional().nullable(),
        categoryId: z.string().optional().nullable(),
        productId: z.string().optional().nullable(),
        productVariantId: z.string().optional().nullable(),
      })
      .optional()
      .parse(data)
  )
  .handler(async ({ data }) => {
    const { getTenantContext } = await import('@/modules/products/api/tenant-context.server')
    const { priceOverridePolicyService } = await import(
      '../services/price-override-policy.service'
    )

    const ctx = await getTenantContext()
    const targetEmpId = data?.employeeId ?? ctx.employeeId?.toString()
    if (!targetEmpId) throw new Error('Active employee context required.')

    return priceOverridePolicyService.resolveEffectivePolicyForContext({
      companyId: ctx.companyId,
      employeeId: targetEmpId,
      salesChannelId: data?.salesChannelId ?? null,
      categoryId: data?.categoryId ?? null,
      productId: data?.productId ?? null,
      productVariantId: data?.productVariantId ?? null,
    })
  })
