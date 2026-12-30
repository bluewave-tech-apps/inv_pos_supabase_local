/**
 * Validation schemas: Sales Channel Types, Channels Core, Settings, Order Rules, Approvals & Audit Logs
 * Synchronized 1:1 with specs/015-sales-channels-management/contracts/sales-channels-core.contract.ts
 */

import { z } from 'zod'

export const SalesChannelStatusSchema = z.enum([
  'DRAFT',
  'ACTIVE',
  'INACTIVE',
  'SUSPENDED',
  'ARCHIVED',
])

export const SalesChannelReservationPolicySchema = z.enum([
  'RESERVE_ON_CHECKOUT',
  'RESERVE_ON_CONFIRMATION',
  'MANUAL_RESERVATION',
  'NONE',
])

export const SalesChannelShipmentTriggerStageSchema = z.enum([
  'MANUAL',
  'ON_ORDER_CONFIRMATION',
  'ON_PAYMENT_CAPTURED',
  'ON_PACKING_COMPLETED',
  'ON_INVOICE_POSTED',
])

export const PromotionChannelMapSchema = z.enum([
  'POS',
  'ONLINE_STORE',
  'MOBILE_APP',
  'DIRECT_SALES',
  'B2B_WHOLESALE',
  'ALL',
])

export const CreateSalesChannelTypeContractSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .regex(/^[A-Z0-9_-]+$/, 'Channel type code must be uppercase alphanumeric with _ or -'),
  name: z.string().trim().min(2).max(100),
  nameAr: z.string().trim().max(100).optional().nullable(),
  description: z.string().max(1000).optional().nullable(),
  defaultIsInternal: z.boolean().default(true),
  promotionChannelMap: PromotionChannelMapSchema.optional().nullable(),
})

export const UpdateSalesChannelTypeContractSchema = z.object({
  channelTypeId: z.string().uuid(),
  name: z.string().trim().min(2).max(100).optional(),
  nameAr: z.string().trim().max(100).optional().nullable(),
  description: z.string().max(1000).optional().nullable(),
  defaultIsInternal: z.boolean().optional(),
  promotionChannelMap: PromotionChannelMapSchema.optional().nullable(),
})

export const CreateSalesChannelContractSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(50)
    .regex(/^[A-Z0-9_-]+$/, 'Channel code must be uppercase alphanumeric with _ or -'),
  name: z.string().trim().min(2).max(150),
  nameAr: z.string().trim().max(150).optional().nullable(),
  channelTypeCode: z.string().trim().min(2).max(40),
  description: z.string().max(2000).optional().nullable(),
  status: SalesChannelStatusSchema.default('DRAFT'),
  isInternal: z.boolean().optional(),
  defaultCurrencyId: z.number().int().positive(),
  defaultPriceListId: z.string().trim().min(1).optional().nullable(),
})

export const UpdateSalesChannelContractSchema = z.object({
  channelId: z.string().uuid(),
  name: z.string().trim().min(2).max(150).optional(),
  nameAr: z.string().trim().max(150).optional().nullable(),
  description: z.string().max(2000).optional().nullable(),
  isInternal: z.boolean().optional(),
  defaultCurrencyId: z.number().int().positive().optional(),
})

export const ChannelLifecycleActionContractSchema = z.object({
  channelId: z.string().uuid(),
  reason: z.string().trim().min(3).max(500).optional(),
})

export const UpsertSalesChannelSettingsContractSchema = z
  .object({
    channelId: z.string().uuid(),
    allowGuestCheckout: z.boolean().default(false),
    requireCustomer: z.boolean().default(true),
    allowDiscount: z.boolean().default(true),
    allowReturns: z.boolean().default(true),
    allowBackorders: z.boolean().default(false),
    minimumOrderAmount: z.string().regex(/^\d+(\.\d{1,4})?$/).optional().nullable(),
    maximumOrderAmount: z.string().regex(/^\d+(\.\d{1,4})?$/).optional().nullable(),
  })
  .refine((v) => !(v.allowGuestCheckout && v.requireCustomer), {
    message: 'allowGuestCheckout and requireCustomer cannot both be true',
    path: ['allowGuestCheckout'],
  })
  .refine(
    (v) => {
      if (!v.minimumOrderAmount || !v.maximumOrderAmount) return true
      return Number(v.minimumOrderAmount) <= Number(v.maximumOrderAmount)
    },
    {
      message: 'minimumOrderAmount must be less than or equal to maximumOrderAmount',
      path: ['minimumOrderAmount'],
    }
  )

