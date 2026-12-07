import { z } from 'zod'
import { prisma } from '@/lib/db/prisma'
import { stageEventInOutbox } from '@/lib/events/outbox'
import { promotionAuditService } from './promotion-audit.service'
import { authorizePromotionOperation } from './promotion-auth.service'
import { promotionCacheService } from './promotion-cache.service'
import { promotionSettingsService } from './promotion-settings.service'
import {
  PromotionVersionActionSchema,
  RejectPromotionVersionSchema,
} from '../schemas/promotion.schema'

export class PromotionApprovalService {
  async listPendingApprovals(companyId: string) {
    return prisma.promotion.findMany({
      where: {
        companyId: BigInt(companyId),
        status: 'PENDING_APPROVAL',
        deletedAt: null,
      },
      include: {
        versions: { orderBy: { versionNumber: 'desc' }, take: 1 },
      },
      orderBy: { updatedAt: 'desc' },
    })
  }

  async submitVersion(rawInput: z.infer<typeof PromotionVersionActionSchema>) {
    const input = PromotionVersionActionSchema.parse(rawInput)
    await authorizePromotionOperation({
      permission: 'promotions.promotion.submit',
      employeeId: input.actorEmployeeId ?? null,
    })

    const cid = BigInt(input.companyId)
    const pid = BigInt(input.promotionId)
    const vid = BigInt(input.versionId)
    const actorId = input.actorEmployeeId ? BigInt(input.actorEmployeeId) : null

    return prisma.$transaction(async (tx) => {
      const version = await tx.promotionVersion.findFirst({
        where: { id: vid, promotionId: pid, companyId: cid },
      })
      if (!version) throw new Error('Promotion version not found')
      if (version.isLocked) throw new Error('Locked promotion version cannot be submitted')
      if (version.status !== 'DRAFT' && version.status !== 'REJECTED') {
        throw new Error(`Cannot submit version from status ${version.status}`)
      }

      const now = new Date()
      const updatedVersion = await tx.promotionVersion.update({
        where: { id: vid },
        data: {
          status: 'PENDING_APPROVAL',
          approvalStatus: 'PENDING',
          submittedByEmployeeId: actorId,
          submittedAt: now,
        },
      })

      await tx.promotion.update({
        where: { id: pid },
        data: {
          status: 'PENDING_APPROVAL',
          approvalStatus: 'PENDING',
          updatedByEmployeeId: actorId,
        },
      })

      await promotionAuditService.recordAudit(
        {
          companyId: cid,
          promotionId: pid,
          promotionVersionId: vid,
          entityType: 'PROMOTION_VERSION',
          entityId: vid.toString(),
          action: 'PROMOTION_SUBMITTED',
          actorEmployeeId: actorId,
        },
        tx
      )

      await stageEventInOutbox(
        {
          eventType: 'promotion.submitted',
          aggregateType: 'PromotionVersion',
          aggregateId: vid.toString(),
          payload: {
            promotionId: pid.toString(),
            versionId: vid.toString(),
            companyId: cid.toString(),
          },
        },
        tx as any
      )

      return updatedVersion
    })
  }

