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
    const { requireAuthenticatedContext } = await import(
      '@/modules/auth/services/request-guard.server'
    )
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'promotions.promotion.view',
    })
    return serializeBigInts(
      await promotionManagementService.listPromotions({
        ...data,
        companyId: ctx.companyId.toString(),
      })
    )
  })

export const getPromotionDetailServerFn = createServerFn({ method: 'GET' })
  .validator(z.object({ companyId: z.string().optional().default('1'), promotionId: z.string().min(1) }))
  .handler(async ({ data }) => {
    const { requireAuthenticatedContext } = await import(
      '@/modules/auth/services/request-guard.server'
    )
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'promotions.promotion.view',
    })
    return serializeBigInts(
      await promotionManagementService.getPromotionDetail(
        ctx.companyId.toString(),
        data.promotionId
      )
    )
  })

export const createPromotionServerFn = createServerFn({ method: 'POST' })
  .validator(CreatePromotionInputSchema)
  .handler(async ({ data }) => {
    const { requireAuthenticatedContext } = await import(
      '@/modules/auth/services/request-guard.server'
    )
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'promotions.promotion.create',
    })
    return serializeBigInts(
      await promotionManagementService.createPromotion({
        ...data,
        companyId: ctx.companyId.toString(),
        actorEmployeeId: ctx.employeeId.toString(),
      })
    )
  })

export const updatePromotionServerFn = createServerFn({ method: 'POST' })
  .validator(UpdatePromotionInputSchema)
  .handler(async ({ data }) => {
    const { requireAuthenticatedContext } = await import(
      '@/modules/auth/services/request-guard.server'
    )
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'promotions.promotion.update',
    })
    return serializeBigInts(
      await promotionManagementService.updatePromotionDraft({
        ...data,
        companyId: ctx.companyId.toString(),
        actorEmployeeId: ctx.employeeId.toString(),
      })
    )
  })

export const submitPromotionVersionServerFn = createServerFn({ method: 'POST' })
  .validator(PromotionVersionActionSchema)
  .handler(async ({ data }) => {
    const { requireAuthenticatedContext } = await import(
      '@/modules/auth/services/request-guard.server'
    )
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'promotions.promotion.submit',
    })
    return serializeBigInts(
      await promotionApprovalService.submitVersion({
        ...data,
        companyId: ctx.companyId.toString(),
        actorEmployeeId: ctx.employeeId.toString(),
      })
    )
  })

export const approvePromotionVersionServerFn = createServerFn({ method: 'POST' })
  .validator(PromotionVersionActionSchema)
  .handler(async ({ data }) => {
    const { requireAuthenticatedContext } = await import(
      '@/modules/auth/services/request-guard.server'
    )
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'promotions.promotion.approve',
    })
    const { authorizeOperation } = await import(
      '@/modules/rbac/services/operation-authorizer.server'
    )
    const canBypass = await authorizeOperation({
      requiredPermission: 'promotions.promotion.bypass_sod',
      employeeId: ctx.employeeId.toString(),
      throwOnDenied: false,
    })
    return serializeBigInts(
      await promotionApprovalService.approveVersion(
        {
          ...data,
          companyId: ctx.companyId.toString(),
          actorEmployeeId: ctx.employeeId.toString(),
        },
        { allowSelfApproval: canBypass.allowed }
      )
    )
  })

export const rejectPromotionVersionServerFn = createServerFn({ method: 'POST' })
  .validator(RejectPromotionVersionSchema)
  .handler(async ({ data }) => {
    const { requireAuthenticatedContext } = await import(
      '@/modules/auth/services/request-guard.server'
    )
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'promotions.promotion.reject',
    })
    return serializeBigInts(
      await promotionApprovalService.rejectVersion({
        ...data,
        companyId: ctx.companyId.toString(),
        actorEmployeeId: ctx.employeeId.toString(),
      })
    )
  })

export const publishPromotionVersionServerFn = createServerFn({ method: 'POST' })
  .validator(PromotionVersionActionSchema)
  .handler(async ({ data }) => {
    const { requireAuthenticatedContext } = await import(
      '@/modules/auth/services/request-guard.server'
    )
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'promotions.promotion.publish',
    })
    return serializeBigInts(
      await promotionApprovalService.publishVersion({
        ...data,
        companyId: ctx.companyId.toString(),
        actorEmployeeId: ctx.employeeId.toString(),
      })
    )
  })

