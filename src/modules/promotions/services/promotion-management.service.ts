import { z } from 'zod'
import { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/db/prisma'
import { stageEventInOutbox } from '@/lib/events/outbox'
import { promotionAuditService } from './promotion-audit.service'
import { authorizePromotionOperation } from './promotion-auth.service'
import { promotionCacheService } from './promotion-cache.service'
import {
  ClonePromotionInputSchema,
  CreatePromotionInputSchema,
  ListPromotionsFilterSchema,
  UpdatePromotionInputSchema,
  type CreatePromotionInput,
  type ListPromotionsFilter,
  type UpdatePromotionInput,
} from '../schemas/promotion.schema'
import type { PromotionDto, PromotionVersionDto } from '../types/promotions.types'

function serializePromotion(row: any): PromotionDto {
  return {
    id: String(row.id),
    companyId: String(row.companyId),
    code: row.code,
    name: row.name,
    description: row.description ?? null,
    promotionType: row.promotionType,
    status: row.status,
    approvalStatus: row.approvalStatus,
    currentVersionNumber: Number(row.currentVersionNumber),
    activeVersionId: row.activeVersionId ? String(row.activeVersionId) : null,
    priority: Number(row.priority),
    stackingGroup: row.stackingGroup ?? null,
    isStackable: Boolean(row.isStackable),
    isExclusive: Boolean(row.isExclusive),
    validFrom:
      row.validFrom instanceof Date ? row.validFrom.toISOString() : String(row.validFrom),
    validTo:
      row.validTo instanceof Date ? row.validTo.toISOString() : String(row.validTo),
    timezone: row.timezone ?? 'UTC',
    currencyId: row.currencyId != null ? Number(row.currencyId) : null,
    maxTotalUses: row.maxTotalUses != null ? Number(row.maxTotalUses) : null,
    maxUsesPerCustomer:
      row.maxUsesPerCustomer != null ? Number(row.maxUsesPerCustomer) : null,
    maxTotalDiscountBudget:
      row.maxTotalDiscountBudget != null ? String(row.maxTotalDiscountBudget) : null,
    currentTotalUses: Number(row.currentTotalUses ?? 0),
    currentDiscountSpent: String(row.currentDiscountSpent ?? '0.0000'),
    returnPolicy: row.returnPolicy,
    createdByEmployeeId: row.createdByEmployeeId ? String(row.createdByEmployeeId) : null,
    createdAt:
      row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt),
    updatedAt:
      row.updatedAt instanceof Date ? row.updatedAt.toISOString() : String(row.updatedAt),
  }
}

