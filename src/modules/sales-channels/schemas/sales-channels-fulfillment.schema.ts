/**
 * Validation schemas: Fulfillment Locations, Inventory Policies, Soft Allocations,
 * Canonical Payment Methods (Q2 Option A), and Customer Addresses (Q3 Option A)
 * Synchronized 1:1 with specs/015-sales-channels-management/contracts/sales-channels-fulfillment-inventory.contract.ts
 */

import { z } from 'zod'

export const SalesChannelInventoryPolicyTypeSchema = z.enum([
  'SHARED',
  'ALLOCATED',
  'PRIORITY_BASED',
])

export const AssignFulfillmentLocationContractSchema = z.object({
  channelId: z.string().uuid(),
  branchId: z.string().min(1),
  warehouseId: z.string().min(1),
  priority: z.number().int().min(1).max(1000).default(100),
  isDefault: z.boolean().default(false),
  isActive: z.boolean().default(true),
})

export const UpdateFulfillmentLocationContractSchema = z.object({
  channelId: z.string().uuid(),
  locationId: z.string().uuid(),
  priority: z.number().int().min(1).max(1000).optional(),
  isDefault: z.boolean().optional(),
  isActive: z.boolean().optional(),
})

export const UpdateChannelInventoryPolicyContractSchema = z.object({
  channelId: z.string().uuid(),
  inventoryPolicy: SalesChannelInventoryPolicyTypeSchema.default('SHARED'),
  safetyStock: z.string().regex(/^\d+(\.\d{1,4})?$/).default('0'),
  bufferQuantity: z.string().regex(/^\d+(\.\d{1,4})?$/).default('0'),
  maxSellableQuantity: z.string().regex(/^\d+(\.\d{1,4})?$/).optional().nullable(),
  /** Negative stock is unconditionally forbidden across all sales channels. */
  allowNegativeStock: z.literal(false).default(false),
})

export const UpsertChannelAllocationContractSchema = z.object({
  channelId: z.string().uuid(),
  warehouseId: z.string().min(1),
  productVariantId: z.string().min(1),
  allocatedQuantity: z.string().regex(/^\d+(\.\d{1,4})?$/),
  priority: z.number().int().min(1).max(1000).default(100),
  isActive: z.boolean().default(true),
})

export const ChannelAvailabilityQueryContractSchema = z.object({
  channelId: z.string().uuid(),
  productVariantIds: z.array(z.string().min(1)).min(1).max(200),
  warehouseId: z.string().optional(),
  uomId: z.string().optional(),
})

export const ChannelAvailabilityItemDtoSchema = z.object({
  productVariantId: z.string(),
  inventoryTracked: z.boolean(),
  centralOnHand: z.string(),
  centralReserved: z.string(),
  channelAllocatedCap: z.string().nullable(),
  effectiveSafetyAndBuffer: z.string(),
  sellableQuantity: z.string(),
  warehouseBreakdown: z.array(
    z.object({
      warehouseId: z.string(),
      warehouseCode: z.string(),
      priority: z.number().int(),
      onHand: z.string(),
      reserved: z.string(),
      sellable: z.string(),
    })
  ),
})

export const ConfigureChannelPaymentMethodsContractSchema = z.object({
  channelId: z.string().uuid(),
  methods: z
    .array(
      z.object({
        paymentMethodId: z.string().uuid(),
        isActive: z.boolean().default(true),
        priority: z.number().int().min(1).max(1000).default(100),
      })
    )
    .min(1),
})

export const CreatePaymentMethodCatalogContractSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(50)
    .regex(/^[A-Z0-9_-]+$/, 'Payment method code must be uppercase alphanumeric with _ or -'),
  name: z.string().trim().min(2).max(100),
  nameAr: z.string().trim().max(100).optional().nullable(),
  legacyEnumValue: z
    .enum([
      'CASH',
      'CARD',
      'BANK_TRANSFER',
      'MOBILE_WALLET',
      'STORE_CREDIT',
      'GIFT_CARD',
      'OTHER',
    ])
    .default('OTHER'),
  requiresReference: z.boolean().default(false),
  supportsRefund: z.boolean().default(true),
  isActive: z.boolean().default(true),
})

export const UpdatePaymentMethodCatalogContractSchema = z.object({
  paymentMethodId: z.string().uuid(),
  name: z.string().trim().min(2).max(100).optional(),
  nameAr: z.string().trim().max(100).optional().nullable(),
  legacyEnumValue: z
    .enum([
      'CASH',
      'CARD',
      'BANK_TRANSFER',
      'MOBILE_WALLET',
      'STORE_CREDIT',
      'GIFT_CARD',
      'OTHER',
    ])
    .optional(),
  requiresReference: z.boolean().optional(),
  supportsRefund: z.boolean().optional(),
  isActive: z.boolean().optional(),
})

export const UpsertCustomerAddressContractSchema = z.object({
  customerId: z.string().min(1),
  addressTypeId: z.number().int().positive(),
  label: z.string().trim().max(80).optional().nullable(),
  isDefaultShipping: z.boolean().default(false),
  isDefaultBilling: z.boolean().default(false),
  countryId: z.number().int().positive(),
  regionId: z.string().optional().nullable(),
  cityName: z.string().trim().min(1).max(100),
  district: z.string().trim().max(100).optional().nullable(),
  street: z.string().trim().min(1).max(200),
  postalCode: z.string().trim().max(20).optional().nullable(),
})

export type AssignFulfillmentLocationInput = z.infer<typeof AssignFulfillmentLocationContractSchema>
export type UpdateFulfillmentLocationInput = z.infer<typeof UpdateFulfillmentLocationContractSchema>
export type UpdateChannelInventoryPolicyInput = z.infer<
  typeof UpdateChannelInventoryPolicyContractSchema
>
export type UpsertChannelAllocationInput = z.infer<typeof UpsertChannelAllocationContractSchema>
export type ChannelAvailabilityQueryInput = z.infer<typeof ChannelAvailabilityQueryContractSchema>
export type ConfigureChannelPaymentMethodsInput = z.infer<
  typeof ConfigureChannelPaymentMethodsContractSchema
>
export type CreatePaymentMethodCatalogInput = z.infer<
  typeof CreatePaymentMethodCatalogContractSchema
>
export type UpdatePaymentMethodCatalogInput = z.infer<
  typeof UpdatePaymentMethodCatalogContractSchema
>
export type UpsertCustomerAddressInput = z.infer<typeof UpsertCustomerAddressContractSchema>

