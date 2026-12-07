/**
 * Price List Version Lifecycle API Server Functions
 * Feature: 012-price-list-engine
 * @module modules/pricing/api/price-versions.api
 */

import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import {
  CreateVersionRequestSchema,
  UpdateDraftVersionRequestSchema,
  SubmitVersionRequestSchema,
  ApproveVersionRequestSchema,
  RejectVersionRequestSchema,
  PublishVersionRequestSchema,
} from '../schemas/price-list.schema'
import { PriceListVersionService } from '../services/price-list-version.service'
import { PricingAuditService } from '../services/pricing-audit.service'

export const listVersionsByPriceListServerFn = createServerFn({ method: 'GET' })
  .validator(z.object({ priceListId: z.string().min(1) }))
  .handler(async ({ data }) => {
    const { requirePricingPermission, assertPriceListOwnedByCompany } = await import(
      '../utils/pricing-auth.server'
    )
    const auth = await requirePricingPermission([
      'products.price_list.version.view',
      'products.price_list.view',
      'products.price_list.items.view',
      'products.pricing.preview',
    ])
    await assertPriceListOwnedByCompany(data.priceListId, auth.companyId)
    return await PriceListVersionService.listVersionsByPriceList(data.priceListId)
  })

export const getVersionByIdServerFn = createServerFn({ method: 'GET' })
  .validator(z.object({ id: z.string().min(1) }))
  .handler(async ({ data }) => {
    const { requirePricingPermission, assertPriceVersionOwnedByCompany } = await import(
      '../utils/pricing-auth.server'
    )
    const auth = await requirePricingPermission([
      'products.price_list.version.view',
      'products.price_list.items.view',
    ])
    await assertPriceVersionOwnedByCompany(data.id, auth.companyId)
    return await PriceListVersionService.getVersionById(data.id)
  })

export const createDraftVersionServerFn = createServerFn({ method: 'POST' })
  .validator(
    CreateVersionRequestSchema.extend({
      actorEmployeeId: z.string().optional().nullable(),
    })
  )
  .handler(async ({ data }) => {
    const { requirePricingPermission, assertPriceListOwnedByCompany } = await import(
      '../utils/pricing-auth.server'
    )
    const auth = await requirePricingPermission('products.price_list.version.create')
    const { actorEmployeeId: _ignored, ...input } = data
    await assertPriceListOwnedByCompany(input.priceListId, auth.companyId)
    return await PriceListVersionService.createDraftVersion(input, auth.employeeId)
  })

export const cloneVersionServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      priceListId: z.string().min(1),
      sourceVersionId: z.string().min(1),
      currencyId: z.union([z.number().int().positive(), z.string().regex(/^\d+$/)]).optional(),
      effectiveFrom: z.string().datetime().optional(),
      notes: z.string().optional().nullable(),
      actorEmployeeId: z.string().optional().nullable(),
    })
  )
  .handler(async ({ data }) => {
    const {
      requirePricingPermission,
      assertPriceListOwnedByCompany,
      assertPriceVersionOwnedByCompany,
    } = await import('../utils/pricing-auth.server')
    const auth = await requirePricingPermission('products.price_list.version.clone')
    await assertPriceListOwnedByCompany(data.priceListId, auth.companyId)
    await assertPriceVersionOwnedByCompany(data.sourceVersionId, auth.companyId)
    return await PriceListVersionService.cloneVersion(
      data.priceListId,
      data.sourceVersionId,
      {
        currencyId: data.currencyId,
        effectiveFrom: data.effectiveFrom,
        notes: data.notes,
      },
      auth.employeeId
    )
  })

export const updateDraftVersionServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      versionId: z.string().min(1),
      data: UpdateDraftVersionRequestSchema,
      actorEmployeeId: z.string().optional().nullable(),
    })
  )
  .handler(async ({ data }) => {
    const { requirePricingPermission, assertPriceVersionOwnedByCompany } = await import(
      '../utils/pricing-auth.server'
    )
    const auth = await requirePricingPermission('products.price_list.version.update')
    await assertPriceVersionOwnedByCompany(data.versionId, auth.companyId)
    return await PriceListVersionService.updateDraftVersion(data.versionId, data.data, auth.employeeId)
  })

