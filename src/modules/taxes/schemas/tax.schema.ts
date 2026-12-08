import { z } from 'zod'

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/
const decimalStringRegex = /^-?\d+(\.\d{1,6})?$/
const nonNegativeDecimalRegex = /^\d+(\.\d{1,6})?$/

const IsoDateSchema = z
  .string()
  .regex(isoDateRegex, 'Date must be in YYYY-MM-DD format')

const NonNegativeDecimalString = z
  .string()
  .regex(nonNegativeDecimalRegex, 'Must be a valid non-negative decimal string')

const DecimalString = z
  .string()
  .regex(decimalStringRegex, 'Must be a valid decimal string')

const IdString = z.string().min(1)

export const TaxCalculationMethodSchema = z.enum(['PERCENTAGE', 'FIXED'])
export const TaxAssignmentModeSchema = z.enum(['INHERIT', 'OVERRIDE'])
export const TaxPricingModeSchema = z.enum(['EXCLUSIVE', 'INCLUSIVE'])
export const TaxRoundingMethodSchema = z.enum(['HALF_UP', 'HALF_EVEN', 'UP', 'DOWN'])
export const TaxRoundingLevelSchema = z.enum(['LINE', 'DOCUMENT_TAX_SUMMARY'])
export const TaxZeroValueFixedPolicySchema = z.enum(['WAIVE', 'APPLY'])
export const TaxRuleActionTypeSchema = z.enum([
  'ADD_TAX',
  'REPLACE_TAXES',
  'EXEMPT_TAX',
  'EXEMPT_ALL',
  'OVERRIDE_RATE',
])
export const TaxRuleConflictPolicySchema = z.enum([
  'USE_HIGHEST_PRIORITY',
  'COMBINE',
  'STOP_ON_FIRST_MATCH',
  'FAIL_ON_CONFLICT',
])
export const TaxApprovalStatusSchema = z.enum([
  'DRAFT',
  'PENDING_APPROVAL',
  'APPROVED',
  'REJECTED',
  'REVOKED',
])
export const TaxExemptionScopeSchema = z.enum([
  'ALL_TAXES',
  'SPECIFIC_TAX',
  'TAX_CATEGORY',
])
export const TaxTransactionTypeSchema = z.enum([
  'POS_SALE',
  'SALES_ORDER',
  'SALES_INVOICE',
  'RETURN',
])

/**
 * Strict non-executable rule condition schema (.strict() rejects any unknown keys,
 * scripts, expressions, or eval payloads).
 */
export const TaxRuleConditionsSchema = z
  .object({
    productIds: z.array(IdString).max(500).optional(),
    variantIds: z.array(IdString).max(500).optional(),
    categoryIds: z.array(IdString).max(500).optional(),
    customerIds: z.array(IdString).max(500).optional(),
    customerGroupIds: z.array(IdString).max(500).optional(),
    salesChannelIds: z.array(IdString).max(100).optional(),
    branchIds: z.array(IdString).max(100).optional(),
    transactionTypes: z.array(TaxTransactionTypeSchema).max(4).optional(),
    minLineAmount: NonNegativeDecimalString.optional(),
    maxLineAmount: NonNegativeDecimalString.optional(),
    requiresExemptionCertificate: z.boolean().optional(),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.minLineAmount !== undefined && val.maxLineAmount !== undefined) {
      if (Number(val.minLineAmount) > Number(val.maxLineAmount)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['maxLineAmount'],
          message: 'maxLineAmount must be greater than or equal to minLineAmount',
        })
      }
    }
  })

const RateValueSchema = NonNegativeDecimalString.refine(
  (v) => Number(v) >= 0 && Number(v) <= 100,
  'Percentage rate must be between 0 and 100',
)

export const CreateTaxRateBodySchema = z
  .object({
    taxId: IdString.optional(),
    rate: RateValueSchema,
    fixedAmount: NonNegativeDecimalString.nullable().optional(),
    currencyId: z.number().int().positive().nullable().optional(),
    effectiveFrom: IsoDateSchema,
    effectiveTo: IsoDateSchema.nullable().optional(),
    notes: z.string().max(1000).nullable().optional(),
    isActive: z.boolean().optional().default(true),
  })
  .superRefine((val, ctx) => {
    if (val.effectiveTo && val.effectiveTo <= val.effectiveFrom) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['effectiveTo'],
        message: 'effectiveTo must be strictly after effectiveFrom',
      })
    }
  })

