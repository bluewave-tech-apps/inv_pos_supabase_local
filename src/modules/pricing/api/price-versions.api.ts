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
    return await PriceListVersionService.listVersionsByPriceList(data.priceListId)
  })

export const getVersionByIdServerFn = createServerFn({ method: 'GET' })
  .validator(z.object({ id: z.string().min(1) }))
  .handler(async ({ data }) => {
    return await PriceListVersionService.getVersionById(data.id)
  })

export const createDraftVersionServerFn = createServerFn({ method: 'POST' })
  .validator(
    CreateVersionRequestSchema.extend({
      actorEmployeeId: z.string().optional().nullable(),
    })
  )
  .handler(async ({ data }) => {
    const { actorEmployeeId, ...input } = data
    return await PriceListVersionService.createDraftVersion(input, actorEmployeeId)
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
    return await PriceListVersionService.cloneVersion(
      data.priceListId,
      data.sourceVersionId,
      {
        currencyId: data.currencyId,
        effectiveFrom: data.effectiveFrom,
        notes: data.notes,
      },
      data.actorEmployeeId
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
    return await PriceListVersionService.updateDraftVersion(data.versionId, data.data, data.actorEmployeeId)
  })

export const submitVersionForApprovalServerFn = createServerFn({ method: 'POST' })
  .validator(
    SubmitVersionRequestSchema.extend({
      actorEmployeeId: z.string().optional().nullable(),
    })
  )
  .handler(async ({ data }) => {
    const { actorEmployeeId, ...input } = data
    return await PriceListVersionService.submitForApproval(input, actorEmployeeId)
  })

export const approveVersionServerFn = createServerFn({ method: 'POST' })
  .validator(
    ApproveVersionRequestSchema.extend({
      actorEmployeeId: z.string().optional().nullable(),
    })
  )
  .handler(async ({ data }) => {
    const { actorEmployeeId, ...input } = data
    return await PriceListVersionService.approveVersion(input, actorEmployeeId)
  })

export const rejectVersionServerFn = createServerFn({ method: 'POST' })
  .validator(
    RejectVersionRequestSchema.extend({
      actorEmployeeId: z.string().optional().nullable(),
    })
  )
  .handler(async ({ data }) => {
    const { actorEmployeeId, ...input } = data
    return await PriceListVersionService.rejectVersion(input, actorEmployeeId)
  })

export const publishVersionServerFn = createServerFn({ method: 'POST' })
  .validator(
    PublishVersionRequestSchema.extend({
      actorEmployeeId: z.string().optional().nullable(),
    })
  )
  .handler(async ({ data }) => {
    const { actorEmployeeId, ...input } = data
    return await PriceListVersionService.publishVersion(input, actorEmployeeId)
  })

export const retireVersionServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      versionId: z.string().min(1),
      actorEmployeeId: z.string().optional().nullable(),
    })
  )
  .handler(async ({ data }) => {
    return await PriceListVersionService.retireVersion(data.versionId, data.actorEmployeeId)
  })

export const getVersionHistoryServerFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      priceListId: z.string().optional(),
      versionId: z.string().optional(),
    })
  )
  .handler(async ({ data }) => {
    if (data.versionId) {
      return await PricingAuditService.getHistoryByVersion(data.versionId)
    }
    if (data.priceListId) {
      return await PricingAuditService.getHistoryByPriceList(data.priceListId)
    }
    return []
  })
