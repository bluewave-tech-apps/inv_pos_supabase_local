import { z } from 'zod'

export const CouponCampaignTypeZod = z.enum([
  'SINGLE_SHARED_CODE',
  'UNIQUE_BULK_CODES',
  'CUSTOMER_SPECIFIC',
  'POS_INSTANT_COUPON',
])

export const CouponStatusZod = z.enum([
  'CREATED',
  'ASSIGNED',
  'RESERVED',
  'REDEEMED',
  'PARTIALLY_REDEEMED',
  'EXPIRED',
  'CANCELLED',
  'DISABLED',
])

export const CouponValidityFilterZod = z.enum(['ALL', 'ACTIVE', 'EXPIRED', 'UPCOMING'])

export const CouponUsageFilterZod = z.enum([
  'ALL',
  'UNUSED',
  'PARTIALLY_USED',
  'EXHAUSTED',
  'RESERVED',
])

export const ListCouponsInputSchema = z.object({
  companyId: z.string().optional().default('1'),
  search: z.string().trim().max(64).optional(),
  status: CouponStatusZod.optional(),
  campaignId: z.string().trim().min(1).optional(),
  validity: CouponValidityFilterZod.optional().default('ALL'),
  usage: CouponUsageFilterZod.optional().default('ALL'),
  page: z.coerce.number().int().min(1).optional().default(1),
  pageSize: z.coerce.number().int().min(1).max(100).optional().default(25),
})

export type CouponValidityFilter = z.infer<typeof CouponValidityFilterZod>
export type CouponUsageFilter = z.infer<typeof CouponUsageFilterZod>
export type ListCouponsInput = z.infer<typeof ListCouponsInputSchema>

export const CreateCouponCampaignInputSchema = z
  .object({
    companyId: z.string().default('1'),
    promotionId: z.string().min(1),
    name: z.string().trim().min(2).max(200),
    campaignType: CouponCampaignTypeZod,
    codePrefix: z
      .string()
      .trim()
      .max(20)
      .regex(/^[A-Za-z0-9_-]*$/)
      .optional()
      .nullable(),
    codeLength: z.number().int().min(4).max(32).default(10),
    maxUsesPerCoupon: z.number().int().min(1).default(1),
    maxUsesPerCustomer: z.number().int().min(1).default(1),
    validFrom: z.string().min(1),
    validTo: z.string().min(1),
    isPrivate: z.boolean().default(false),
    actorEmployeeId: z.string().optional().nullable(),
  })
  .refine((d) => new Date(d.validTo).getTime() > new Date(d.validFrom).getTime(), {
    message: 'validTo must be after validFrom',
    path: ['validTo'],
  })

export const GenerateCouponsInputSchema = z.object({
  companyId: z.string().default('1'),
  campaignId: z.string().min(1),
  count: z.number().int().min(1).max(10000),
  explicitCodes: z.array(z.string().trim().min(3).max(64)).optional(),
  actorEmployeeId: z.string().optional().nullable(),
})

export const ValidateCouponInputSchema = z.object({
  companyId: z.string().default('1'),
  code: z.string().trim().min(1).max(64),
  customerId: z.string().optional().nullable(),
  channel: z.string().optional().nullable(),
  salesChannelId: z.string().optional().nullable(),
  salesChannelCode: z.string().optional().nullable(),
  rateLimitKey: z.string().optional().nullable(),
})

export const ReserveCouponInputSchema = z.object({
  companyId: z.string().default('1'),
  code: z.string().trim().min(1).max(64),
  customerId: z.string().optional().nullable(),
  salesOrderId: z.string().optional().nullable(),
  salesInvoiceId: z.string().optional().nullable(),
  channel: z
    .enum(['POS', 'ONLINE_STORE', 'MOBILE_APP', 'DIRECT_SALES', 'B2B_WHOLESALE', 'ALL'])
    .default('POS'),
  actorEmployeeId: z.string().optional().nullable(),
})

export const RedeemCouponInputSchema = z.object({
  companyId: z.string().default('1'),
  code: z.string().trim().min(1).max(64),
  promotionId: z.string().min(1),
  customerId: z.string().optional().nullable(),
  salesOrderId: z.string().optional().nullable(),
  salesInvoiceId: z.string().optional().nullable(),
  branchId: z.string().optional().nullable(),
  posTerminalId: z.string().optional().nullable(),
  cashierEmployeeId: z.string().optional().nullable(),
  channel: z
    .enum(['POS', 'ONLINE_STORE', 'MOBILE_APP', 'DIRECT_SALES', 'B2B_WHOLESALE', 'ALL'])
    .default('POS'),
  salesChannelId: z.string().optional().nullable(),
  salesChannelCode: z.string().optional().nullable(),
  discountAmount: z.string().or(z.number()),
  reservationToken: z.string().optional().nullable(),
  idempotencyKey: z.string().min(4).max(128),
})

export const AssignCouponInputSchema = z.object({
  companyId: z.string().default('1'),
  couponId: z.string().min(1),
  customerId: z.string().min(1),
  actorEmployeeId: z.string().optional().nullable(),
})

export const DisableCouponInputSchema = z.object({
  companyId: z.string().default('1'),
  couponId: z.string().min(1),
  reason: z.string().trim().min(3).max(500),
  actorEmployeeId: z.string().optional().nullable(),
})