export const listPendingApprovalsServerFn = createServerFn({ method: 'GET' })
  .validator(z.object({ companyId: z.string().optional().default('1') }))
  .handler(async () => {
    const { requireAuthenticatedContext } = await import(
      '@/modules/auth/services/request-guard.server'
    )
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['promotions.promotion.approve', 'promotions.promotion.view'],
    })
    return serializeBigInts(
      await promotionApprovalService.listPendingApprovals(ctx.companyId.toString())
    )
  })

export const pausePromotionServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      companyId: z.string().optional().default('1'),
      promotionId: z.string().min(1),
      actorEmployeeId: z.string().optional().nullable(),
      reason: z.string().optional().nullable(),
    })
  )
  .handler(async ({ data }) => {
    const { requireAuthenticatedContext } = await import(
      '@/modules/auth/services/request-guard.server'
    )
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'promotions.promotion.pause',
    })
    return serializeBigInts(
      await promotionManagementService.pausePromotion(
        ctx.companyId.toString(),
        data.promotionId,
        ctx.employeeId.toString(),
        data.reason
      )
    )
  })

export const resumePromotionServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      companyId: z.string().optional().default('1'),
      promotionId: z.string().min(1),
      actorEmployeeId: z.string().optional().nullable(),
    })
  )
  .handler(async ({ data }) => {
    const { requireAuthenticatedContext } = await import(
      '@/modules/auth/services/request-guard.server'
    )
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'promotions.promotion.pause',
    })
    return serializeBigInts(
      await promotionManagementService.resumePromotion(
        ctx.companyId.toString(),
        data.promotionId,
        ctx.employeeId.toString()
      )
    )
  })

export const expirePromotionServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      companyId: z.string().optional().default('1'),
      promotionId: z.string().min(1),
      actorEmployeeId: z.string().optional().nullable(),
      reason: z.string().optional().nullable(),
    })
  )
  .handler(async ({ data }) => {
    const { requireAuthenticatedContext } = await import(
      '@/modules/auth/services/request-guard.server'
    )
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'promotions.promotion.expire',
    })
    return serializeBigInts(
      await promotionManagementService.expirePromotion(
        ctx.companyId.toString(),
        data.promotionId,
        ctx.employeeId.toString(),
        data.reason
      )
    )
  })

export const archivePromotionServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      companyId: z.string().optional().default('1'),
      promotionId: z.string().min(1),
      actorEmployeeId: z.string().optional().nullable(),
    })
  )
  .handler(async ({ data }) => {
    const { requireAuthenticatedContext } = await import(
      '@/modules/auth/services/request-guard.server'
    )
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'promotions.promotion.archive',
    })
    return serializeBigInts(
      await promotionManagementService.archivePromotion(
        ctx.companyId.toString(),
        data.promotionId,
        ctx.employeeId.toString()
      )
    )
  })

export const clonePromotionServerFn = createServerFn({ method: 'POST' })
  .validator(ClonePromotionInputSchema)
  .handler(async ({ data }) => {
    const { requireAuthenticatedContext } = await import(
      '@/modules/auth/services/request-guard.server'
    )
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'promotions.promotion.clone',
    })
    return serializeBigInts(
      await promotionManagementService.clonePromotion({
        ...data,
        companyId: ctx.companyId.toString(),
        actorEmployeeId: ctx.employeeId.toString(),
      })
    )
  })

export const createPromotionVersionServerFn = createServerFn({ method: 'POST' })
  .validator(CreatePromotionVersionInputSchema)
  .handler(async ({ data }) => {
    const { requireAuthenticatedContext } = await import(
      '@/modules/auth/services/request-guard.server'
    )
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'promotions.promotion.version',
    })
    return serializeBigInts(
      await promotionVersioningService.createNewVersion({
        ...data,
        companyId: ctx.companyId.toString(),
        actorEmployeeId: ctx.employeeId.toString(),
      })
    )
  })

export const savePromotionVersionRulesServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      companyId: z.string().optional().default('1'),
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
    const { requireAuthenticatedContext } = await import(
      '@/modules/auth/services/request-guard.server'
    )
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'promotions.promotion.update',
    })
    return serializeBigInts(
      await promotionVersioningService.saveVersionRules({
        ...data,
        companyId: ctx.companyId.toString(),
        actorEmployeeId: ctx.employeeId.toString(),
      })
    )
  })