  async approveVersion(
    rawInput: z.infer<typeof PromotionVersionActionSchema>,
    options: { allowSelfApproval?: boolean } = {}
  ) {
    const input = PromotionVersionActionSchema.parse(rawInput)
    await authorizePromotionOperation({
      permission: 'promotions.promotion.approve',
      employeeId: input.actorEmployeeId ?? null,
    })

    const allowSelfApproval = options.allowSelfApproval ?? false
    const cid = BigInt(input.companyId)
    const pid = BigInt(input.promotionId)
    const vid = BigInt(input.versionId)
    const actorId = input.actorEmployeeId ? BigInt(input.actorEmployeeId) : null

    return prisma.$transaction(async (tx) => {
      const version = await tx.promotionVersion.findFirst({
        where: { id: vid, promotionId: pid, companyId: cid },
      })
      if (!version) throw new Error('Promotion version not found')
      if (version.status !== 'PENDING_APPROVAL') {
        throw new Error(`Version must be PENDING_APPROVAL before approving (current: ${version.status})`)
      }

      // Segregation of duties guard: creator/submitter cannot self-approve unless authorized via bypass_sod
      const isSelfApproval =
        actorId != null &&
        ((version.submittedByEmployeeId != null && version.submittedByEmployeeId === actorId) ||
          (version.createdByEmployeeId != null &&
            version.createdByEmployeeId === actorId &&
            version.submittedByEmployeeId == null))

      if (isSelfApproval && !allowSelfApproval) {
        throw new Error('Segregation of duties violation: submitter cannot self-approve promotion')
      }

      const sodBypassed = isSelfApproval && allowSelfApproval
      const now = new Date()
      const updatedVersion = await tx.promotionVersion.update({
        where: { id: vid },
        data: {
          status: 'APPROVED',
          approvalStatus: 'APPROVED',
          approvedByEmployeeId: actorId,
          approvedAt: now,
        },
      })

      await tx.promotion.update({
        where: { id: pid },
        data: {
          status: 'APPROVED',
          approvalStatus: 'APPROVED',
          updatedByEmployeeId: actorId,
        },
      })

      await promotionAuditService.recordAudit(
        {
          companyId: cid,
          promotionId: pid,
          promotionVersionId: vid,
          entityType: 'PROMOTION_VERSION',
          entityId: vid.toString(),
          action: 'PROMOTION_APPROVED',
          actorEmployeeId: actorId,
          reason: sodBypassed
            ? input.reason
              ? `[SoD Bypass Authorized] ${input.reason}`
              : '[SoD Bypass Authorized] Self-approved with promotions.promotion.bypass_sod privilege'
            : (input.reason ?? null),
          afterState: {
            status: 'APPROVED',
            approvalStatus: 'APPROVED',
            ...(sodBypassed ? { sodBypassed: true } : {}),
          },
        },
        tx
      )

      await stageEventInOutbox(
        {
          eventType: 'promotion.approved',
          aggregateType: 'PromotionVersion',
          aggregateId: vid.toString(),
          payload: {
            promotionId: pid.toString(),
            versionId: vid.toString(),
            companyId: cid.toString(),
            approvedByEmployeeId: actorId?.toString() ?? null,
            ...(sodBypassed ? { sodBypassed: true } : {}),
          },
        },
        tx as any
      )

      return updatedVersion
    })
  }

  async rejectVersion(rawInput: z.infer<typeof RejectPromotionVersionSchema>) {
    const input = RejectPromotionVersionSchema.parse(rawInput)
    await authorizePromotionOperation({
      permission: 'promotions.promotion.reject',
      employeeId: input.actorEmployeeId ?? null,
    })

    const cid = BigInt(input.companyId)
    const pid = BigInt(input.promotionId)
    const vid = BigInt(input.versionId)
    const actorId = input.actorEmployeeId ? BigInt(input.actorEmployeeId) : null

    return prisma.$transaction(async (tx) => {
      const version = await tx.promotionVersion.findFirst({
        where: { id: vid, promotionId: pid, companyId: cid },
      })
      if (!version) throw new Error('Promotion version not found')
      if (version.status !== 'PENDING_APPROVAL') {
        throw new Error(`Cannot reject version from status ${version.status}`)
      }

      const updatedVersion = await tx.promotionVersion.update({
        where: { id: vid },
        data: {
          status: 'REJECTED',
          approvalStatus: 'REJECTED',
          rejectedByEmployeeId: actorId,
          rejectedAt: new Date(),
          rejectionReason: input.reason,
        },
      })

      await tx.promotion.update({
        where: { id: pid },
        data: {
          status: 'REJECTED',
          approvalStatus: 'REJECTED',
          updatedByEmployeeId: actorId,
        },
      })

      await promotionAuditService.recordAudit(
        {
          companyId: cid,
          promotionId: pid,
          promotionVersionId: vid,
          entityType: 'PROMOTION_VERSION',
          entityId: vid.toString(),
          action: 'PROMOTION_REJECTED',
          actorEmployeeId: actorId,
          reason: input.reason,
        },
        tx
      )

      await stageEventInOutbox(
        {
          eventType: 'promotion.rejected',
          aggregateType: 'PromotionVersion',
          aggregateId: vid.toString(),
          payload: {
            promotionId: pid.toString(),
            versionId: vid.toString(),
            reason: input.reason,
          },
        },
        tx as any
      )

      return updatedVersion
    })
  }