export const UpdateTaxRateBodySchema = z
  .object({
    rate: RateValueSchema.optional(),
    fixedAmount: NonNegativeDecimalString.nullable().optional(),
    currencyId: z.number().int().positive().nullable().optional(),
    effectiveFrom: IsoDateSchema.optional(),
    effectiveTo: IsoDateSchema.nullable().optional(),
    notes: z.string().max(1000).nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .superRefine((val, ctx) => {
    if (val.effectiveFrom && val.effectiveTo && val.effectiveTo <= val.effectiveFrom) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['effectiveTo'],
        message: 'effectiveTo must be strictly after effectiveFrom',
      })
    }
  })

export const CreateTaxSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(1, 'Code is required')
      .max(40)
      .regex(/^[A-Za-z0-9_-]+$/, 'Code may only contain letters, numbers, underscores, and hyphens'),
    name: z.string().trim().min(1, 'Name is required').max(150),
    description: z.string().max(2000).nullable().optional(),
    taxTypeId: z.coerce.number().int().positive(),
    taxCategoryId: z.coerce.number().int().positive(),
    jurisdictionId: IdString.nullable().optional(),
    calculationMethod: TaxCalculationMethodSchema.default('PERCENTAGE'),
    isCompound: z.boolean().default(false),
    calculationSequence: z.coerce.number().int().min(0).max(100000).default(100),
    isActive: z.boolean().optional().default(true),
    initialRate: z
      .object({
        rate: RateValueSchema,
        fixedAmount: NonNegativeDecimalString.nullable().optional(),
        currencyId: z.number().int().positive().nullable().optional(),
        effectiveFrom: IsoDateSchema,
        effectiveTo: IsoDateSchema.nullable().optional(),
        notes: z.string().max(1000).nullable().optional(),
      })
      .superRefine((rateObj, ctx) => {
        if (rateObj.effectiveTo && rateObj.effectiveTo <= rateObj.effectiveFrom) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['effectiveTo'],
            message: 'effectiveTo must be strictly after effectiveFrom',
          })
        }
      })
      .optional(),
  })
  .superRefine((val, ctx) => {
    if (val.calculationMethod === 'FIXED' && val.initialRate) {
      if (val.initialRate.fixedAmount === undefined || val.initialRate.fixedAmount === null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['initialRate', 'fixedAmount'],
          message: 'fixedAmount is required when calculationMethod is FIXED',
        })
      }
    }
  })

export const UpdateTaxSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1)
    .max(40)
    .regex(/^[A-Za-z0-9_-]+$/)
    .optional(),
  name: z.string().trim().min(1).max(150).optional(),
  description: z.string().max(2000).nullable().optional(),
  taxTypeId: z.coerce.number().int().positive().optional(),
  taxCategoryId: z.coerce.number().int().positive().optional(),
  jurisdictionId: IdString.nullable().optional(),
  calculationMethod: TaxCalculationMethodSchema.optional(),
  isCompound: z.boolean().optional(),
  calculationSequence: z.coerce.number().int().min(0).max(100000).optional(),
  isActive: z.boolean().optional(),
})

export const UpsertTaxGroupSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1)
    .max(40)
    .regex(/^[A-Za-z0-9_-]+$/),
  name: z.string().trim().min(1).max(150),
  description: z.string().max(2000).nullable().optional(),
  isActive: z.boolean().optional().default(true),
  items: z
    .array(
      z.object({
        taxId: IdString,
        sequence: z.coerce.number().int().min(0).max(100000).default(100),
        isActive: z.boolean().optional().default(true),
      }),
    )
    .min(1, 'Tax group must contain at least one tax'),
})

export const UpsertTaxRuleSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(1)
      .max(50)
      .regex(/^[A-Za-z0-9_-]+$/),
    name: z.string().trim().min(1).max(150),
    description: z.string().max(2000).nullable().optional(),
    priority: z.coerce.number().int().min(-10000).max(100000).default(100),
    actionType: TaxRuleActionTypeSchema,
    targetTaxId: IdString.nullable().optional(),
    targetTaxGroupId: IdString.nullable().optional(),
    overrideRate: RateValueSchema.nullable().optional(),
    overrideFixedAmount: NonNegativeDecimalString.nullable().optional(),
    conditions: TaxRuleConditionsSchema,
    effectiveFrom: IsoDateSchema,
    effectiveTo: IsoDateSchema.nullable().optional(),
    isActive: z.boolean().optional().default(true),
    submitForApproval: z.boolean().optional().default(false),
  })
  .superRefine((val, ctx) => {
    if (val.effectiveTo && val.effectiveTo <= val.effectiveFrom) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['effectiveTo'],
        message: 'effectiveTo must be strictly after effectiveFrom',
      })
    }
    if (
      (val.actionType === 'ADD_TAX' || val.actionType === 'REPLACE_TAXES') &&
      !val.targetTaxId &&
      !val.targetTaxGroupId
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['targetTaxId'],
        message: `${val.actionType} requires targetTaxId or targetTaxGroupId`,
      })
    }
    if (val.actionType === 'EXEMPT_TAX' && !val.targetTaxId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['targetTaxId'],
        message: 'EXEMPT_TAX requires targetTaxId',
      })
    }
    if (
      val.actionType === 'OVERRIDE_RATE' &&
      (!val.targetTaxId || (val.overrideRate == null && val.overrideFixedAmount == null))
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['overrideRate'],
        message: 'OVERRIDE_RATE requires targetTaxId and overrideRate or overrideFixedAmount',
      })
    }
  })

