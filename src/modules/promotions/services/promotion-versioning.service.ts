import { prisma } from '@/lib/db/prisma'
import { promotionAuditService } from './promotion-audit.service'
import { authorizePromotionOperation } from './promotion-auth.service'
import { CreatePromotionVersionInputSchema } from '../schemas/promotion.schema'
import type { PromotionVersionDto } from '../types/promotions.types'
import { z } from 'zod'

function serializeVersion(v: any): PromotionVersionDto {
  return {
    id: String(v.id),
    companyId: String(v.companyId),
    promotionId: String(v.promotionId),
    versionNumber: Number(v.versionNumber),
    status: v.status,
    approvalStatus: v.approvalStatus,
    isLocked: Boolean(v.isLocked),
    allocationType: v.allocationType,
    discountCapAmount: v.discountCapAmount != null ? String(v.discountCapAmount) : null,
    minCartSubtotal: v.minCartSubtotal != null ? String(v.minCartSubtotal) : null,
    minCartQuantity: v.minCartQuantity != null ? String(v.minCartQuantity) : null,
    applyOncePerOrder: Boolean(v.applyOncePerOrder),
    notes: v.notes ?? null,
    submittedByEmployeeId: v.submittedByEmployeeId ? String(v.submittedByEmployeeId) : null,
    submittedAt: v.submittedAt instanceof Date ? v.submittedAt.toISOString() : v.submittedAt ?? null,
    approvedByEmployeeId: v.approvedByEmployeeId ? String(v.approvedByEmployeeId) : null,
    approvedAt: v.approvedAt instanceof Date ? v.approvedAt.toISOString() : v.approvedAt ?? null,
    rejectedByEmployeeId: v.rejectedByEmployeeId ? String(v.rejectedByEmployeeId) : null,
    rejectedAt: v.rejectedAt instanceof Date ? v.rejectedAt.toISOString() : v.rejectedAt ?? null,
    rejectionReason: v.rejectionReason ?? null,
    publishedByEmployeeId: v.publishedByEmployeeId ? String(v.publishedByEmployeeId) : null,
    publishedAt: v.publishedAt instanceof Date ? v.publishedAt.toISOString() : v.publishedAt ?? null,
    createdAt: v.createdAt instanceof Date ? v.createdAt.toISOString() : String(v.createdAt),
  }
}

export class PromotionVersioningService {
  /**
   * Verifies that a promotion version is still unlocked before rule/scope/reward edits.
   */
  async assertVersionEditable(companyId: string, versionId: string) {
    const ver = await prisma.promotionVersion.findFirst({
      where: { id: BigInt(versionId), companyId: BigInt(companyId) },
    })
    if (!ver) throw new Error(`Promotion version ${versionId} not found`)
    if (ver.isLocked) {
      throw new Error(
        `Promotion version v${ver.versionNumber} is locked and immutable. Create a new version to edit rules.`
      )
    }
    return ver
  }

  async listVersions(companyId: string, promotionId: string): Promise<PromotionVersionDto[]> {
    const rows = await prisma.promotionVersion.findMany({
      where: { companyId: BigInt(companyId), promotionId: BigInt(promotionId) },
      orderBy: { versionNumber: 'desc' },
    })
    return rows.map(serializeVersion)
  }

