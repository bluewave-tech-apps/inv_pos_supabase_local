import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import {
  ClonePromotionInputSchema,
  CreatePromotionInputSchema,
  CreatePromotionVersionInputSchema,
  ListPromotionsFilterSchema,
  PromotionVersionActionSchema,
  RejectPromotionVersionSchema,
  UpdatePromotionInputSchema,
} from '../schemas/promotion.schema'
import { promotionManagementService } from '../services/promotion-management.service'
import { promotionApprovalService } from '../services/promotion-approval.service'
import { promotionVersioningService } from '../services/promotion-versioning.service'
import { serializeBigInts } from '../utils/api-response'

export const listPromotionsServerFn = createServerFn({ method: 'GET' })
  .validator(ListPromotionsFilterSchema.partial())
  .handler(async ({ data }) => {
    return serializeBigInts(await promotionManagementService.listPromotions(data))
  })

export const getPromotionDetailServerFn = createServerFn({ method: 'GET' })
  .validator(z.object({ companyId: z.string().default('1'), promotionId: z.string().min(1) }))
  .handler(async ({ data }) => {
    return serializeBigInts(
      await promotionManagementService.getPromotionDetail(data.companyId, data.promotionId)
    )
  })

export const createPromotionServerFn = createServerFn({ method: 'POST' })
  .validator(CreatePromotionInputSchema)
  .handler(async ({ data }) => {
    return serializeBigInts(await promotionManagementService.createPromotion(data))
  })

export const updatePromotionServerFn = createServerFn({ method: 'POST' })
  .validator(UpdatePromotionInputSchema)
  .handler(async ({ data }) => {
    return serializeBigInts(await promotionManagementService.updatePromotionDraft(data))
  })

export const submitPromotionVersionServerFn = createServerFn({ method: 'POST' })
  .validator(PromotionVersionActionSchema)
  .handler(async ({ data }) => {
    return serializeBigInts(await promotionApprovalService.submitVersion(data))
  })

export const approvePromotionVersionServerFn = createServerFn({ method: 'POST' })
  .validator(PromotionVersionActionSchema)
  .handler(async ({ data }) => {
    return serializeBigInts(await promotionApprovalService.approveVersion(data))
  })

export const rejectPromotionVersionServerFn = createServerFn({ method: 'POST' })
  .validator(RejectPromotionVersionSchema)
  .handler(async ({ data }) => {
    return serializeBigInts(await promotionApprovalService.rejectVersion(data))
  })

export const publishPromotionVersionServerFn = createServerFn({ method: 'POST' })
  .validator(PromotionVersionActionSchema)
  .handler(async ({ data }) => {
    return serializeBigInts(await promotionApprovalService.publishVersion(data))
  })

export const listPendingApprovalsServerFn = createServerFn({ method: 'GET' })
  .validator(z.object({ companyId: z.string().default('1') }))
  .handler(async ({ data }) => {
    return serializeBigInts(
      await promotionApprovalService.listPendingApprovals(data.companyId)
    )
  })

export const pausePromotionServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      companyId: z.string().default('1'),
      promotionId: z.string().min(1),
      actorEmployeeId: z.string().optional().nullable(),
      reason: z.string().optional().nullable(),
    })
  )
  .handler(async ({ data }) => {
    return serializeBigInts(
      await promotionManagementService.pausePromotion(
        data.companyId,
        data.promotionId,
        data.actorEmployeeId,
        data.reason
      )
    )
  })

export const resumePromotionServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      companyId: z.string().default('1'),
      promotionId: z.string().min(1),
      actorEmployeeId: z.string().optional().nullable(),
    })
  )
  .handler(async ({ data }) => {
    return serializeBigInts(
      await promotionManagementService.resumePromotion(
        data.companyId,
        data.promotionId,
        data.actorEmployeeId
      )
    )
  })

export const expirePromotionServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      companyId: z.string().default('1'),
      promotionId: z.string().min(1),
      actorEmployeeId: z.string().optional().nullable(),
      reason: z.string().optional().nullable(),
    })
  )
  .handler(async ({ data }) => {
    return serializeBigInts(
      await promotionManagementService.expirePromotion(
        data.companyId,
        data.promotionId,
        data.actorEmployeeId,
        data.reason
      )
    )
  })

export const archivePromotionServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      companyId: z.string().default('1'),
      promotionId: z.string().min(1),
      actorEmployeeId: z.string().optional().nullable(),
    })
  )
  .handler(async ({ data }) => {
    return serializeBigInts(
      await promotionManagementService.archivePromotion(
        data.companyId,
        data.promotionId,
        data.actorEmployeeId
      )
    )
  })

export const clonePromotionServerFn = createServerFn({ method: 'POST' })
  .validator(ClonePromotionInputSchema)
  .handler(async ({ data }) => {
    return serializeBigInts(await promotionManagementService.clonePromotion(data))
  })

export const createPromotionVersionServerFn = createServerFn({ method: 'POST' })
  .validator(CreatePromotionVersionInputSchema)
  .handler(async ({ data }) => {
    return serializeBigInts(await promotionVersioningService.createNewVersion(data))
  })

export const savePromotionVersionRulesServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      companyId: z.string().default('1'),
      promotionId: z.string().min(1),
      versionId: z.string().min(1),
      conditionGroup: z.any().optional().nullable(),
      rewards: z.array(z.any()).optional(),
      channels: z.array(z.string()).optional(),
      scopes: z.array(z.any()).optional(),
      actorEmployeeId: z.string().optional().nullable(),
    })
  )
  .handler(async ({ data }) => {
    return serializeBigInts(await promotionVersioningService.saveVersionRules(data))
  })
