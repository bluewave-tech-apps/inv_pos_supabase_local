/**
 * Zod Validation Schemas for Refund Management Module
 * Aligned with specs/017-refund-management/contracts/*.ts and DB constraints.
 * Feature: 017-refund-management
 */

import { z } from 'zod';

export const RefundTypeSchema = z.enum([
  'FULL_REFUND',
  'PARTIAL_REFUND',
  'QUANTITY_REFUND',
  'EXCHANGE',
  'REFUND_WITHOUT_RETURN',
  'DEFECTIVE_RETURN',
  'ORDER_CANCELLATION',
]);

export const RefundSourceSchema = z.enum([
  'POS',
  'MANAGEMENT',
  'ONLINE_CHANNEL',
  'CUSTOMER_SERVICE',
  'OTHER_SUPPORTED_CHANNEL',
]);

export const RefundStatusSchema = z.enum([
  'DRAFT',
  'REQUESTED',
  'PENDING_APPROVAL',
  'APPROVED',
  'REJECTED',
  'RECEIVED',
  'INSPECTION_PENDING',
  'INSPECTED',
  'PROCESSING',
  'PARTIALLY_COMPLETED',
  'COMPLETED',
  'CANCELLED',
  'CLOSED',
]);

export const RefundPaymentStatusSchema = z.enum([
  'NOT_STARTED',
  'PENDING',
  'PROCESSING',
  'PARTIALLY_REFUNDED',
  'REFUNDED',
  'FAILED',
  'CANCELLED',
]);

export const RefundInventoryStatusSchema = z.enum([
  'NOT_RECEIVED',
  'RECEIVED',
  'INSPECTION_PENDING',
  'DISPOSITION_PENDING',
  'PARTIALLY_PROCESSED',
  'PROCESSED',
]);

export const ReturnProductConditionSchema = z.enum([
  'GOOD',
  'DAMAGED',
  'DEFECTIVE',
  'QUARANTINE',
  'EXPIRED',
  'MISSING_PARTS',
]);

export const RefundDispositionTypeSchema = z.enum([
  'RESTOCK',
  'QUARANTINE',
  'DAMAGED',
  'SCRAP',
  'RETURN_TO_SUPPLIER',
  'HOLD',
]);

export const RefundAttachmentTypeSchema = z.enum([
  'RECEIPT',
  'PRODUCT_PHOTO',
  'DAMAGE_PROOF',
  'APPROVAL_DOC',
  'OTHER',
]);

export const RefundPaymentMethodSchema = z.enum([
  'CASH',
  'CARD',
  'BANK_TRANSFER',
  'MOBILE_WALLET',
  'STORE_CREDIT',
  'GIFT_CARD',
  'OTHER',
]);

const PositiveDecimalString = z
  .string()
  .refine((v) => !Number.isNaN(Number(v)) && Number(v) > 0, 'Value must be greater than zero');

const NonNegativeDecimalString = z
  .string()
  .refine((v) => !Number.isNaN(Number(v)) && Number(v) >= 0, 'Value must be zero or positive');

export const CreateRefundItemInputSchema = z.object({
  salesItemId: z.string().optional().nullable(),
  salesOrderLineId: z.string().optional().nullable(),
  productId: z.string().min(1),
  variantId: z.string().optional().nullable(),
  inventoryItemId: z.string().min(1),
  unitId: z.string().min(1),
  quantity: PositiveDecimalString,
  reasonId: z.string().optional().nullable(),
  condition: ReturnProductConditionSchema.default('GOOD'),
  batchId: z.string().optional().nullable(),
  serialNumbers: z.array(z.string()).optional(),
  manualUnitPrice: NonNegativeDecimalString.optional(),
  notes: z.string().max(1000).optional().nullable(),
});

export const CreateRefundAttachmentInputSchema = z.object({
  refundItemId: z.string().optional().nullable(),
  attachmentType: RefundAttachmentTypeSchema,
  fileName: z.string().min(1).max(255),
  storagePath: z.string().min(1).max(500),
  mimeType: z.string().min(1).max(100),
  fileSizeBytes: z.number().int().positive(),
});