export const submitVersionForApprovalServerFn = createServerFn({ method: 'POST' })
  .validator(
    SubmitVersionRequestSchema.extend({
      actorEmployeeId: z.string().optional().nullable(),
    })
  )
  .handler(async ({ data }) => {
    const { requirePricingPermission, assertPriceVersionOwnedByCompany } = await import(
      '../utils/pricing-auth.server'
    )
    const auth = await requirePricingPermission('products.price_list.version.submit')
    const { actorEmployeeId: _ignored, ...input } = data
    await assertPriceVersionOwnedByCompany(input.versionId, auth.companyId)
    return await PriceListVersionService.submitForApproval(input, auth.employeeId)
  })

export const approveVersionServerFn = createServerFn({ method: 'POST' })
  .validator(
    ApproveVersionRequestSchema.extend({
      actorEmployeeId: z.string().optional().nullable(),
    })
  )
  .handler(async ({ data }) => {
    const { requirePricingPermission, assertPriceVersionOwnedByCompany } = await import(
      '../utils/pricing-auth.server'
    )
    const auth = await requirePricingPermission('products.price_list.version.approve')
    const { actorEmployeeId: _ignored, ...input } = data
    await assertPriceVersionOwnedByCompany(input.versionId, auth.companyId)
    let allowSelfApproval = false
    if (auth.employeeId) {
      const { authorizeOperation } = await import('@/modules/rbac/services/operation-authorizer.server')
      const canBypass = await authorizeOperation({
        requiredPermission: 'products.price_list.version.bypass_sod',
        employeeId: auth.employeeId,
        throwOnDenied: false,
      })
      allowSelfApproval = canBypass.allowed
    }
    return await PriceListVersionService.approveVersion(input, auth.employeeId, {
      allowSelfApproval,
    })
  })

export const rejectVersionServerFn = createServerFn({ method: 'POST' })
  .validator(
    RejectVersionRequestSchema.extend({
      actorEmployeeId: z.string().optional().nullable(),
    })
  )
  .handler(async ({ data }) => {
    const { requirePricingPermission, assertPriceVersionOwnedByCompany } = await import(
      '../utils/pricing-auth.server'
    )
    const auth = await requirePricingPermission('products.price_list.version.reject')
    const { actorEmployeeId: _ignored, ...input } = data
    await assertPriceVersionOwnedByCompany(input.versionId, auth.companyId)
    return await PriceListVersionService.rejectVersion(input, auth.employeeId)
  })

export const publishVersionServerFn = createServerFn({ method: 'POST' })
  .validator(
    PublishVersionRequestSchema.extend({
      actorEmployeeId: z.string().optional().nullable(),
    })
  )
  .handler(async ({ data }) => {
    const { requirePricingPermission, assertPriceVersionOwnedByCompany } = await import(
      '../utils/pricing-auth.server'
    )
    const auth = await requirePricingPermission('products.price_list.version.publish')
    const { actorEmployeeId: _ignored, ...input } = data
    await assertPriceVersionOwnedByCompany(input.versionId, auth.companyId)
    return await PriceListVersionService.publishVersion(input, auth.employeeId)
  })

export const retireVersionServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      versionId: z.string().min(1),
      actorEmployeeId: z.string().optional().nullable(),
    })
  )
  .handler(async ({ data }) => {
    const { requirePricingPermission, assertPriceVersionOwnedByCompany } = await import(
      '../utils/pricing-auth.server'
    )
    const auth = await requirePricingPermission('products.price_list.version.retire')
    await assertPriceVersionOwnedByCompany(data.versionId, auth.companyId)
    return await PriceListVersionService.retireVersion(data.versionId, auth.employeeId)
  })

export const getVersionHistoryServerFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      priceListId: z.string().optional(),
      versionId: z.string().optional(),
    })
  )
  .handler(async ({ data }) => {
    const {
      requirePricingPermission,
      assertPriceListOwnedByCompany,
      assertPriceVersionOwnedByCompany,
    } = await import('../utils/pricing-auth.server')
    const auth = await requirePricingPermission([
      'products.pricing.history.view',
      'products.price_list.version.view',
      'products.price_list.view',
    ])
    if (data.versionId) {
      await assertPriceVersionOwnedByCompany(data.versionId, auth.companyId)
      return await PricingAuditService.getHistoryByVersion(data.versionId)
    }
    if (data.priceListId) {
      await assertPriceListOwnedByCompany(data.priceListId, auth.companyId)
      return await PricingAuditService.getHistoryByPriceList(data.priceListId)
    }
    return []
  })