  async publishVersion(rawInput: z.infer<typeof PromotionVersionActionSchema>) {
    const input = PromotionVersionActionSchema.parse(rawInput)
    await authorizePromotionOperation({
      permission: 'promotions.promotion.publish',
      employeeId: input.actorEmployeeId ?? null,
    })

    const cid = BigInt(input.companyId)
    const pid = BigInt(input.promotionId)
    const vid = BigInt(input.versionId)
    const actorId = input.actorEmployeeId ? BigInt(input.actorEmployeeId) : null

    const settings = await promotionSettingsService.getSettings(input.companyId)

    return prisma.$transaction(async (tx) => {
      const promo = await tx.promotion.findFirst({ where: { id: pid, companyId: cid } })
      if (!promo) throw new Error('Promotion not found')

      const version = await tx.promotionVersion.findUnique({
        where: { id: vid },
        include: {
          conditionGroups: { include: { conditions: true } },
          rewards: true,
          scopes: true,
          channels: true,
          schedules: true,
        },
      })
      if (!version || version.promotionId !== pid) throw new Error('Promotion version not found')

      if (settings.requirePromotionApproval && version.approvalStatus !== 'APPROVED') {
        throw new Error('Company policy requires approval before publishing a promotion version')
      }

      const now = new Date()
      const targetStatus = new Date(promo.validFrom) > now ? 'SCHEDULED' : 'ACTIVE'
      const snapshotJson = JSON.parse(
        JSON.stringify(
          {
            promotionId: pid.toString(),
            versionId: vid.toString(),
            versionNumber: version.versionNumber,
            code: promo.code,
            name: promo.name,
            promotionType: promo.promotionType,
            allocationType: version.allocationType,
            conditionGroups: version.conditionGroups ?? [],
            rewards: version.rewards ?? [],
            scopes: version.scopes ?? [],
            channels: version.channels ?? [],
            schedules: version.schedules ?? [],
            publishedAt: now.toISOString(),
          },
          (_k, v) => (typeof v === 'bigint' ? v.toString() : v)
        )
      )

      const updatedVersion = await tx.promotionVersion.update({
        where: { id: vid },
        data: {
          status: targetStatus,
          isLocked: true,
          snapshotJson,
          publishedByEmployeeId: actorId,
          publishedAt: now,
        },
      })

      await tx.promotion.update({
        where: { id: pid },
        data: {
          status: targetStatus,
          activeVersionId: vid,
          currentVersionNumber: version.versionNumber,
          updatedByEmployeeId: actorId,
        },
      })

      await promotionAuditService.recordAudit(
        {
          companyId: cid,
          promotionId: pid,
          promotionVersionId: vid,
          entityType: 'PROMOTION_VERSION',
          entityId: vid.toString(),
          action: 'PROMOTION_PUBLISHED',
          actorEmployeeId: actorId,
          afterState: { status: targetStatus, isLocked: true },
        },
        tx
      )

      await stageEventInOutbox(
        {
          eventType: 'promotion.published',
          aggregateType: 'PromotionVersion',
          aggregateId: vid.toString(),
          payload: {
            promotionId: pid.toString(),
            versionId: vid.toString(),
            status: targetStatus,
            companyId: cid.toString(),
          },
        },
        tx as any
      )

      return updatedVersion
    }).then((res) => {
      promotionCacheService.invalidateCompany(input.companyId)
      return res
    })
  }
}

export const promotionApprovalService = new PromotionApprovalService()