export const UpsertTaxExemptionSchema = z
  .object({
    customerId: IdString.nullable().optional(),
    customerGroupId: IdString.nullable().optional(),
    certificateNumber: z.string().trim().min(1).max(100),
    exemptionScope: TaxExemptionScopeSchema.default('ALL_TAXES'),
    taxId: IdString.nullable().optional(),
    taxCategoryId: z.coerce.number().int().positive().nullable().optional(),
    validFrom: IsoDateSchema,
    validTo: IsoDateSchema.nullable().optional(),
    reason: z.string().trim().min(3, 'Exemption reason is required').max(2000),
  })
  .superRefine((val, ctx) => {
    if (!val.customerId && !val.customerGroupId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['customerId'],
        message: 'Either customerId or customerGroupId must be provided',
      })
    }
    if (val.validTo && val.validTo <= val.validFrom) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['validTo'],
        message: 'validTo must be strictly after validFrom',
      })
    }
    if (val.exemptionScope === 'ALL_TAXES' && (val.taxId || val.taxCategoryId)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['exemptionScope'],
        message: 'ALL_TAXES exemption must not specify taxId or taxCategoryId',
      })
    }
    if (val.exemptionScope === 'SPECIFIC_TAX' && !val.taxId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['taxId'],
        message: 'SPECIFIC_TAX exemption requires taxId',
      })
    }
    if (val.exemptionScope === 'TAX_CATEGORY' && !val.taxCategoryId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['taxCategoryId'],
        message: 'TAX_CATEGORY exemption requires taxCategoryId',
      })
    }
  })

const AssignmentItemSchema = z
  .object({
    taxId: IdString.nullable().optional(),
    taxGroupId: IdString.nullable().optional(),
    priority: z.coerce.number().int().min(0).max(100000).default(100),
    isActive: z.boolean().default(true),
  })
  .superRefine((val, ctx) => {
    const hasTax = Boolean(val.taxId)
    const hasGroup = Boolean(val.taxGroupId)
    if (hasTax === hasGroup) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Assignment must specify either taxId or taxGroupId, not both or neither',
      })
    }
  })

export const SaveProductTaxAssignmentsSchema = z.object({
  assignments: z.array(AssignmentItemSchema).max(50),
})

export const SaveVariantTaxAssignmentsSchema = z.object({
  taxAssignmentMode: TaxAssignmentModeSchema,
  assignments: z.array(AssignmentItemSchema).max(50),
})

export const UpdateTaxSettingsSchema = z.object({
  defaultPricingMode: TaxPricingModeSchema,
  roundingMethod: TaxRoundingMethodSchema,
  roundingPrecision: z.coerce.number().int().min(0).max(4),
  roundingLevel: TaxRoundingLevelSchema,
  zeroValueFixedTaxPolicy: TaxZeroValueFixedPolicySchema,
  ruleConflictPolicy: TaxRuleConflictPolicySchema,
  allowManualTaxOverride: z.boolean(),
  requireOverrideApproval: z.boolean(),
  requireExemptionApproval: z.boolean(),
  allowSelfApprovalExemption: z.boolean(),
  allowSelfApprovalOverride: z.boolean(),
  defaultTaxGroupId: z.string().uuid().nullable().optional(),
})

