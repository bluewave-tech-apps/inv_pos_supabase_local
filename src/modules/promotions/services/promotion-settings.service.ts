import { z } from 'zod'
import { prisma } from '@/lib/db/prisma'
import { promotionAuditService } from './promotion-audit.service'
import { authorizePromotionOperation } from './promotion-auth.service'
import type {
  FallbackCalculationBehavior,
  GiftOutOfStockBehavior,
  PromotionReturnPolicy,
  PromotionSettingsDto,
} from '../types/promotions.types'

export const PromotionSettingsUpdateSchema = z.object({
  maxStackingDepth: z.number().int().min(1).max(10).optional(),
  maxCombinedDiscountPercent: z.number().min(0).max(100).optional(),
  allowManualDiscountWithPromo: z.boolean().optional(),
  manualDiscountRequiresApproval: z.boolean().optional(),
  maxManualDiscountPercent: z.number().min(0).max(100).optional(),
  couponReservationTtlMinutes: z.number().int().min(1).max(1440).optional(),
  couponValidationRateLimitPerMin: z.number().int().min(1).max(1000).optional(),
  giftOutOfStockBehavior: z
    .enum(['SKIP_GIFT', 'BLOCK_PROMOTION', 'SUBSTITUTE', 'ASK_CASHIER'])
    .optional(),
  defaultReturnPolicy: z
    .enum(['RETURN_ALL', 'RECALCULATE_ELIGIBILITY', 'KEEP_GIFT', 'DEDUCT_GIFT_VALUE'])
    .optional(),
  fallbackCalculationBehavior: z
    .enum(['BLOCK_PROMOTION', 'USE_LAST_SYNCED_SNAPSHOT', 'ALLOW_MANUAL_SUPERVISOR'])
    .optional(),
  requirePromotionApproval: z.boolean().optional(),
  autoExpireEnabled: z.boolean().optional(),
})

export type PromotionSettingsUpdateInput = z.infer<typeof PromotionSettingsUpdateSchema>

export const DEFAULT_PROMOTION_SETTINGS = {
  maxStackingDepth: 3,
  maxCombinedDiscountPercent: '50.00',
  allowManualDiscountWithPromo: false,
  manualDiscountRequiresApproval: true,
  maxManualDiscountPercent: '20.00',
  couponReservationTtlMinutes: 15,
  couponValidationRateLimitPerMin: 30,
  giftOutOfStockBehavior: 'SKIP_GIFT' as GiftOutOfStockBehavior,
  defaultReturnPolicy: 'RECALCULATE_ELIGIBILITY' as PromotionReturnPolicy,
  fallbackCalculationBehavior: 'USE_LAST_SYNCED_SNAPSHOT' as FallbackCalculationBehavior,
  requirePromotionApproval: true,
  autoExpireEnabled: true,
}

function serializeSettings(row: any): PromotionSettingsDto {
  return {
    id: String(row.id),
    companyId: String(row.companyId),
    maxStackingDepth: Number(row.maxStackingDepth),
    maxCombinedDiscountPercent: String(row.maxCombinedDiscountPercent),
    allowManualDiscountWithPromo: Boolean(row.allowManualDiscountWithPromo),
    manualDiscountRequiresApproval: Boolean(row.manualDiscountRequiresApproval),
    maxManualDiscountPercent: String(row.maxManualDiscountPercent),
    couponReservationTtlMinutes: Number(row.couponReservationTtlMinutes),
    couponValidationRateLimitPerMin: Number(row.couponValidationRateLimitPerMin),
    giftOutOfStockBehavior: row.giftOutOfStockBehavior as GiftOutOfStockBehavior,
    defaultReturnPolicy: row.defaultReturnPolicy as PromotionReturnPolicy,
    fallbackCalculationBehavior:
      row.fallbackCalculationBehavior as FallbackCalculationBehavior,
    requirePromotionApproval: Boolean(row.requirePromotionApproval),
    autoExpireEnabled: Boolean(row.autoExpireEnabled),
    updatedByEmployeeId: row.updatedByEmployeeId ? String(row.updatedByEmployeeId) : null,
    updatedAt:
      row.updatedAt instanceof Date ? row.updatedAt.toISOString() : String(row.updatedAt),
  }
}

export class PromotionSettingsService {
  /**
   * Fetch company promotion settings, initializing defaults on first access.
   */
  async getSettings(companyId: bigint | number | string): Promise<PromotionSettingsDto> {
    const cid = BigInt(companyId)
    let setting = await prisma.promotionSetting.findUnique({
      where: { companyId: cid },
    })

    if (!setting) {
      setting = await prisma.promotionSetting.create({
        data: {
          companyId: cid,
          ...DEFAULT_PROMOTION_SETTINGS,
        },
      })
    }

    return serializeSettings(setting)
  }