  /**
   * Fork a locked or published version into a new editable DRAFT version copying all rules,
   * conditions, rewards, scopes, channels, and schedules cleanly inside a transaction.
   */
  async createNewVersion(
    rawInput: z.infer<typeof CreatePromotionVersionInputSchema>
  ): Promise<PromotionVersionDto> {
    const input = CreatePromotionVersionInputSchema.parse(rawInput)
    await authorizePromotionOperation({
      permission: 'promotions.promotion.version',
      employeeId: input.actorEmployeeId ?? null,
    })

    const cid = BigInt(input.companyId)
    const pid = BigInt(input.promotionId)
    const actorId = input.actorEmployeeId ? BigInt(input.actorEmployeeId) : null

    return prisma.$transaction(async (tx) => {
      const promo = await tx.promotion.findFirst({ where: { id: pid, companyId: cid } })
      if (!promo) throw new Error(`Promotion ${input.promotionId} not found`)

      const sourceVersion = input.sourceVersionId
        ? await tx.promotionVersion.findUnique({
            where: { id: BigInt(input.sourceVersionId) },
            include: {
              conditionGroups: { include: { conditions: true } },
              rewards: true,
              scopes: true,
              channels: true,
              schedules: true,
            },
          })
        : await tx.promotionVersion.findFirst({
            where: { promotionId: pid, versionNumber: promo.currentVersionNumber },
            include: {
              conditionGroups: { include: { conditions: true } },
              rewards: true,
              scopes: true,
              channels: true,
              schedules: true,
            },
          })

      const nextNum = promo.currentVersionNumber + 1
      const newVer = await tx.promotionVersion.create({
        data: {
          companyId: cid,
          promotionId: pid,
          versionNumber: nextNum,
          status: 'DRAFT',
          approvalStatus: 'NOT_SUBMITTED',
          isLocked: false,
          allocationType: sourceVersion?.allocationType ?? 'PROPORTIONAL_INVOICE',
          discountCapAmount: sourceVersion?.discountCapAmount ?? null,
          minCartSubtotal: sourceVersion?.minCartSubtotal ?? null,
          minCartQuantity: sourceVersion?.minCartQuantity ?? null,
          applyOncePerOrder: sourceVersion?.applyOncePerOrder ?? false,
          notes: input.notes ?? `Forked from v${sourceVersion?.versionNumber ?? promo.currentVersionNumber}`,
          createdByEmployeeId: actorId,
        },
      })

      if (sourceVersion) {
        // Copy condition groups + conditions
        for (const group of sourceVersion.conditionGroups ?? []) {
          const createdGroup = await tx.promotionConditionGroup.create({
            data: {
              promotionVersionId: newVer.id,
              logicalOperator: group.logicalOperator,
              sortOrder: group.sortOrder,
            },
          })
          if (group.conditions?.length) {
            await tx.promotionCondition.createMany({
              data: group.conditions.map((c: any) => ({
                conditionGroupId: createdGroup.id,
                conditionType: c.conditionType,
                operator: c.operator,
                productId: c.productId,
                variantId: c.variantId,
                inventoryItemId: c.inventoryItemId,
                categoryId: c.categoryId,
                brandId: c.brandId,
                priceListId: c.priceListId,
                numericValue: c.numericValue,
                numericMaxValue: c.numericMaxValue,
                stringValue: c.stringValue,
                jsonValues: c.jsonValues ?? undefined,
                minQuantity: c.minQuantity,
                minAmount: c.minAmount,
                isNegated: c.isNegated,
                sortOrder: c.sortOrder,
              })),
            })
          }
        }

        if (sourceVersion.rewards?.length) {
          await tx.promotionReward.createMany({
            data: sourceVersion.rewards.map((r: any) => ({
              promotionVersionId: newVer.id,
              rewardType: r.rewardType,
              targetType: r.targetType,
              targetProductId: r.targetProductId,
              targetVariantId: r.targetVariantId,
              targetCategoryId: r.targetCategoryId,
              targetBrandId: r.targetBrandId,
              discountPercent: r.discountPercent,
              discountAmount: r.discountAmount,
              fixedUnitPrice: r.fixedUnitPrice,
              maxDiscountCap: r.maxDiscountCap,
              buyQuantity: r.buyQuantity,
              getQuantity: r.getQuantity,
              giftProductId: r.giftProductId,
              giftVariantId: r.giftVariantId,
              giftInventoryItemId: r.giftInventoryItemId,
              giftWarehouseId: r.giftWarehouseId,
              giftQuantity: r.giftQuantity,
              tierDefinitionJson: r.tierDefinitionJson ?? undefined,
              sortOrder: r.sortOrder,
            })),
          })
        }

        if (sourceVersion.scopes?.length) {
          await tx.promotionScope.createMany({
            data: sourceVersion.scopes.map((s: any) => ({
              promotionVersionId: newVer.id,
              scopeType: s.scopeType,
              branchId: s.branchId,
              storeId: s.storeId,
              warehouseId: s.warehouseId,
              posTerminalId: s.posTerminalId,
              customerGroupId: s.customerGroupId,
              customerId: s.customerId,
              priceListId: s.priceListId,
              isExcluded: s.isExcluded,
            })),
          })
        }

        if (sourceVersion.channels?.length) {
          await tx.promotionChannel.createMany({
            data: sourceVersion.channels.map((ch: any) => ({
              promotionVersionId: newVer.id,
              channel: ch.channel,
              isAllowed: ch.isAllowed,
            })),
          })
        }

        if (sourceVersion.schedules?.length) {
          await tx.promotionSchedule.createMany({
            data: sourceVersion.schedules.map((sc: any) => ({
              promotionVersionId: newVer.id,
              dayOfWeek: sc.dayOfWeek,
              startTimeLocal: sc.startTimeLocal,
              endTimeLocal: sc.endTimeLocal,
              isRecurring: sc.isRecurring,
              specificDate: sc.specificDate,
            })),
          })
        }
      }

      await tx.promotion.update({
        where: { id: pid },
        data: {
          currentVersionNumber: nextNum,
          updatedByEmployeeId: actorId,
        },
      })

      await promotionAuditService.recordAudit(
        {
          companyId: cid,
          promotionId: pid,
          promotionVersionId: newVer.id,
          entityType: 'PROMOTION_VERSION',
          entityId: newVer.id.toString(),
          action: 'PROMOTION_VERSION_FORKED',
          actorEmployeeId: actorId,
          afterState: { versionNumber: nextNum },
        },
        tx
      )

      return serializeVersion(newVer)
    })
  }