export const TaxResolutionContextSchema = z.object({
  companyId: IdString.optional(),
  productId: IdString,
  productVariantId: IdString.nullable().optional(),
  productCategoryId: IdString.nullable().optional(),
  transactionDate: IsoDateSchema,
  currencyCode: z.string().trim().min(3).max(10).default('EGP'),
  customerId: IdString.nullable().optional(),
  customerGroupId: IdString.nullable().optional(),
  salesChannelId: IdString.nullable().optional(),
  branchId: IdString.nullable().optional(),
  transactionType: TaxTransactionTypeSchema.default('POS_SALE'),
  linePreTaxOrInputAmount: NonNegativeDecimalString.nullable().optional(),
})

export const TaxCalculationLineInputSchema = z.object({
  lineId: z.string().min(1),
  productId: IdString,
  productVariantId: IdString.nullable().optional(),
  productCategoryId: IdString.nullable().optional(),
  quantity: NonNegativeDecimalString.refine((v) => Number(v) > 0, 'Quantity must be positive'),
  unitPrice: NonNegativeDecimalString,
  lineDiscountAmount: NonNegativeDecimalString.optional(),
  pricingModeOverride: TaxPricingModeSchema.nullable().optional(),
  isGiftLine: z.boolean().optional(),
  manualTaxOverride: z
    .object({
      approvalId: IdString,
      overrideTaxRate: RateValueSchema.nullable().optional(),
      overrideTaxAmount: NonNegativeDecimalString.nullable().optional(),
      reason: z.string().trim().min(3).max(500),
    })
    .nullable()
    .optional(),
})

export const TaxCalculationRequestSchema = z.object({
  companyId: IdString.optional(),
  transactionDate: IsoDateSchema,
  transactionType: TaxTransactionTypeSchema,
  currencyCode: z.string().trim().min(3).max(10),
  customerId: IdString.nullable().optional(),
  customerGroupId: IdString.nullable().optional(),
  salesChannelId: IdString.nullable().optional(),
  branchId: IdString.nullable().optional(),
  orderLevelDiscountAmount: NonNegativeDecimalString.optional(),
  lines: z.array(TaxCalculationLineInputSchema).min(1).max(500),
})

export const TaxOverrideRequestSchema = z
  .object({
    targetType: z.enum(['POS_ACTION', 'SALES_ORDER']),
    salesOrderId: IdString.nullable().optional(),
    salesOrderLineId: IdString.nullable().optional(),
    posSessionId: IdString.nullable().optional(),
    lineId: z.string().min(1),
    productId: IdString,
    productVariantId: IdString.nullable().optional(),
    quantity: NonNegativeDecimalString.refine((v) => Number(v) > 0),
    unitPrice: NonNegativeDecimalString,
    overrideTaxRate: RateValueSchema.nullable().optional(),
    overrideTaxAmount: NonNegativeDecimalString.nullable().optional(),
    reason: z.string().trim().min(3).max(1000),
  })
  .superRefine((val, ctx) => {
    if (val.overrideTaxRate == null && val.overrideTaxAmount == null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['overrideTaxRate'],
        message: 'Either overrideTaxRate or overrideTaxAmount is required',
      })
    }
  })

export const TaxOverrideDecisionSchema = z.object({
  targetType: z.enum(['POS_ACTION', 'SALES_ORDER']),
  decision: z.enum(['APPROVE', 'REJECT']),
  notes: z.string().max(1000).nullable().optional(),
})

export const TaxRuleDecisionSchema = z.object({
  decision: z.enum(['APPROVE', 'REJECT']),
  reason: z.string().max(1000).nullable().optional(),
})

export const TaxExemptionDecisionSchema = z
  .object({
    decision: z.enum(['APPROVE', 'REJECT', 'REVOKE']),
    reason: z.string().max(1000).nullable().optional(),
  })
  .superRefine((val, ctx) => {
    if ((val.decision === 'REJECT' || val.decision === 'REVOKE') && !val.reason?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['reason'],
        message: 'Reason is required when rejecting or revoking an exemption',
      })
    }
  })

export const TaxReportTypeSchema = z.enum([
  'summary',
  'by_rate',
  'by_product',
  'by_category',
  'by_branch',
  'by_sales_channel',
  'exemptions',
  'adjustments',
  'reconciliation',
  'audit_history',
])

export const TaxReportFilterSchema = z.object({
  dateFrom: IsoDateSchema,
  dateTo: IsoDateSchema,
  branchId: IdString.nullable().optional(),
  salesChannelId: IdString.nullable().optional(),
  taxId: IdString.nullable().optional(),
  productId: IdString.nullable().optional(),
  categoryId: IdString.nullable().optional(),
  customerId: IdString.nullable().optional(),
  documentType: z.string().max(30).nullable().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(50),
})

export const DecimalStringSchema = DecimalString
