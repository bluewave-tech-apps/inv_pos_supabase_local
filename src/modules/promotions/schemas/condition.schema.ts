import { z } from 'zod'

export const LogicalOperatorZod = z.enum(['AND', 'OR'])

export const PromotionConditionTypeZod = z.enum([
  'PRODUCT',
  'VARIANT',
  'CATEGORY',
  'BRAND',
  'CART_SUBTOTAL',
  'MIN_QUANTITY',
  'CUSTOMER',
  'CUSTOMER_GROUP',
  'BRANCH',
  'CHANNEL',
  'DAY_TIME',
  'PRICE_LIST',
])

export const ConditionOperatorZod = z.enum([
  'EQUALS',
  'NOT_EQUALS',
  'IN',
  'NOT_IN',
  'GREATER_THAN',
  'GREATER_THAN_OR_EQUAL',
  'LESS_THAN',
  'LESS_THAN_OR_EQUAL',
  'BETWEEN',
])

export const ConditionItemInputSchema = z.object({
  conditionType: PromotionConditionTypeZod,
  operator: ConditionOperatorZod,
  productId: z.string().optional().nullable(),
  variantId: z.string().optional().nullable(),
  inventoryItemId: z.string().optional().nullable(),
  categoryId: z.string().optional().nullable(),
  brandId: z.string().optional().nullable(),
  priceListId: z.string().optional().nullable(),
  numericValue: z.coerce.number().optional().nullable(),
  numericMaxValue: z.coerce.number().optional().nullable(),
  stringValue: z.string().max(255).optional().nullable(),
  jsonValues: z.array(z.union([z.string(), z.number()])).optional().nullable(),
  minQuantity: z.coerce.number().optional().nullable(),
  minAmount: z.coerce.number().optional().nullable(),
  isNegated: z.boolean().default(false),
  sortOrder: z.number().int().default(0),
})

export interface ConditionGroupInput {
  logicalOperator: 'AND' | 'OR'
  sortOrder?: number
  conditions: z.infer<typeof ConditionItemInputSchema>[]
  childGroups?: ConditionGroupInput[]
}

export const ConditionGroupInputSchema: z.ZodType<ConditionGroupInput, z.ZodTypeDef, any> = z.lazy(
  () =>
    z.object({
      logicalOperator: LogicalOperatorZod.default('AND'),
      sortOrder: z.number().int().default(0),
      conditions: z.array(ConditionItemInputSchema).default([]),
      childGroups: z.array(ConditionGroupInputSchema).default([]),
    })
)

export const PromotionScopeTypeZod = z.enum([
  'ALL_BRANCHES',
  'BRANCH',
  'STORE',
  'WAREHOUSE',
  'POS_TERMINAL',
  'CUSTOMER_GROUP',
  'CUSTOMER',
  'PRICE_LIST',
])

export const PromotionChannelTypeZod = z.enum([
  'POS',
  'ONLINE_STORE',
  'MOBILE_APP',
  'DIRECT_SALES',
  'B2B_WHOLESALE',
  'ALL',
])

export const PromotionScopeInputSchema = z.object({
  scopeType: PromotionScopeTypeZod,
  branchId: z.string().optional().nullable(),
  storeId: z.string().optional().nullable(),
  warehouseId: z.string().optional().nullable(),
  posTerminalId: z.string().optional().nullable(),
  customerGroupId: z.string().optional().nullable(),
  customerId: z.string().optional().nullable(),
  priceListId: z.string().optional().nullable(),
  isExcluded: z.boolean().default(false),
})

export const PromotionChannelInputSchema = z.object({
  channel: PromotionChannelTypeZod,
  isAllowed: z.boolean().default(true),
})

export const PromotionScheduleInputSchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6).optional().nullable(),
  startTimeLocal: z
    .string()
    .regex(/^\d{2}:\d{2}(:\d{2})?$/, 'Expected HH:MM or HH:MM:SS')
    .optional()
    .nullable(),
  endTimeLocal: z
    .string()
    .regex(/^\d{2}:\d{2}(:\d{2})?$/, 'Expected HH:MM or HH:MM:SS')
    .optional()
    .nullable(),
  isRecurring: z.boolean().default(true),
  specificDate: z.string().optional().nullable(),
})
