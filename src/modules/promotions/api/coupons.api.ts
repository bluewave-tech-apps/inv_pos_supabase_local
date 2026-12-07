import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import {
  AssignCouponInputSchema,
  CreateCouponCampaignInputSchema,
  DisableCouponInputSchema,
  GenerateCouponsInputSchema,
  RedeemCouponInputSchema,
  ReserveCouponInputSchema,
  ValidateCouponInputSchema,
} from '../schemas/coupon.schema'
import { couponCampaignService } from '../services/coupon-campaign.service'
import { couponLifecycleService } from '../services/coupon-lifecycle.service'
import { serializeBigInts } from '../utils/api-response'

export const listCouponCampaignsServerFn = createServerFn({ method: 'GET' })
  .validator(z.object({ companyId: z.string().optional().default('1') }))
  .handler(async () => {
    const { requireAuthenticatedContext } = await import(
      '@/modules/auth/services/request-guard.server'
    )
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['promotions.coupon_campaign.view', 'promotions.coupon.view'],
    })
    return serializeBigInts(await couponCampaignService.listCampaigns(ctx.companyId.toString()))
  })

export const createCouponCampaignServerFn = createServerFn({ method: 'POST' })
  .validator(CreateCouponCampaignInputSchema)
  .handler(async ({ data }) => {
    const { requireAuthenticatedContext } = await import(
      '@/modules/auth/services/request-guard.server'
    )
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'promotions.coupon_campaign.create',
    })
    return serializeBigInts(
      await couponCampaignService.createCampaign({
        ...data,
        companyId: ctx.companyId.toString(),
        actorEmployeeId: ctx.employeeId.toString(),
      })
    )
  })

export const generateBulkCouponsServerFn = createServerFn({ method: 'POST' })
  .validator(GenerateCouponsInputSchema)
  .handler(async ({ data }) => {
    const { requireAuthenticatedContext } = await import(
      '@/modules/auth/services/request-guard.server'
    )
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'promotions.coupon.generate',
    })
    return serializeBigInts(
      await couponCampaignService.generateBulkCodes({
        ...data,
        companyId: ctx.companyId.toString(),
      })
    )
  })

export const listCouponsServerFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      companyId: z.string().optional().default('1'),
      search: z.string().optional(),
      status: z.string().optional(),
    })
  )
  .handler(async ({ data }) => {
    const { requireAuthenticatedContext } = await import(
      '@/modules/auth/services/request-guard.server'
    )
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'promotions.coupon.view',
    })
    return serializeBigInts(
      await couponLifecycleService.listCoupons(ctx.companyId.toString(), data.search, data.status)
    )
  })

export const getCouponDetailServerFn = createServerFn({ method: 'GET' })
  .validator(z.object({ companyId: z.string().optional().default('1'), couponId: z.string().min(1) }))
  .handler(async ({ data }) => {
    const { requireAuthenticatedContext } = await import(
      '@/modules/auth/services/request-guard.server'
    )
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'promotions.coupon.view',
    })
    return serializeBigInts(
      await couponLifecycleService.getCouponDetail(ctx.companyId.toString(), data.couponId)
    )
  })

export const validateCouponServerFn = createServerFn({ method: 'POST' })
  .validator(ValidateCouponInputSchema)
  .handler(async ({ data }) => {
    const { requireAuthenticatedContext } = await import(
      '@/modules/auth/services/request-guard.server'
    )
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['promotions.coupon.validate', 'promotions.pos.apply', 'pos.sale.create'],
    })
    return serializeBigInts(
      await couponLifecycleService.validateCoupon({
        ...data,
        companyId: ctx.companyId.toString(),
      })
    )
  })

export const reserveCouponServerFn = createServerFn({ method: 'POST' })
  .validator(ReserveCouponInputSchema)
  .handler(async ({ data }) => {
    const { requireAuthenticatedContext } = await import(
      '@/modules/auth/services/request-guard.server'
    )
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['promotions.coupon.reserve', 'promotions.pos.apply', 'pos.sale.create'],
    })
    return serializeBigInts(
      await couponLifecycleService.reserveCoupon({
        ...data,
        companyId: ctx.companyId.toString(),
      })
    )
  })

export const redeemCouponServerFn = createServerFn({ method: 'POST' })
  .validator(RedeemCouponInputSchema)
  .handler(async ({ data }) => {
    const { requireAuthenticatedContext } = await import(
      '@/modules/auth/services/request-guard.server'
    )
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['promotions.coupon.redeem', 'promotions.pos.apply', 'pos.sale.create'],
    })
    return serializeBigInts(
      await couponLifecycleService.redeemCoupon({
        ...data,
        companyId: ctx.companyId.toString(),
      })
    )
  })

export const releaseCouponReservationServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      companyId: z.string().optional().default('1'),
      reservationToken: z.string().min(1),
      actorEmployeeId: z.string().optional().nullable(),
    })
  )
  .handler(async ({ data }) => {
    const { requireAuthenticatedContext } = await import(
      '@/modules/auth/services/request-guard.server'
    )
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['promotions.coupon.release', 'promotions.pos.apply', 'pos.sale.create'],
    })
    return serializeBigInts(
      await couponLifecycleService.releaseCouponReservation(
        ctx.companyId.toString(),
        data.reservationToken,
        ctx.employeeId.toString()
      )
    )
  })

export const assignCouponCustomerServerFn = createServerFn({ method: 'POST' })
  .validator(AssignCouponInputSchema)
  .handler(async ({ data }) => {
    const { requireAuthenticatedContext } = await import(
      '@/modules/auth/services/request-guard.server'
    )
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'promotions.coupon.assign',
    })
    return serializeBigInts(
      await couponLifecycleService.assignToCustomer({
        ...data,
        companyId: ctx.companyId.toString(),
        actorEmployeeId: ctx.employeeId.toString(),
      })
    )
  })

export const disableCouponServerFn = createServerFn({ method: 'POST' })
  .validator(DisableCouponInputSchema)
  .handler(async ({ data }) => {
    const { requireAuthenticatedContext } = await import(
      '@/modules/auth/services/request-guard.server'
    )
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'promotions.coupon.disable',
    })
    return serializeBigInts(
      await couponLifecycleService.disableCoupon({
        ...data,
        companyId: ctx.companyId.toString(),
        actorEmployeeId: ctx.employeeId.toString(),
      })
    )
  })