export const AssignedApproverInputSchema = z.object({
  approvalLevel: z.number().int().min(1).max(5),
  approverEmployeeId: z.string().min(1),
});

export const CreateRefundRequestSchema = z
  .object({
    salesInvoiceId: z.string().optional().nullable(),
    salesOrderId: z.string().optional().nullable(),
    customerId: z.string().optional().nullable(),
    branchId: z.string().min(1),
    storeId: z.string().optional().nullable(),
    posTerminalId: z.string().optional().nullable(),
    cashSessionId: z.string().optional().nullable(),
    registerSessionId: z.string().optional().nullable(),
    salesChannelId: z.string().uuid().optional().nullable(),
    refundSource: RefundSourceSchema,
    refundType: RefundTypeSchema,
    reasonId: z.string().optional().nullable(),
    isWithoutInvoice: z.boolean().default(false),
    policyOverrideApplied: z.boolean().default(false),
    policyOverrideReason: z.string().max(1000).optional().nullable(),
    hasPolicyOverride: z.boolean().optional(),
    overrideReason: z.string().max(1000).optional().nullable(),
    currencyId: z.number().int().positive().optional(),
    exchangeRate: PositiveDecimalString.optional(),
    notes: z.string().max(2000).optional().nullable(),
    submitImmediately: z.boolean().default(false),
    idempotencyKey: z.string().min(8).max(128),
    items: z.array(CreateRefundItemInputSchema).min(1),
    attachments: z.array(CreateRefundAttachmentInputSchema).optional(),
    assignedApprovers: z.array(AssignedApproverInputSchema).optional(),
  })
  .superRefine((data, ctx) => {
    if (
      !data.isWithoutInvoice &&
      !data.salesInvoiceId &&
      data.refundType !== 'ORDER_CANCELLATION'
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['salesInvoiceId'],
        message: 'salesInvoiceId is required unless isWithoutInvoice is true or refundType is ORDER_CANCELLATION',
      });
    }
    if (data.refundType === 'ORDER_CANCELLATION' && !data.salesOrderId && !data.salesInvoiceId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['salesOrderId'],
        message: 'salesOrderId or salesInvoiceId is required for ORDER_CANCELLATION',
      });
    }
    if (
      (data.policyOverrideApplied || data.hasPolicyOverride) &&
      !(data.policyOverrideReason ?? data.overrideReason)?.trim()
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['policyOverrideReason'],
        message: 'policyOverrideReason is required when policyOverrideApplied is true',
      });
    }
    if (data.submitImmediately && !data.reasonId?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['reasonId'],
        message: 'Refund reason is required before submitting a refund request',
      });
    }
    if (data.assignedApprovers && data.assignedApprovers.length > 0) {
      const seenLevels = new Set<number>();
      const seenEmployees = new Set<string>();
      for (const entry of data.assignedApprovers) {
        if (seenLevels.has(entry.approvalLevel)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['assignedApprovers'],
            message: `Duplicate approval level ${entry.approvalLevel} assignment`,
          });
        }
        seenLevels.add(entry.approvalLevel);

        if (seenEmployees.has(entry.approverEmployeeId)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['assignedApprovers'],
            message: 'Each approval level must be assigned to a distinct approver',
          });
        }
        seenEmployees.add(entry.approverEmployeeId);
      }
    }
  });

export const SubmitRefundInputSchema = z
  .object({
    assignedApprovers: z.array(AssignedApproverInputSchema).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.assignedApprovers && data.assignedApprovers.length > 0) {
      const seenLevels = new Set<number>();
      const seenEmployees = new Set<string>();
      for (const entry of data.assignedApprovers) {
        if (seenLevels.has(entry.approvalLevel)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['assignedApprovers'],
            message: `Duplicate approval level ${entry.approvalLevel} assignment`,
          });
        }
        seenLevels.add(entry.approvalLevel);

        if (seenEmployees.has(entry.approverEmployeeId)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['assignedApprovers'],
            message: 'Each approval level must be assigned to a distinct approver',
          });
        }
        seenEmployees.add(entry.approverEmployeeId);
      }
    }
  });

