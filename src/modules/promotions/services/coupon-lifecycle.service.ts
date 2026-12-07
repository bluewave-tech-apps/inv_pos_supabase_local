import { randomUUID } from 'node:crypto'
import type { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/db/prisma'
import { stageEventInOutbox } from '@/lib/events/outbox'
import { promotionAuditService } from './promotion-audit.service'
import { authorizePromotionOperation } from './promotion-auth.service'
import { promotionSettingsService } from './promotion-settings.service'
import { conditionEvaluatorService } from './condition-evaluator.service'
import {
  AssignCouponInputSchema,
  DisableCouponInputSchema,
  ListCouponsInputSchema,
  RedeemCouponInputSchema,
  ReserveCouponInputSchema,
  ValidateCouponInputSchema,
} from '../schemas/coupon.schema'
import { z } from 'zod'

const RATE_WINDOW_MS = 60_000
const validationAttempts = new Map<string, number[]>()

export class CouponLifecycleService {
  clearRateLimits() {
    validationAttempts.clear()
  }

  private checkRateLimit(key: string, maxPerMin: number): boolean {
    const now = Date.now()
    const recent = (validationAttempts.get(key) ?? []).filter(
      (ts) => now - ts < RATE_WINDOW_MS
    )
    if (recent.length >= maxPerMin) {
      validationAttempts.set(key, recent)
      return false
    }
    recent.push(now)
    validationAttempts.set(key, recent)
    return true
  }

  async listCoupons(companyId: string, search?: string, status?: string) {
    return prisma.coupon.findMany({
      where: {
        companyId: BigInt(companyId),
        ...(status ? { status: status as any } : {}),
        ...(search
          ? { codeNormalized: { contains: search.trim().toUpperCase(), mode: 'insensitive' } }
          : {}),
      },
      include: { campaign: { select: { id: true, name: true, promotionId: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    })
  }

  async listCouponsPaginated(rawInput: z.input<typeof ListCouponsInputSchema>) {
    const input = ListCouponsInputSchema.parse(rawInput)
    const now = new Date()
    const andConditions: Prisma.CouponWhereInput[] = [
      { companyId: BigInt(input.companyId) },
    ]

    if (input.status) {
      andConditions.push({ status: input.status as any })
    }

    if (input.campaignId) {
      andConditions.push({ campaignId: BigInt(input.campaignId) })
    }

    if (input.search) {
      const normalized = input.search.trim().toUpperCase()
      if (normalized) {
        andConditions.push({
          codeNormalized: { contains: normalized, mode: 'insensitive' },
        })
      }
    }

    if (input.validity === 'ACTIVE') {
      andConditions.push({ validFrom: { lte: now }, validTo: { gte: now } })
    } else if (input.validity === 'EXPIRED') {
      andConditions.push({ validTo: { lt: now } })
    } else if (input.validity === 'UPCOMING') {
      andConditions.push({ validFrom: { gt: now } })
    }

    if (input.usage === 'UNUSED') {
      andConditions.push({ currentRedemptions: 0, reservedCount: 0 })
    } else if (input.usage === 'RESERVED') {
      andConditions.push({ reservedCount: { gt: 0 } })
    } else if (input.usage === 'PARTIALLY_USED') {
      andConditions.push({
        currentRedemptions: { gt: 0, lt: prisma.coupon.fields.maxRedemptions },
      })
    } else if (input.usage === 'EXHAUSTED') {
      andConditions.push({
        currentRedemptions: { gte: prisma.coupon.fields.maxRedemptions },
      })
    }

    const where: Prisma.CouponWhereInput = { AND: andConditions }
    const total = await prisma.coupon.count({ where })
    const totalPages = Math.max(1, Math.ceil(total / input.pageSize))
    const safePage = Math.min(input.page, totalPages)
    const skip = (safePage - 1) * input.pageSize

    const items = await prisma.coupon.findMany({
      where,
      include: {
        campaign: {
          select: {
            id: true,
            name: true,
            promotionId: true,
            campaignType: true,
          },
        },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip,
      take: input.pageSize,
    })

    return {
      items,
      total,
      page: safePage,
      pageSize: input.pageSize,
      totalPages,
    }
  }

  async getCouponDetail(companyId: string, couponId: string) {
    const coupon = await prisma.coupon.findFirst({
      where: { id: BigInt(couponId), companyId: BigInt(companyId) },
      include: {
        campaign: { include: { promotion: true } },
        assignments: { include: { customer: { select: { id: true, name: true } } } },
        reservations: { orderBy: { createdAt: 'desc' }, take: 25 },
        redemptions: { orderBy: { redeemedAt: 'desc' }, take: 50 },
      },
    })
    if (!coupon) throw new Error(`Coupon ${couponId} not found`)
    return coupon
  }

  async validateCoupon(rawInput: z.infer<typeof ValidateCouponInputSchema>) {
    const input = ValidateCouponInputSchema.parse(rawInput)
    const settings = await promotionSettingsService.getSettings(input.companyId)
    const rlKey = `${input.companyId}:${input.rateLimitKey ?? input.customerId ?? 'global'}`

    if (!this.checkRateLimit(rlKey, settings.couponValidationRateLimitPerMin)) {
      return {
        isValid: false,
        codeNormalized: input.code.trim().toUpperCase(),
        reason: 'Coupon validation rate limit exceeded. Please wait a minute.',
      }
    }

    const cid = BigInt(input.companyId)
    const codeNormalized = input.code.trim().toUpperCase()
    const coupon = await prisma.coupon.findFirst({
      where: { companyId: cid, codeNormalized },
      include: {
        campaign: {
          include: {
            promotion: {
              include: {
                versions: {
                  where: { isLocked: true },
                  orderBy: { versionNumber: 'desc' },
                  take: 1,
                  include: { channels: true, scopes: true },
                },
              },
            },
          },
        },
      },
    })

    if (!coupon) {
      return { isValid: false, codeNormalized, reason: 'Coupon code does not exist' }
    }

    if (coupon.status === 'DISABLED' || coupon.status === 'CANCELLED') {
      return { isValid: false, codeNormalized, reason: `Coupon is ${coupon.status.toLowerCase()}` }
    }

    const now = new Date()
    if (now < new Date(coupon.validFrom) || now > new Date(coupon.validTo)) {
      return { isValid: false, codeNormalized, reason: 'Coupon is outside its validity window' }
    }

    const available =
      Number(coupon.maxRedemptions) -
      Number(coupon.currentRedemptions) -
      Number(coupon.reservedCount)
    if (available <= 0) {
      return { isValid: false, codeNormalized, reason: 'Coupon redemption capacity is exhausted' }
    }

    if (coupon.assignedCustomerId != null) {
      if (!input.customerId || String(coupon.assignedCustomerId) !== String(input.customerId)) {
        return { isValid: false, codeNormalized, reason: 'Coupon is restricted to another customer' }
      }
    }

    const campaignStatus = (coupon as any).campaign?.status
    if (campaignStatus && campaignStatus !== 'ACTIVE') {
      return { isValid: false, codeNormalized, reason: 'Coupon campaign is not active' }
    }

    const linkedPromo = (coupon as any).campaign?.promotion
    if (linkedPromo) {
      if (linkedPromo.deletedAt != null) {
        return { isValid: false, codeNormalized, reason: 'Linked promotion is no longer available' }
      }
      if (linkedPromo.status && linkedPromo.status !== 'ACTIVE') {
        return {
          isValid: false,
          codeNormalized,
          reason: `Linked promotion is ${String(linkedPromo.status).toLowerCase()}`,
        }
      }
      if (linkedPromo.validFrom && now < new Date(linkedPromo.validFrom)) {
        return { isValid: false, codeNormalized, reason: 'Linked promotion has not started yet' }
      }
      if (linkedPromo.validTo && now > new Date(linkedPromo.validTo)) {
        return { isValid: false, codeNormalized, reason: 'Linked promotion has expired' }
      }
    }

    if (input.channel || input.salesChannelId || input.salesChannelCode) {
      const channelCheck = this.evaluateCouponChannelEligibility(
        linkedPromo,
        {
          companyId: input.companyId,
          channel: input.channel ?? 'POS',
          salesChannelId: input.salesChannelId ?? null,
          salesChannelCode: input.salesChannelCode ?? null,
        }
      )
      if (!channelCheck.matched) {
        return {
          isValid: false,
          codeNormalized,
          reason: channelCheck.reasons[0] || 'Coupon is not valid for this sales channel',
        }
      }
    }

    return {
      isValid: true,
      couponId: String(coupon.id),
      campaignId: String(coupon.campaignId),
      promotionId: coupon.campaign ? String(coupon.campaign.promotionId) : undefined,
      promotionCode: linkedPromo?.code ?? undefined,
      promotionName: linkedPromo?.name ?? undefined,
      codeNormalized,
      remainingCapacity: available,
    }
  }

  private evaluateCouponChannelEligibility(
    promotion: any,
    params: {
      companyId: string
      channel: string
      salesChannelId?: string | null
      salesChannelCode?: string | null
    }
  ): { matched: boolean; reasons: string[] } {
    if (!promotion) return { matched: true, reasons: [] }
    const activeVersion = promotion.versions?.[0] ?? promotion
    const channels = activeVersion?.channels ?? []
    const salesChannelScopes = (activeVersion?.scopes ?? []).filter(
      (s: any) => s.scopeType === 'SALES_CHANNEL'
    )
    if (channels.length === 0 && salesChannelScopes.length === 0) {
      return { matched: true, reasons: [] }
    }
    return conditionEvaluatorService.evaluateScopesAndChannels(salesChannelScopes, channels, {
      companyId: params.companyId,
      branchId: '0',
      channel: params.channel as any,
      salesChannelId: params.salesChannelId ?? null,
      salesChannelCode: params.salesChannelCode ?? null,
      couponCodes: [],
      evaluatedAt: new Date().toISOString(),
      isSimulation: true,
      cartSubtotal: '0.0000',
      lines: [],
    })
  }

  async reserveCoupon(rawInput: z.infer<typeof ReserveCouponInputSchema>) {
    const input = ReserveCouponInputSchema.parse(rawInput)
    await authorizePromotionOperation({
      permission: 'promotions.coupon.reserve',
      employeeId: input.actorEmployeeId ?? null,
    })

    const validation = await this.validateCoupon({
      companyId: input.companyId,
      code: input.code,
      customerId: input.customerId,
      channel: input.channel,
    })
    if (!validation.isValid || !validation.couponId) {
      throw new Error(validation.reason ?? 'Coupon is not eligible for reservation')
    }

    const settings = await promotionSettingsService.getSettings(input.companyId)
    const expiresAt = new Date(
      Date.now() + settings.couponReservationTtlMinutes * 60_000
    )
    const cid = BigInt(input.companyId)
    const couponId = BigInt(validation.couponId)

    return prisma.$transaction(async (tx) => {
      const coupon = await tx.coupon.findFirst({ where: { id: couponId, companyId: cid } })
      if (!coupon) throw new Error('Coupon not found')

      const remaining =
        Number(coupon.maxRedemptions) -
        Number(coupon.currentRedemptions) -
        Number(coupon.reservedCount)
      if (remaining <= 0) {
        throw new Error('Coupon capacity exhausted or already reserved')
      }

      // Atomic conditional increment guard against concurrent reservations
      const updated = await tx.coupon.updateMany({
        where: {
          id: couponId,
          reservedCount: coupon.reservedCount,
          currentRedemptions: coupon.currentRedemptions,
        },
        data: {
          reservedCount: { increment: 1 },
          status:
            coupon.currentRedemptions === 0 && remaining === 1
              ? 'RESERVED'
              : coupon.status,
        },
      })

      if (updated.count === 0) {
        throw new Error('Concurrent coupon conflict detected — please retry')
      }

      const token = randomUUID()
      const resv = await tx.couponReservation.create({
        data: {
          companyId: cid,
          couponId,
          reservationToken: token,
          customerId: input.customerId ? BigInt(input.customerId) : null,
          salesOrderId: input.salesOrderId ? BigInt(input.salesOrderId) : null,
          salesInvoiceId: input.salesInvoiceId ? BigInt(input.salesInvoiceId) : null,
          channel: input.channel as any,
          status: 'ACTIVE',
          expiresAt,
        },
      })

      await stageEventInOutbox(
        {
          eventType: 'coupon.reserved',
          aggregateType: 'Coupon',
          aggregateId: couponId.toString(),
          payload: {
            couponId: couponId.toString(),
            reservationToken: token,
            expiresAt: expiresAt.toISOString(),
          },
        },
        tx as any
      )

      return {
        id: String(resv.id),
        couponId: couponId.toString(),
        reservationToken: token,
        expiresAt: expiresAt.toISOString(),
      }
    })
  }

  async redeemCoupon(
    rawInput: z.infer<typeof RedeemCouponInputSchema>,
    externalTx?: any
  ) {
    const input = RedeemCouponInputSchema.parse(rawInput)
    await authorizePromotionOperation({
      permission: 'promotions.coupon.redeem',
      branchId: input.branchId ?? null,
      employeeId: input.cashierEmployeeId ?? null,
    })

    const cid = BigInt(input.companyId)
    const codeNormalized = input.code.trim().toUpperCase()

    const runInTx = async (tx: any) => {
      // Idempotency replay protection
      const existingRedemption = await tx.couponRedemption.findFirst({
        where: { companyId: cid, idempotencyKey: input.idempotencyKey },
      })
      if (existingRedemption) {
        return existingRedemption
      }

      const coupon = await tx.coupon.findFirst({
        where: { companyId: cid, codeNormalized },
        include: {
          campaign: {
            include: {
              promotion: {
                include: {
                  versions: {
                    where: { isLocked: true },
                    orderBy: { versionNumber: 'desc' },
                    take: 1,
                    include: { channels: true, scopes: true },
                  },
                },
              },
            },
          },
        },
      })
      if (!coupon) throw new Error(`Coupon ${input.code} not found`)
      if (coupon.status === 'DISABLED' || coupon.status === 'CANCELLED') {
        throw new Error(`Coupon is ${coupon.status}`)
      }

      const channelCheck = this.evaluateCouponChannelEligibility(
        (coupon as any).campaign?.promotion,
        {
          companyId: input.companyId,
          channel: input.channel,
          salesChannelId: input.salesChannelId ?? null,
          salesChannelCode: input.salesChannelCode ?? null,
        }
      )
      if (!channelCheck.matched) {
        throw new Error(channelCheck.reasons[0] || 'Coupon is not valid for this sales channel')
      }

      let hasActiveReservation = false
      if (input.reservationToken) {
        const resv = await tx.couponReservation.findUnique({
          where: { reservationToken: input.reservationToken },
        })
        if (resv && resv.status === 'ACTIVE' && resv.couponId === coupon.id) {
          hasActiveReservation = true
          await tx.couponReservation.update({
            where: { id: resv.id },
            data: { status: 'CONSUMED', consumedAt: new Date() },
          })
        }
      }

      const effectiveUsed =
        Number(coupon.currentRedemptions) +
        (hasActiveReservation ? Math.max(0, Number(coupon.reservedCount) - 1) : Number(coupon.reservedCount))
      if (effectiveUsed >= Number(coupon.maxRedemptions)) {
        throw new Error('Coupon redemption limit reached')
      }

      const nextRedemptions = Number(coupon.currentRedemptions) + 1
      const nextStatus =
        nextRedemptions >= Number(coupon.maxRedemptions)
          ? 'REDEEMED'
          : 'PARTIALLY_REDEEMED'

      const updated = await tx.coupon.updateMany({
        where: {
          id: coupon.id,
          currentRedemptions: coupon.currentRedemptions,
          reservedCount: coupon.reservedCount,
        },
        data: {
          currentRedemptions: { increment: 1 },
          ...(hasActiveReservation && coupon.reservedCount > 0
            ? { reservedCount: { decrement: 1 } }
            : {}),
          status: nextStatus,
        },
      })

      if (updated.count === 0) {
        throw new Error('Concurrent coupon redemption conflict — please retry')
      }

      const redemption = await tx.couponRedemption.create({
        data: {
          companyId: cid,
          couponId: coupon.id,
          promotionId: BigInt(input.promotionId),
          customerId: input.customerId ? BigInt(input.customerId) : null,
          salesOrderId: input.salesOrderId ? BigInt(input.salesOrderId) : null,
          salesInvoiceId: input.salesInvoiceId ? BigInt(input.salesInvoiceId) : null,
          branchId: input.branchId ? BigInt(input.branchId) : null,
          posTerminalId: input.posTerminalId ?? null,
          cashierEmployeeId: input.cashierEmployeeId ? BigInt(input.cashierEmployeeId) : null,
          channel: input.channel as any,
          discountAmount: String(input.discountAmount),
          idempotencyKey: input.idempotencyKey,
        },
      })

      await stageEventInOutbox(
        {
          eventType: 'coupon.redeemed',
          aggregateType: 'Coupon',
          aggregateId: coupon.id.toString(),
          payload: {
            couponId: coupon.id.toString(),
            promotionId: input.promotionId,
            redemptionId: String(redemption.id),
            discountAmount: String(input.discountAmount),
          },
        },
        tx as any
      )

      return redemption
    }

    return externalTx ? runInTx(externalTx) : prisma.$transaction(runInTx)
  }

  async releaseCouponReservation(
    companyId: string,
    reservationToken: string,
    actorEmployeeId?: string | null
  ) {
    await authorizePromotionOperation({
      permission: 'promotions.coupon.release',
      employeeId: actorEmployeeId ?? null,
    })

    const cid = BigInt(companyId)
    return prisma.$transaction(async (tx) => {
      const resv = await tx.couponReservation.findUnique({
        where: { reservationToken },
      })
      if (!resv || resv.companyId !== cid) {
        throw new Error('Coupon reservation not found')
      }
      if (resv.status !== 'ACTIVE') return resv

      await tx.couponReservation.update({
        where: { id: resv.id },
        data: { status: 'RELEASED', releasedAt: new Date() },
      })

      const coupon = await tx.coupon.findFirst({ where: { id: resv.couponId } })
      if (coupon && coupon.reservedCount > 0) {
        await tx.coupon.updateMany({
          where: { id: coupon.id, reservedCount: coupon.reservedCount },
          data: {
            reservedCount: { decrement: 1 },
            status: coupon.currentRedemptions > 0 ? 'PARTIALLY_REDEEMED' : 'CREATED',
          },
        })
      }

      await stageEventInOutbox(
        {
          eventType: 'coupon.released',
          aggregateType: 'Coupon',
          aggregateId: resv.couponId.toString(),
          payload: { couponId: resv.couponId.toString(), reservationToken },
        },
        tx as any
      )

      return { released: true, reservationToken }
    })
  }

  async assignToCustomer(rawInput: z.infer<typeof AssignCouponInputSchema>) {
    const input = AssignCouponInputSchema.parse(rawInput)
    await authorizePromotionOperation({
      permission: 'promotions.coupon.assign',
      employeeId: input.actorEmployeeId ?? null,
    })

    const cid = BigInt(input.companyId)
    const couponId = BigInt(input.couponId)
    const customerId = BigInt(input.customerId)
    const actorId = input.actorEmployeeId ? BigInt(input.actorEmployeeId) : null

    return prisma.$transaction(async (tx) => {
      const coupon = await tx.coupon.findFirst({ where: { id: couponId, companyId: cid } })
      if (!coupon) throw new Error('Coupon not found')

      await tx.couponAssignment.upsert({
        where: { couponId_customerId: { couponId, customerId } },
        create: { couponId, customerId, assignedByEmployeeId: actorId, isActive: true },
        update: { isActive: true, assignedByEmployeeId: actorId },
      })

      const updated = await tx.coupon.update({
        where: { id: couponId },
        data: {
          assignedCustomerId: customerId,
          status: coupon.status === 'CREATED' ? 'ASSIGNED' : coupon.status,
        },
      })

      await stageEventInOutbox(
        {
          eventType: 'coupon.assigned',
          aggregateType: 'Coupon',
          aggregateId: couponId.toString(),
          payload: { couponId: couponId.toString(), customerId: customerId.toString() },
        },
        tx as any
      )

      return updated
    })
  }

  async disableCoupon(rawInput: z.infer<typeof DisableCouponInputSchema>) {
    const input = DisableCouponInputSchema.parse(rawInput)
    await authorizePromotionOperation({
      permission: 'promotions.coupon.disable',
      employeeId: input.actorEmployeeId ?? null,
    })

    const cid = BigInt(input.companyId)
    const couponId = BigInt(input.couponId)
    const actorId = input.actorEmployeeId ? BigInt(input.actorEmployeeId) : null

    return prisma.$transaction(async (tx) => {
      const updated = await tx.coupon.update({
        where: { id: couponId },
        data: {
          status: 'DISABLED',
          disabledReason: input.reason,
          disabledByEmployeeId: actorId,
          disabledAt: new Date(),
        },
      })

      await promotionAuditService.recordAudit(
        {
          companyId: cid,
          entityType: 'COUPON',
          entityId: couponId.toString(),
          action: 'COUPON_DISABLED',
          actorEmployeeId: actorId,
          reason: input.reason,
        },
        tx
      )

      return updated
    })
  }
}

export const couponLifecycleService = new CouponLifecycleService()
