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
  .validator(z.object({ companyId: z.string().default('1') }))
  .handler(async ({ data }) => {
    return serializeBigInts(await couponCampaignService.listCampaigns(data.companyId))
  })

export const createCouponCampaignServerFn = createServerFn({ method: 'POST' })
  .validator(CreateCouponCampaignInputSchema)
  .handler(async ({ data }) => {
    return serializeBigInts(await couponCampaignService.createCampaign(data))
  })

export const generateBulkCouponsServerFn = createServerFn({ method: 'POST' })
  .validator(GenerateCouponsInputSchema)
  .handler(async ({ data }) => {
    return serializeBigInts(await couponCampaignService.generateBulkCodes(data))
  })

export const listCouponsServerFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      companyId: z.string().default('1'),
      search: z.string().optional(),
      status: z.string().optional(),
    })
  )
  .handler(async ({ data }) => {
    return serializeBigInts(
      await couponLifecycleService.listCoupons(data.companyId, data.search, data.status)
    )
  })

export const getCouponDetailServerFn = createServerFn({ method: 'GET' })
  .validator(z.object({ companyId: z.string().default('1'), couponId: z.string().min(1) }))
  .handler(async ({ data }) => {
    return serializeBigInts(
      await couponLifecycleService.getCouponDetail(data.companyId, data.couponId)
    )
  })

export const validateCouponServerFn = createServerFn({ method: 'POST' })
  .validator(ValidateCouponInputSchema)
  .handler(async ({ data }) => {
    return serializeBigInts(await couponLifecycleService.validateCoupon(data))
  })

export const reserveCouponServerFn = createServerFn({ method: 'POST' })
  .validator(ReserveCouponInputSchema)
  .handler(async ({ data }) => {
    return serializeBigInts(await couponLifecycleService.reserveCoupon(data))
  })

export const redeemCouponServerFn = createServerFn({ method: 'POST' })
  .validator(RedeemCouponInputSchema)
  .handler(async ({ data }) => {
    return serializeBigInts(await couponLifecycleService.redeemCoupon(data))
  })

export const releaseCouponReservationServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      companyId: z.string().default('1'),
      reservationToken: z.string().min(1),
      actorEmployeeId: z.string().optional().nullable(),
    })
  )
  .handler(async ({ data }) => {
    return serializeBigInts(
      await couponLifecycleService.releaseCouponReservation(
        data.companyId,
        data.reservationToken,
        data.actorEmployeeId
      )
    )
  })

export const assignCouponCustomerServerFn = createServerFn({ method: 'POST' })
  .validator(AssignCouponInputSchema)
  .handler(async ({ data }) => {
    return serializeBigInts(await couponLifecycleService.assignToCustomer(data))
  })

export const disableCouponServerFn = createServerFn({ method: 'POST' })
  .validator(DisableCouponInputSchema)
  .handler(async ({ data }) => {
    return serializeBigInts(await couponLifecycleService.disableCoupon(data))
  })