export const PreviewRefundEvaluationSchema = z.object({
  salesInvoiceId: z.string().optional().nullable(),
  branchId: z.string().min(1),
  salesChannelId: z.string().uuid().optional().nullable(),
  refundType: RefundTypeSchema,
  reasonId: z.string().optional().nullable(),
  isWithoutInvoice: z.boolean().default(false),
  hasPolicyOverride: z.boolean().default(false),
  overrideReason: z.string().max(1000).optional().nullable(),
  items: z.array(
    z.object({
      salesItemId: z.string().optional().nullable(),
      productId: z.string().min(1),
      variantId: z.string().optional().nullable(),
      inventoryItemId: z.string().min(1),
      unitId: z.string().min(1),
      quantity: PositiveDecimalString,
      manualUnitPrice: NonNegativeDecimalString.optional(),
    }),
  ),
});

export const EligibleApproversQuerySchema = z.object({
  branchId: z.string().min(1),
  totalAmount: NonNegativeDecimalString,
  refundType: RefundTypeSchema,
  isWithoutInvoice: z.boolean().default(false),
  hasPolicyOverride: z.boolean().default(false),
  approvalLevelsRequired: z.number().int().min(1).max(5).default(1),
});

export const UpdateDraftRefundSchema = z.object({
  reasonId: z.string().optional().nullable(),
  notes: z.string().max(2000).optional().nullable(),
  hasPolicyOverride: z.boolean().optional(),
  overrideReason: z.string().max(1000).optional().nullable(),
  items: z.array(CreateRefundItemInputSchema).min(1).optional(),
});

export const CancelRefundRequestSchema = z.object({
  reason: z.string().min(3).max(1000),
});

export const ListRefundsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  search: z.string().optional(),
  branchId: z.string().optional(),
  storeId: z.string().optional(),
  salesChannelId: z.string().uuid().optional(),
  status: RefundStatusSchema.optional(),
  paymentStatus: RefundPaymentStatusSchema.optional(),
  inventoryStatus: RefundInventoryStatusSchema.optional(),
  refundType: RefundTypeSchema.optional(),
  refundSource: RefundSourceSchema.optional(),
  createdBy: z.string().optional(),
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
});

export const ApproveRefundSchema = z.object({
  approvalLevel: z.number().int().min(1).default(1),
  approvedAmount: NonNegativeDecimalString.optional(),
  comments: z.string().max(1000).optional().nullable(),
  pinOverrideToken: z.string().optional(),
  overridePolicy: z.boolean().default(false),
});

export const RejectRefundSchema = z
  .object({
    approvalLevel: z.number().int().min(1).default(1),
    comments: z.string().min(2).max(1000).optional(),
    reason: z.string().min(2).max(1000).optional(),
  })
  .refine((data) => Boolean((data.comments ?? data.reason)?.trim()), {
    message: 'Rejection reason or comments must be provided',
    path: ['comments'],
  });

export const ReceiveRefundItemsSchema = z.object({
  warehouseId: z.string().min(1),
  items: z
    .array(
      z.object({
        refundItemId: z.string().min(1),
        receivedQuantity: PositiveDecimalString,
        batchId: z.string().optional().nullable(),
        serialNumbers: z.array(z.string()).optional(),
        notes: z.string().max(500).optional().nullable(),
      })
    )
    .min(1),
});

export const InspectRefundItemsSchema = z.object({
  warehouseId: z.string().min(1),
  inspections: z
    .array(
      z.object({
        refundItemId: z.string().min(1),
        inspectionStatus: z.enum(['PASSED', 'FAILED', 'PARTIAL']),
        productCondition: ReturnProductConditionSchema,
        inspectedQuantity: PositiveDecimalString,
        verifiedSerialNumbers: z.array(z.string()).optional(),
        verifiedBatchId: z.string().optional().nullable(),
        inspectionNotes: z.string().max(1000).optional().nullable(),
      })
    )
    .min(1),
});

