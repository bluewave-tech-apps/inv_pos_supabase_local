import { z } from 'zod'

export const PromotionCartLineSchema = z.object({
  lineId: z.string().min(1),
  inventoryItemId: z.string().min(1),
  productId: z.string().optional().nullable(),
  variantId: z.string().optional().nullable(),
  categoryId: z.string().optional().nullable(),
  brandId: z.string().optional().nullable(),
  quantity: z.union([z.string(), z.number()]),
  unitPrice: z.union([z.string(), z.number()]).optional(),
  lineSubtotal: z.union([z.string(), z.number()]).optional(),
})

export const PromotionCalculationRequestSchema = z.object({
  companyId: z.string().default('1'),
  branchId: z.string().min(1),
  storeId: z.string().optional().nullable(),
  warehouseId: z.string().optional().nullable(),
  posTerminalId: z.string().optional().nullable(),
  channel: z
    .enum(['POS', 'ONLINE_STORE', 'MOBILE_APP', 'DIRECT_SALES', 'B2B_WHOLESALE', 'ALL'])
    .default('POS'),
  salesChannelId: z.string().uuid().optional().nullable(),
  salesChannelCode: z.string().optional().nullable(),
  customerId: z.string().optional().nullable(),
  customerGroupId: z.string().optional().nullable(),
  priceListId: z.string().optional().nullable(),
  couponCodes: z.array(z.string()).default([]),
  promotionCodes: z.array(z.string()).default([]),
  targetPromotionIds: z.array(z.string().min(1)).default([]),
  evaluatedAt: z.string().optional(),
  isSimulation: z.boolean().default(false),
  lines: z.array(PromotionCartLineSchema).min(1),
})

export type PromotionCalculationRequest = z.infer<typeof PromotionCalculationRequestSchema>