  /**
   * Validate, update company promotion settings, and log before/after diff audit trail.
   */
  async updateSettings(
    companyId: bigint | number | string,
    actorEmployeeId: bigint | number | string | null,
    input: PromotionSettingsUpdateInput
  ): Promise<PromotionSettingsDto> {
    await authorizePromotionOperation({
      permission: 'promotions.settings.manage',
      employeeId: actorEmployeeId ?? null,
    })
    const parsed = PromotionSettingsUpdateSchema.parse(input)
    const cid = BigInt(companyId)

    return prisma.$transaction(async (tx) => {
      let existing = await tx.promotionSetting.findUnique({
        where: { companyId: cid },
      })

      if (!existing) {
        existing = await tx.promotionSetting.create({
          data: {
            companyId: cid,
            ...DEFAULT_PROMOTION_SETTINGS,
          },
        })
      }

      const updated = await tx.promotionSetting.update({
        where: { companyId: cid },
        data: {
          ...(parsed.maxStackingDepth !== undefined
            ? { maxStackingDepth: parsed.maxStackingDepth }
            : {}),
          ...(parsed.maxCombinedDiscountPercent !== undefined
            ? { maxCombinedDiscountPercent: parsed.maxCombinedDiscountPercent }
            : {}),
          ...(parsed.allowManualDiscountWithPromo !== undefined
            ? { allowManualDiscountWithPromo: parsed.allowManualDiscountWithPromo }
            : {}),
          ...(parsed.manualDiscountRequiresApproval !== undefined
            ? { manualDiscountRequiresApproval: parsed.manualDiscountRequiresApproval }
            : {}),
          ...(parsed.maxManualDiscountPercent !== undefined
            ? { maxManualDiscountPercent: parsed.maxManualDiscountPercent }
            : {}),
          ...(parsed.couponReservationTtlMinutes !== undefined
            ? { couponReservationTtlMinutes: parsed.couponReservationTtlMinutes }
            : {}),
          ...(parsed.couponValidationRateLimitPerMin !== undefined
            ? { couponValidationRateLimitPerMin: parsed.couponValidationRateLimitPerMin }
            : {}),
          ...(parsed.giftOutOfStockBehavior !== undefined
            ? { giftOutOfStockBehavior: parsed.giftOutOfStockBehavior }
            : {}),
          ...(parsed.defaultReturnPolicy !== undefined
            ? { defaultReturnPolicy: parsed.defaultReturnPolicy }
            : {}),
          ...(parsed.fallbackCalculationBehavior !== undefined
            ? { fallbackCalculationBehavior: parsed.fallbackCalculationBehavior }
            : {}),
          ...(parsed.requirePromotionApproval !== undefined
            ? { requirePromotionApproval: parsed.requirePromotionApproval }
            : {}),
          ...(parsed.autoExpireEnabled !== undefined
            ? { autoExpireEnabled: parsed.autoExpireEnabled }
            : {}),
          updatedByEmployeeId: actorEmployeeId != null ? BigInt(actorEmployeeId) : null,
        },
      })

      const beforeDto = serializeSettings(existing)
      const afterDto = serializeSettings(updated)

      await promotionAuditService.recordAudit(
        {
          companyId: cid,
          entityType: 'PROMOTION_SETTING',
          entityId: updated.id.toString(),
          action: 'SETTINGS_UPDATED',
          actorEmployeeId,
          beforeState: beforeDto,
          afterState: afterDto,
        },
        tx
      )

      return afterDto
    })
  }

  /**
   * Reset company promotion settings to safe factory defaults.
   */
  async resetDefaults(
    companyId: bigint | number | string,
    actorEmployeeId: bigint | number | string | null
  ): Promise<PromotionSettingsDto> {
    await authorizePromotionOperation({
      permission: 'promotions.settings.manage',
      employeeId: actorEmployeeId ?? null,
    })
    const cid = BigInt(companyId)
    return prisma.$transaction(async (tx) => {
      const before = await tx.promotionSetting.findUnique({ where: { companyId: cid } })
      const updated = await tx.promotionSetting.upsert({
        where: { companyId: cid },
        create: {
          companyId: cid,
          ...DEFAULT_PROMOTION_SETTINGS,
          updatedByEmployeeId: actorEmployeeId != null ? BigInt(actorEmployeeId) : null,
        },
        update: {
          ...DEFAULT_PROMOTION_SETTINGS,
          updatedByEmployeeId: actorEmployeeId != null ? BigInt(actorEmployeeId) : null,
        },
      })

      const afterDto = serializeSettings(updated)
      await promotionAuditService.recordAudit(
        {
          companyId: cid,
          entityType: 'PROMOTION_SETTING',
          entityId: updated.id.toString(),
          action: 'SETTINGS_RESET_DEFAULTS',
          actorEmployeeId,
          beforeState: before ? serializeSettings(before) : null,
          afterState: afterDto,
        },
        tx
      )

      return afterDto
    })
  }
}

export const promotionSettingsService = new PromotionSettingsService()