export const RecordDispositionsSchema = z.object({
  dispositions: z
    .array(
      z.object({
        refundItemId: z.string().min(1),
        warehouseId: z.string().min(1),
        warehouseLocationId: z.string().optional().nullable(),
        dispositionType: RefundDispositionTypeSchema,
        quantity: PositiveDecimalString,
        batchId: z.string().optional().nullable(),
        serialNumbers: z.array(z.string()).optional(),
        supplierId: z.string().optional().nullable(),
        purchaseReceiptLineId: z.string().optional().nullable(),
        notes: z.string().max(1000).optional().nullable(),
      })
    )
    .min(1),
});

export const ExecuteExchangeSchema = z.object({
  replacementWarehouseId: z.string().min(1),
  replacementItems: z
    .array(
      z.object({
        inventoryItemId: z.string().min(1),
        unitOfMeasureId: z.string().min(1),
        quantity: PositiveDecimalString,
        unitPrice: NonNegativeDecimalString.optional(),
        batchId: z.string().optional().nullable(),
        serialNumbers: z.array(z.string()).optional(),
      })
    )
    .min(1),
  netSettlementMethod: RefundPaymentMethodSchema.optional(),
  posTerminalId: z.string().optional().nullable(),
  posSessionId: z.string().optional().nullable(),
  registerSessionId: z.string().optional().nullable(),
  idempotencyKey: z.string().min(8).max(128),
});

export const ReverseCompletedRefundSchema = z.object({
  reason: z.string().min(5).max(1000),
  idempotencyKey: z.string().min(8).max(128),
});

export const ProcessRefundPaymentSchema = z.object({
  payments: z
    .array(
      z.object({
        paymentMethod: RefundPaymentMethodSchema,
        paymentMethodId: z.string().uuid().optional().nullable(),
        originalPaymentId: z.string().optional().nullable(),
        amount: PositiveDecimalString,
        externalReference: z.string().max(120).optional().nullable(),
        giftCardNumber: z.string().max(100).optional().nullable(),
        simulateFailure: z.boolean().optional(), // Test/sandbox simulation flag only
        idempotencyKey: z.string().min(8).max(128),
      })
    )
    .min(1),
  posSessionId: z.string().optional().nullable(),
  registerSessionId: z.string().optional().nullable(),
  posTerminalId: z.string().optional().nullable(),
  executeSynchronously: z.boolean().optional().default(true),
});

export const RetryRefundPaymentSchema = z.object({
  refundPaymentId: z.string().min(1),
  externalReference: z.string().max(120).optional().nullable(),
  simulateFailure: z.boolean().optional(),
});

export const ReconcileRefundPaymentSchema = z.object({
  refundPaymentId: z.string().min(1),
  externalReference: z.string().min(1).max(120),
});

export const UpsertRefundReasonSchema = z.object({
  id: z.string().optional(),
  code: z.string().min(2).max(50),
  nameEn: z.string().min(2).max(120),
  nameAr: z.string().min(2).max(120),
  description: z.string().max(500).optional().nullable(),
  requiresApproval: z.boolean().default(false),
  requiresPhysicalReturn: z.boolean().default(true),
  requiresInspection: z.boolean().default(true),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().default(0),
});

export const UpsertRefundPolicyRuleSchema = z.object({
  id: z.string().uuid().optional(),
  policyId: z.string().uuid().optional(),
  branchId: z.string().optional().nullable(),
  salesChannelId: z.string().uuid().optional().nullable(),
  productCategoryId: z.string().optional().nullable(),
  refundType: RefundTypeSchema.optional().nullable(),
  maxReturnDays: z.number().int().min(0).default(14),
  maxAmountWithoutApproval: NonNegativeDecimalString.default('0.0000'),
  approvalLevelsRequired: z.number().int().min(0).max(5).default(1),
  allowSelfApproval: z.boolean().default(false),
  allowRefundWithoutInvoice: z.boolean().default(false),
  allowRefundWithoutReturn: z.boolean().default(false),
  requireReturnInspection: z.boolean().default(true),
  allowSplitRefundPayments: z.boolean().default(true),
  allowedPaymentMethods: z.array(RefundPaymentMethodSchema).min(1),
  promotionClawbackMode: z
    .enum(['PROPORTIONAL_ALLOCATION', 'FULL_CLAWBACK', 'NO_CLAWBACK'])
    .default('PROPORTIONAL_ALLOCATION'),
  priority: z.number().int().default(100),
  isActive: z.boolean().default(true),
});