export class PromotionManagementService {
  async listPromotions(rawFilter: Partial<ListPromotionsFilter>) {
    const filter = ListPromotionsFilterSchema.parse(rawFilter)
    const cid = BigInt(filter.companyId)

    const where: Prisma.PromotionWhereInput = {
      companyId: cid,
      deletedAt: null,
      ...(filter.status ? { status: filter.status as any } : {}),
      ...(filter.promotionType ? { promotionType: filter.promotionType as any } : {}),
      ...(filter.search
        ? {
            OR: [
              { code: { contains: filter.search, mode: 'insensitive' } },
              { name: { contains: filter.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    }

    const skip = (filter.page - 1) * filter.pageSize
    const [items, total] = await Promise.all([
      prisma.promotion.findMany({
        where,
        orderBy: [{ priority: 'asc' }, { createdAt: 'desc' }],
        take: filter.pageSize,
        skip,
      }),
      prisma.promotion.count({ where }),
    ])

    return {
      items: items.map(serializePromotion),
      total,
      page: filter.page,
      pageSize: filter.pageSize,
    }
  }

  async getPromotionDetail(companyId: string, promotionId: string) {
    const promo = await prisma.promotion.findFirst({
      where: { id: BigInt(promotionId), companyId: BigInt(companyId), deletedAt: null },
      include: {
        versions: {
          orderBy: { versionNumber: 'desc' },
          include: {
            conditionGroups: {
              include: { conditions: { orderBy: { sortOrder: 'asc' } } },
              orderBy: { sortOrder: 'asc' },
            },
            rewards: { orderBy: { sortOrder: 'asc' } },
            scopes: true,
            channels: true,
            schedules: true,
          },
        },
        exclusions: { include: { excludedPromotion: { select: { id: true, code: true, name: true } } } },
        stackingRules: true,
      },
    })

    if (!promo) throw new Error(`Promotion ${promotionId} not found`)
    return promo
  }

  async createPromotion(rawInput: CreatePromotionInput): Promise<PromotionDto> {
    const input = CreatePromotionInputSchema.parse(rawInput)
    await authorizePromotionOperation({
      permission: 'promotions.promotion.create',
      employeeId: input.actorEmployeeId ?? null,
    })

    const cid = BigInt(input.companyId)
    const actorId = input.actorEmployeeId ? BigInt(input.actorEmployeeId) : null

    return prisma.$transaction(async (tx) => {
      const duplicate = await tx.promotion.findFirst({
        where: { companyId: cid, code: input.code.toUpperCase() },
      })
      if (duplicate) {
        throw new Error(`Promotion code "${input.code}" already exists`)
      }

      const promo = await tx.promotion.create({
        data: {
          companyId: cid,
          code: input.code.toUpperCase(),
          name: input.name,
          description: input.description ?? null,
          promotionType: input.promotionType as any,
          status: 'DRAFT',
          approvalStatus: 'NOT_SUBMITTED',
          currentVersionNumber: 1,
          priority: input.priority,
          stackingGroup: input.stackingGroup ?? null,
          isStackable: input.isStackable,
          isExclusive: input.isExclusive,
          validFrom: new Date(input.validFrom),
          validTo: new Date(input.validTo),
          timezone: input.timezone,
          currencyId: input.currencyId ?? null,
          maxTotalUses: input.maxTotalUses ?? null,
          maxUsesPerCustomer: input.maxUsesPerCustomer ?? null,
          maxTotalDiscountBudget:
            input.maxTotalDiscountBudget != null ? String(input.maxTotalDiscountBudget) : null,
          returnPolicy: input.returnPolicy as any,
          createdByEmployeeId: actorId,
          updatedByEmployeeId: actorId,
        },
      })

      const version = await tx.promotionVersion.create({
        data: {
          companyId: cid,
          promotionId: promo.id,
          versionNumber: 1,
          status: 'DRAFT',
          approvalStatus: 'NOT_SUBMITTED',
          isLocked: false,
          allocationType: input.allocationType as any,
          discountCapAmount:
            input.discountCapAmount != null ? String(input.discountCapAmount) : null,
          minCartSubtotal:
            input.minCartSubtotal != null ? String(input.minCartSubtotal) : null,
          minCartQuantity:
            input.minCartQuantity != null ? String(input.minCartQuantity) : null,
          applyOncePerOrder: input.applyOncePerOrder,
          createdByEmployeeId: actorId,
        },
      })

      await promotionAuditService.recordAudit(
        {
          companyId: cid,
          promotionId: promo.id,
          promotionVersionId: version.id,
          entityType: 'PROMOTION',
          entityId: promo.id.toString(),
          action: 'PROMOTION_CREATED',
          actorEmployeeId: actorId,
          afterState: { code: promo.code, name: promo.name, versionNumber: 1 },
        },
        tx
      )

      await stageEventInOutbox(
        {
          eventType: 'promotion.created',
          aggregateType: 'Promotion',
          aggregateId: promo.id.toString(),
          payload: {
            promotionId: promo.id.toString(),
            companyId: cid.toString(),
            code: promo.code,
            promotionType: promo.promotionType,
            actorEmployeeId: actorId?.toString() ?? null,
          },
        },
        tx as any
      )

      return serializePromotion(promo)
    })
  }

  async updatePromotionDraft(rawInput: UpdatePromotionInput): Promise<PromotionDto> {
    const input = UpdatePromotionInputSchema.parse(rawInput)
    await authorizePromotionOperation({
      permission: 'promotions.promotion.update',
      employeeId: input.actorEmployeeId ?? null,
    })

    const cid = BigInt(input.companyId)
    const pid = BigInt(input.promotionId)
    const actorId = input.actorEmployeeId ? BigInt(input.actorEmployeeId) : null

    return prisma.$transaction(async (tx) => {
      const existing = await tx.promotion.findFirst({
        where: { id: pid, companyId: cid, deletedAt: null },
      })
      if (!existing) throw new Error(`Promotion ${input.promotionId} not found`)

      const updated = await tx.promotion.update({
        where: { id: pid },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(input.priority !== undefined ? { priority: input.priority } : {}),
          ...(input.stackingGroup !== undefined ? { stackingGroup: input.stackingGroup } : {}),
          ...(input.isStackable !== undefined ? { isStackable: input.isStackable } : {}),
          ...(input.isExclusive !== undefined ? { isExclusive: input.isExclusive } : {}),
          ...(input.validFrom !== undefined ? { validFrom: new Date(input.validFrom) } : {}),
          ...(input.validTo !== undefined ? { validTo: new Date(input.validTo) } : {}),
          ...(input.maxTotalUses !== undefined ? { maxTotalUses: input.maxTotalUses } : {}),
          ...(input.maxUsesPerCustomer !== undefined
            ? { maxUsesPerCustomer: input.maxUsesPerCustomer }
            : {}),
          ...(input.maxTotalDiscountBudget !== undefined
            ? {
                maxTotalDiscountBudget:
                  input.maxTotalDiscountBudget != null
                    ? String(input.maxTotalDiscountBudget)
                    : null,
              }
            : {}),
          ...(input.returnPolicy !== undefined ? { returnPolicy: input.returnPolicy as any } : {}),
          updatedByEmployeeId: actorId,
        },
      })

      // Update latest unlocked version config fields if editable
      const latestVersion = await tx.promotionVersion.findFirst({
        where: { promotionId: pid, versionNumber: existing.currentVersionNumber },
      })
      if (latestVersion && !latestVersion.isLocked) {
        await tx.promotionVersion.update({
          where: { id: latestVersion.id },
          data: {
            ...(input.allocationType !== undefined
              ? { allocationType: input.allocationType as any }
              : {}),
            ...(input.discountCapAmount !== undefined
              ? {
                  discountCapAmount:
                    input.discountCapAmount != null ? String(input.discountCapAmount) : null,
                }
              : {}),
            ...(input.minCartSubtotal !== undefined
              ? {
                  minCartSubtotal:
                    input.minCartSubtotal != null ? String(input.minCartSubtotal) : null,
                }
              : {}),
            ...(input.minCartQuantity !== undefined
              ? {
                  minCartQuantity:
                    input.minCartQuantity != null ? String(input.minCartQuantity) : null,
                }
              : {}),
            ...(input.applyOncePerOrder !== undefined
              ? { applyOncePerOrder: input.applyOncePerOrder }
              : {}),
          },
        })
      }

      await promotionAuditService.recordAudit(
        {
          companyId: cid,
          promotionId: pid,
          entityType: 'PROMOTION',
          entityId: pid.toString(),
          action: 'PROMOTION_UPDATED',
          actorEmployeeId: actorId,
          beforeState: serializePromotion(existing),
          afterState: serializePromotion(updated),
        },
        tx
      )

      return serializePromotion(updated)
    }).then((res) => {
      promotionCacheService.invalidateCompany(input.companyId)
      return res
    })
  }

  async pausePromotion(
    companyId: string,
    promotionId: string,
    actorEmployeeId?: string | null,
    reason?: string | null
  ): Promise<PromotionDto> {
    await authorizePromotionOperation({
      permission: 'promotions.promotion.pause',
      employeeId: actorEmployeeId ?? null,
    })

    const cid = BigInt(companyId)
    const pid = BigInt(promotionId)

    return prisma.$transaction(async (tx) => {
      const existing = await tx.promotion.findFirst({ where: { id: pid, companyId: cid } })
      if (!existing) throw new Error('Promotion not found')
      if (existing.status !== 'ACTIVE' && existing.status !== 'SCHEDULED') {
        throw new Error(`Cannot pause promotion in status ${existing.status}`)
      }

      const updated = await tx.promotion.update({
        where: { id: pid },
        data: { status: 'PAUSED', updatedByEmployeeId: actorEmployeeId ? BigInt(actorEmployeeId) : null },
      })

      await promotionAuditService.recordAudit(
        {
          companyId: cid,
          promotionId: pid,
          entityType: 'PROMOTION',
          entityId: pid.toString(),
          action: 'PROMOTION_PAUSED',
          actorEmployeeId,
          reason: reason ?? null,
          beforeState: { status: existing.status },
          afterState: { status: 'PAUSED' },
        },
        tx
      )

      await stageEventInOutbox(
        {
          eventType: 'promotion.paused',
          aggregateType: 'Promotion',
          aggregateId: pid.toString(),
          payload: { promotionId: pid.toString(), companyId, reason: reason ?? null },
        },
        tx as any
      )

      return serializePromotion(updated)
    }).then((res) => {
      promotionCacheService.invalidateCompany(companyId)
      return res
    })
  }

  async resumePromotion(
    companyId: string,
    promotionId: string,
    actorEmployeeId?: string | null
  ): Promise<PromotionDto> {
    await authorizePromotionOperation({
      permission: 'promotions.promotion.pause',
      employeeId: actorEmployeeId ?? null,
    })

    const cid = BigInt(companyId)
    const pid = BigInt(promotionId)

    return prisma.$transaction(async (tx) => {
      const existing = await tx.promotion.findFirst({ where: { id: pid, companyId: cid } })
      if (!existing) throw new Error('Promotion not found')
      if (existing.status !== 'PAUSED') {
        throw new Error(`Cannot resume promotion in status ${existing.status}`)
      }

      const now = new Date()
      const nextStatus = new Date(existing.validFrom) > now ? 'SCHEDULED' : 'ACTIVE'
      const updated = await tx.promotion.update({
        where: { id: pid },
        data: { status: nextStatus, updatedByEmployeeId: actorEmployeeId ? BigInt(actorEmployeeId) : null },
      })

      await promotionAuditService.recordAudit(
        {
          companyId: cid,
          promotionId: pid,
          entityType: 'PROMOTION',
          entityId: pid.toString(),
          action: 'PROMOTION_RESUMED',
          actorEmployeeId,
          beforeState: { status: existing.status },
          afterState: { status: nextStatus },
        },
        tx
      )

      return serializePromotion(updated)
    }).then((res) => {
      promotionCacheService.invalidateCompany(companyId)
      return res
    })
  }

  async expirePromotion(
    companyId: string,
    promotionId: string,
    actorEmployeeId?: string | null,
    reason?: string | null
  ): Promise<PromotionDto> {
    await authorizePromotionOperation({
      permission: 'promotions.promotion.expire',
      employeeId: actorEmployeeId ?? null,
    })

    const cid = BigInt(companyId)
    const pid = BigInt(promotionId)

    return prisma.$transaction(async (tx) => {
      const existing = await tx.promotion.findFirst({ where: { id: pid, companyId: cid } })
      if (!existing) throw new Error('Promotion not found')

      const updated = await tx.promotion.update({
        where: { id: pid },
        data: { status: 'EXPIRED', updatedByEmployeeId: actorEmployeeId ? BigInt(actorEmployeeId) : null },
      })

      await promotionAuditService.recordAudit(
        {
          companyId: cid,
          promotionId: pid,
          entityType: 'PROMOTION',
          entityId: pid.toString(),
          action: 'PROMOTION_EXPIRED',
          actorEmployeeId,
          reason: reason ?? null,
          beforeState: { status: existing.status },
          afterState: { status: 'EXPIRED' },
        },
        tx
      )

      await stageEventInOutbox(
        {
          eventType: 'promotion.expired',
          aggregateType: 'Promotion',
          aggregateId: pid.toString(),
          payload: { promotionId: pid.toString(), companyId },
        },
        tx as any
      )

      return serializePromotion(updated)
    }).then((res) => {
      promotionCacheService.invalidateCompany(companyId)
      return res
    })
  }

  async archivePromotion(
    companyId: string,
    promotionId: string,
    actorEmployeeId?: string | null
  ): Promise<PromotionDto> {
    await authorizePromotionOperation({
      permission: 'promotions.promotion.archive',
      employeeId: actorEmployeeId ?? null,
    })

    const cid = BigInt(companyId)
    const pid = BigInt(promotionId)

    return prisma.$transaction(async (tx) => {
      const existing = await tx.promotion.findFirst({ where: { id: pid, companyId: cid } })
      if (!existing) throw new Error('Promotion not found')
      if (existing.status === 'ACTIVE') {
        throw new Error('Pause or expire an active promotion before archiving')
      }

      const updated = await tx.promotion.update({
        where: { id: pid },
        data: { status: 'ARCHIVED', updatedByEmployeeId: actorEmployeeId ? BigInt(actorEmployeeId) : null },
      })

      await promotionAuditService.recordAudit(
        {
          companyId: cid,
          promotionId: pid,
          entityType: 'PROMOTION',
          entityId: pid.toString(),
          action: 'PROMOTION_ARCHIVED',
          actorEmployeeId,
          beforeState: { status: existing.status },
          afterState: { status: 'ARCHIVED' },
        },
        tx
      )

      return serializePromotion(updated)
    }).then((res) => {
      promotionCacheService.invalidateCompany(companyId)
      return res
    })
  }

  async clonePromotion(rawInput: z.infer<typeof ClonePromotionInputSchema>): Promise<PromotionDto> {
    const input = ClonePromotionInputSchema.parse(rawInput)
    await authorizePromotionOperation({
      permission: 'promotions.promotion.clone',
      employeeId: input.actorEmployeeId ?? null,
    })

    const cid = BigInt(input.companyId)
    const sourceId = BigInt(input.sourcePromotionId)
    const actorId = input.actorEmployeeId ? BigInt(input.actorEmployeeId) : null

    return prisma.$transaction(async (tx) => {
      const source = await tx.promotion.findFirst({
        where: { id: sourceId, companyId: cid },
      })
      if (!source) throw new Error(`Source promotion ${input.sourcePromotionId} not found`)

      const dup = await tx.promotion.findFirst({
        where: { companyId: cid, code: input.newCode.toUpperCase() },
      })
      if (dup) throw new Error(`Promotion code "${input.newCode}" already exists`)

      const cloned = await tx.promotion.create({
        data: {
          companyId: cid,
          code: input.newCode.toUpperCase(),
          name: input.newName,
          description: source.description,
          promotionType: source.promotionType,
          status: 'DRAFT',
          approvalStatus: 'NOT_SUBMITTED',
          currentVersionNumber: 1,
          priority: source.priority,
          stackingGroup: source.stackingGroup,
          isStackable: source.isStackable,
          isExclusive: source.isExclusive,
          validFrom: source.validFrom,
          validTo: source.validTo,
          timezone: source.timezone,
          currencyId: source.currencyId,
          maxTotalUses: source.maxTotalUses,
          maxUsesPerCustomer: source.maxUsesPerCustomer,
          maxTotalDiscountBudget: source.maxTotalDiscountBudget,
          returnPolicy: source.returnPolicy,
          createdByEmployeeId: actorId,
          updatedByEmployeeId: actorId,
        },
      })

      const sourceVer = await tx.promotionVersion.findFirst({
        where: {
          promotionId: source.id,
          versionNumber: source.currentVersionNumber,
        },
      })

      const newVer = await tx.promotionVersion.create({
        data: {
          companyId: cid,
          promotionId: cloned.id,
          versionNumber: 1,
          status: 'DRAFT',
          approvalStatus: 'NOT_SUBMITTED',
          isLocked: false,
          allocationType: sourceVer?.allocationType ?? 'PROPORTIONAL_INVOICE',
          discountCapAmount: sourceVer?.discountCapAmount ?? null,
          minCartSubtotal: sourceVer?.minCartSubtotal ?? null,
          minCartQuantity: sourceVer?.minCartQuantity ?? null,
          applyOncePerOrder: sourceVer?.applyOncePerOrder ?? false,
          notes: `Cloned from promotion ${source.code}`,
          createdByEmployeeId: actorId,
        },
      })

      await promotionAuditService.recordAudit(
        {
          companyId: cid,
          promotionId: cloned.id,
          promotionVersionId: newVer.id,
          entityType: 'PROMOTION',
          entityId: cloned.id.toString(),
          action: 'PROMOTION_CLONED',
          actorEmployeeId: actorId,
          afterState: { sourcePromotionId: source.id.toString(), code: cloned.code },
        },
        tx
      )

      return serializePromotion(cloned)
    })
  }
}

export const promotionManagementService = new PromotionManagementService()