export const UpsertSalesChannelOrderSettingsContractSchema = z.object({
  channelId: z.string().uuid(),
  requirePaymentBeforeConfirmation: z.boolean().default(false),
  reservationPolicy: SalesChannelReservationPolicySchema.default('RESERVE_ON_CONFIRMATION'),
  reservationExpiryMinutes: z.number().int().min(1).max(43200).default(30),
  allowPartialFulfillment: z.boolean().default(true),
  allowOrderCancellation: z.boolean().default(true),
  autoConfirmOrders: z.boolean().default(false),
  shipmentTriggerStage: SalesChannelShipmentTriggerStageSchema.default('ON_ORDER_CONFIRMATION'),
})

export const ListSalesChannelsQueryContractSchema = z.object({
  search: z.string().trim().max(120).optional(),
  channelTypeCode: z.string().trim().max(40).optional(),
  status: SalesChannelStatusSchema.optional(),
  isInternal: z.boolean().optional(),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(20),
})

export const SalesChannelApprovalOperationTypeSchema = z.enum([
  'ACTIVATE_CHANNEL',
  'SUSPEND_CHANNEL',
  'BULK_PUBLISH_LISTINGS',
  'ALLOCATION_OVERRIDE',
])

export const SalesChannelApprovalStatusSchema = z.enum([
  'PENDING',
  'APPROVED',
  'REJECTED',
  'EXPIRED',
  'CANCELLED',
])

export const RequestChannelApprovalContractSchema = z.object({
  channelId: z.string().uuid(),
  operationType: SalesChannelApprovalOperationTypeSchema,
  referenceEntityType: z.string().trim().min(1).max(60),
  referenceEntityId: z.string().trim().min(1).max(100),
  branchId: z.string().optional().nullable(),
  warehouseId: z.string().optional().nullable(),
  requestedPayload: z.record(z.unknown()),
  reason: z.string().trim().min(3).max(500),
})

export const DecideChannelApprovalContractSchema = z.object({
  approvalRequestId: z.string().uuid(),
  decision: z.enum(['APPROVED', 'REJECTED']),
  decisionNotes: z.string().trim().max(500).optional().nullable(),
})

export const ListChannelApprovalRequestsQueryContractSchema = z.object({
  channelId: z.string().uuid().optional(),
  status: SalesChannelApprovalStatusSchema.optional(),
  operationType: SalesChannelApprovalOperationTypeSchema.optional(),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(25),
})

export const ListChannelAuditLogsQueryContractSchema = z.object({
  channelId: z.string().uuid().optional(),
  entityType: z.string().trim().max(60).optional(),
  action: z.string().trim().max(60).optional(),
  actorEmployeeId: z.string().optional(),
  fromDate: z.string().datetime().optional(),
  toDate: z.string().datetime().optional(),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(25),
})

export type CreateSalesChannelTypeInput = z.infer<typeof CreateSalesChannelTypeContractSchema>
export type UpdateSalesChannelTypeInput = z.infer<typeof UpdateSalesChannelTypeContractSchema>
export type CreateSalesChannelInput = z.infer<typeof CreateSalesChannelContractSchema>
export type UpdateSalesChannelInput = z.infer<typeof UpdateSalesChannelContractSchema>
export type ChannelLifecycleActionInput = z.infer<typeof ChannelLifecycleActionContractSchema>
export type UpsertSalesChannelSettingsInput = z.infer<typeof UpsertSalesChannelSettingsContractSchema>
export type UpsertSalesChannelOrderSettingsInput = z.infer<
  typeof UpsertSalesChannelOrderSettingsContractSchema
>
export type ListSalesChannelsQueryInput = z.infer<typeof ListSalesChannelsQueryContractSchema>
export type RequestChannelApprovalInput = z.infer<typeof RequestChannelApprovalContractSchema>
export type DecideChannelApprovalInput = z.infer<typeof DecideChannelApprovalContractSchema>
export type ListChannelApprovalRequestsQueryInput = z.infer<
  typeof ListChannelApprovalRequestsQueryContractSchema
>
export type ListChannelAuditLogsQueryInput = z.infer<typeof ListChannelAuditLogsQueryContractSchema>