export const UpsertRefundPolicySchema = z.object({
  id: z.string().uuid().optional(),
  policyCode: z.string().min(2).max(60),
  nameEn: z.string().min(2).max(150),
  nameAr: z.string().min(2).max(150),
  description: z.string().max(1000).optional().nullable(),
  isDefault: z.boolean().default(false),
  isActive: z.boolean().default(true),
  rules: z.array(UpsertRefundPolicyRuleSchema).optional(),
});

export const RefundReportQuerySchema = z.object({
  reportType: z
    .enum([
      'SUMMARY',
      'BY_DATE',
      'BY_BRANCH',
      'BY_TERMINAL',
      'BY_EMPLOYEE',
      'BY_CHANNEL',
      'BY_PAYMENT_METHOD',
      'BY_REASON',
      'REFUND_RATE',
      'BY_PRODUCT_VARIANT',
      'DAMAGED_DEFECTIVE',
      'PENDING_RETURNS',
      'PENDING_APPROVALS',
      'FAILED_PAYMENTS',
      'WITHOUT_PHYSICAL_RETURN',
      'BY_INVOICE',
    ])
    .default('SUMMARY'),
  branchId: z.string().optional(),
  storeId: z.string().optional(),
  warehouseId: z.string().optional(),
  salesChannelId: z.string().uuid().optional(),
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
});

export type CreateRefundRequestInput = z.input<typeof CreateRefundRequestSchema>;
export type SubmitRefundInput = z.input<typeof SubmitRefundInputSchema>;
export type PreviewRefundEvaluationInput = z.input<typeof PreviewRefundEvaluationSchema>;
export type EligibleApproversQueryInput = z.input<typeof EligibleApproversQuerySchema>;
export type UpdateDraftRefundInput = z.input<typeof UpdateDraftRefundSchema>;
export type CancelRefundInput = z.input<typeof CancelRefundRequestSchema>;
export type ListRefundsQueryInput = z.input<typeof ListRefundsQuerySchema>;
export type ListRefundsQuery = ListRefundsQueryInput;
export type ApproveRefundInput = z.input<typeof ApproveRefundSchema>;
export type RefundApprovalDecisionInput = ApproveRefundInput;
export type RejectRefundInput = z.input<typeof RejectRefundSchema>;
export type RefundRejectInput = RejectRefundInput;
export type ReceiveRefundItemsInput = z.input<typeof ReceiveRefundItemsSchema>;
export type InspectRefundItemsInput = z.input<typeof InspectRefundItemsSchema>;
export type RecordDispositionsInput = z.input<typeof RecordDispositionsSchema>;
export type ExecuteExchangeInput = z.input<typeof ExecuteExchangeSchema>;
export type ProcessRefundPaymentInput = z.input<typeof ProcessRefundPaymentSchema>;
export type RetryRefundPaymentInput = z.input<typeof RetryRefundPaymentSchema>;
export type ReconcileRefundPaymentInput = z.input<typeof ReconcileRefundPaymentSchema>;
export type UpsertRefundReasonInput = z.input<typeof UpsertRefundReasonSchema>;
export type UpsertRefundPolicyInput = z.input<typeof UpsertRefundPolicySchema>;
export type UpsertRefundPolicyRuleInput = z.input<typeof UpsertRefundPolicyRuleSchema>;
export type RefundReportQueryInput = z.input<typeof RefundReportQuerySchema>;

// Lowercase aliases for server-function imports
export const createRefundRequestSchema = CreateRefundRequestSchema;
export const submitRefundSchema = SubmitRefundInputSchema;
export const previewRefundEvaluationSchema = PreviewRefundEvaluationSchema;
export const eligibleApproversQuerySchema = EligibleApproversQuerySchema;
export const updateDraftRefundSchema = UpdateDraftRefundSchema;
export const cancelRefundSchema = CancelRefundRequestSchema;
export const listRefundsQuerySchema = ListRefundsQuerySchema;
export const refundApprovalDecisionSchema = ApproveRefundSchema;
export const refundRejectSchema = RejectRefundSchema;