  /**
   * Persist conditions tree, rewards, channels, and scopes on an unlocked draft version.
   */
  async saveVersionRules(params: {
    companyId: string
    promotionId: string
    versionId: string
    conditionGroup?: { logicalOperator: 'AND' | 'OR'; conditions: any[]; childGroups?: any[] } | null
    rewards?: any[]
    channels?: string[]
    scopes?: any[]
    actorEmployeeId?: string | null
  }) {
    await authorizePromotionOperation({
      permission: 'promotions.promotion.update',
      employeeId: params.actorEmployeeId ?? null,
    })

    const ver = await this.assertVersionEditable(params.companyId, params.versionId)
    const vid = ver.id
    const cid = BigInt(params.companyId)
    const pid = BigInt(params.promotionId)

    return prisma.$transaction(async (tx) => {
      if (params.conditionGroup) {
        await tx.promotionConditionGroup.deleteMany({ where: { promotionVersionId: vid } })
        const group = await tx.promotionConditionGroup.create({
          data: {
            promotionVersionId: vid,
            logicalOperator: params.conditionGroup.logicalOperator as any,
            sortOrder: 0,
          },
        })
        if (params.conditionGroup.conditions?.length) {
          await tx.promotionCondition.createMany({
            data: params.conditionGroup.conditions.map((c: any, idx: number) => ({
              conditionGroupId: group.id,
              conditionType: c.conditionType,
              operator: c.operator,
              productId: c.productId ? BigInt(c.productId) : null,
              variantId: c.variantId ? BigInt(c.variantId) : null,
              inventoryItemId: c.inventoryItemId ? BigInt(c.inventoryItemId) : null,
              categoryId: c.categoryId ? BigInt(c.categoryId) : null,
              brandId: c.brandId ? BigInt(c.brandId) : null,
              priceListId: c.priceListId ? BigInt(c.priceListId) : null,
              numericValue: c.numericValue != null ? String(c.numericValue) : null,
              numericMaxValue: c.numericMaxValue != null ? String(c.numericMaxValue) : null,
              stringValue: c.stringValue ?? null,
              jsonValues: c.jsonValues ?? undefined,
              isNegated: Boolean(c.isNegated),
              sortOrder: c.sortOrder ?? idx,
            })),
          })
        }
      }

      if (params.rewards) {
        await tx.promotionReward.deleteMany({ where: { promotionVersionId: vid } })
        if (params.rewards.length) {
          await tx.promotionReward.createMany({
            data: params.rewards.map((r: any, idx: number) => ({
              promotionVersionId: vid,
              rewardType: r.rewardType,
              targetType: r.targetType ?? 'ENTIRE_CART',
              targetProductId: r.targetProductId ? BigInt(r.targetProductId) : null,
              targetVariantId: r.targetVariantId ? BigInt(r.targetVariantId) : null,
              targetCategoryId: r.targetCategoryId ? BigInt(r.targetCategoryId) : null,
              targetBrandId: r.targetBrandId ? BigInt(r.targetBrandId) : null,
              discountPercent: r.discountPercent != null ? String(r.discountPercent) : null,
              discountAmount: r.discountAmount != null ? String(r.discountAmount) : null,
              fixedUnitPrice: r.fixedUnitPrice != null ? String(r.fixedUnitPrice) : null,
              maxDiscountCap: r.maxDiscountCap != null ? String(r.maxDiscountCap) : null,
              buyQuantity: r.buyQuantity != null ? String(r.buyQuantity) : null,
              getQuantity: r.getQuantity != null ? String(r.getQuantity) : null,
              giftProductId: r.giftProductId ? BigInt(r.giftProductId) : null,
              giftVariantId: r.giftVariantId ? BigInt(r.giftVariantId) : null,
              giftInventoryItemId: r.giftInventoryItemId ? BigInt(r.giftInventoryItemId) : null,
              giftWarehouseId: r.giftWarehouseId ? BigInt(r.giftWarehouseId) : null,
              giftQuantity: r.giftQuantity != null ? String(r.giftQuantity) : null,
              tierDefinitionJson: r.tiers ?? r.tierDefinitionJson ?? undefined,
              sortOrder: r.sortOrder ?? idx,
            })),
          })
        }
      }

      if (params.channels) {
        await tx.promotionChannel.deleteMany({ where: { promotionVersionId: vid } })
        if (params.channels.length) {
          await tx.promotionChannel.createMany({
            data: params.channels.map((ch) => ({
              promotionVersionId: vid,
              channel: ch as any,
              isAllowed: true,
            })),
          })
        }
      }

      if (params.scopes) {
        await tx.promotionScope.deleteMany({ where: { promotionVersionId: vid } })
        if (params.scopes.length) {
          await tx.promotionScope.createMany({
            data: params.scopes.map((s: any) => ({
              promotionVersionId: vid,
              scopeType: s.scopeType,
              branchId: s.branchId ? BigInt(s.branchId) : null,
              storeId: s.storeId ?? null,
              warehouseId: s.warehouseId ? BigInt(s.warehouseId) : null,
              posTerminalId: s.posTerminalId ?? null,
              customerGroupId: s.customerGroupId ? BigInt(s.customerGroupId) : null,
              customerId: s.customerId ? BigInt(s.customerId) : null,
              priceListId: s.priceListId ? BigInt(s.priceListId) : null,
              salesChannelId: s.salesChannelId ?? null,
              isExcluded: Boolean(s.isExcluded),
            })),
          })
        }
      }

      await promotionAuditService.recordAudit(
        {
          companyId: cid,
          promotionId: pid,
          promotionVersionId: vid,
          entityType: 'PROMOTION_VERSION',
          entityId: vid.toString(),
          action: 'PROMOTION_RULES_SAVED',
          actorEmployeeId: params.actorEmployeeId ?? null,
        },
        tx
      )

      return serializeVersion(ver)
    })
  }
}

export const promotionVersioningService = new PromotionVersioningService()
