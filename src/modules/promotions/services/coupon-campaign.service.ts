import { randomBytes } from 'node:crypto'
import { prisma } from '@/lib/db/prisma'
import { stageEventInOutbox } from '@/lib/events/outbox'
import { promotionAuditService } from './promotion-audit.service'
import { authorizePromotionOperation } from './promotion-auth.service'
import { promotionCacheService } from './promotion-cache.service'
import {
  CreateCouponCampaignInputSchema,
  GenerateCouponsInputSchema,
} from '../schemas/coupon.schema'
import { z } from 'zod'

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

function generateRandomCode(prefix: string | null | undefined, length: number): string {
  const bytes = randomBytes(length)
  let body = ''
  for (let i = 0; i < length; i++) {
    body += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length]
  }
  const cleanPrefix = (prefix ?? '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '')
  return cleanPrefix ? `${cleanPrefix}-${body}` : body
}

export class CouponCampaignService {
  async listCampaigns(companyId: string) {
    return prisma.couponCampaign.findMany({
      where: { companyId: BigInt(companyId) },
      orderBy: { createdAt: 'desc' },
      include: { promotion: { select: { id: true, code: true, name: true, status: true } } },
    })
  }

  async createCampaign(rawInput: z.input<typeof CreateCouponCampaignInputSchema>) {
    const input = CreateCouponCampaignInputSchema.parse(rawInput)
    await authorizePromotionOperation({
      permission: 'promotions.coupon_campaign.create',
      employeeId: input.actorEmployeeId ?? null,
    })

    const cid = BigInt(input.companyId)
    const pid = BigInt(input.promotionId)
    const actorId = input.actorEmployeeId ? BigInt(input.actorEmployeeId) : null

    return prisma.$transaction(async (tx) => {
      const promo = await tx.promotion.findFirst({ where: { id: pid, companyId: cid } })
      if (!promo) throw new Error(`Promotion ${input.promotionId} not found`)

      const campaign = await tx.couponCampaign.create({
        data: {
          companyId: cid,
          promotionId: pid,
          name: input.name,
          campaignType: input.campaignType as any,
          codePrefix: input.codePrefix?.toUpperCase() ?? null,
          codeLength: input.codeLength,
          maxUsesPerCoupon: input.maxUsesPerCoupon,
          maxUsesPerCustomer: input.maxUsesPerCustomer,
          validFrom: new Date(input.validFrom),
          validTo: new Date(input.validTo),
          isPrivate: input.isPrivate,
          createdByEmployeeId: actorId,
        },
      })

      await promotionAuditService.recordAudit(
        {
          companyId: cid,
          promotionId: pid,
          entityType: 'COUPON_CAMPAIGN',
          entityId: campaign.id.toString(),
          action: 'COUPON_CAMPAIGN_CREATED',
          actorEmployeeId: actorId,
          afterState: { name: campaign.name, campaignType: campaign.campaignType },
        },
        tx
      )

      return { ...campaign, id: campaign.id.toString() }
    }).then((res) => {
      promotionCacheService.invalidateCompany(input.companyId)
      return res
    })
  }

  async generateBulkCodes(rawInput: z.infer<typeof GenerateCouponsInputSchema>) {
    const input = GenerateCouponsInputSchema.parse(rawInput)
    await authorizePromotionOperation({
      permission: 'promotions.coupon.generate',
      employeeId: input.actorEmployeeId ?? null,
    })

    const cid = BigInt(input.companyId)
    const campId = BigInt(input.campaignId)
    const actorId = input.actorEmployeeId ? BigInt(input.actorEmployeeId) : null

    return prisma.$transaction(async (tx) => {
      const camp = await tx.couponCampaign.findFirst({
        where: { id: campId, companyId: cid },
      })
      if (!camp) throw new Error(`Coupon campaign ${input.campaignId} not found`)

      const codesToInsert: string[] = []
      const seen = new Set<string>()

      if (input.explicitCodes?.length) {
        for (const c of input.explicitCodes) {
          const norm = c.trim().toUpperCase()
          if (!seen.has(norm)) {
            seen.add(norm)
            codesToInsert.push(norm)
          }
        }
      } else {
        while (codesToInsert.length < input.count) {
          const candidate = generateRandomCode(camp.codePrefix, camp.codeLength)
          if (!seen.has(candidate)) {
            seen.add(candidate)
            codesToInsert.push(candidate)
          }
        }
      }

      await tx.coupon.createMany({
        data: codesToInsert.map((code) => ({
          companyId: cid,
          campaignId: campId,
          code,
          codeNormalized: code.toUpperCase(),
          status: 'CREATED',
          maxRedemptions: camp.maxUsesPerCoupon,
          validFrom: camp.validFrom,
          validTo: camp.validTo,
        })),
        skipDuplicates: true,
      })

      await tx.couponCampaign.update({
        where: { id: campId },
        data: {
          totalCodesCount: Number(camp.totalCodesCount ?? 0) + codesToInsert.length,
        },
      })

      await stageEventInOutbox(
        {
          eventType: 'coupon.generated',
          aggregateType: 'CouponCampaign',
          aggregateId: campId.toString(),
          payload: {
            campaignId: campId.toString(),
            companyId: cid.toString(),
            count: codesToInsert.length,
          },
        },
        tx as any
      )

      await promotionAuditService.recordAudit(
        {
          companyId: cid,
          promotionId: camp.promotionId,
          entityType: 'COUPON_CAMPAIGN',
          entityId: campId.toString(),
          action: 'COUPONS_GENERATED',
          actorEmployeeId: actorId,
          afterState: { count: codesToInsert.length },
        },
        tx
      )

      return { campaignId: campId.toString(), codes: codesToInsert }
    })
  }
}

export const couponCampaignService = new CouponCampaignService()
