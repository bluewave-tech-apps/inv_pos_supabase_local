/**
 * Internal B2B Sales Orders, Split Warehouse Fulfillment & Invoicing Schemas
 * Feature: 010-transactions-management (US2)
 */

import { z } from 'zod';

function toDateOnlyKey(val?: string | null): string | null {
  if (!val) return null;
  const trimmed = val.trim();
  if (!trimmed) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    return trimmed.slice(0, 10);
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 10);
}

export const SalesOrderLineInputSchema = z.object({
  inventoryItemId: z.string(),
  warehouseId: z.string(),
  orderedQuantity: z.string().refine((val) => Number(val) > 0, 'Quantity must be positive'),
  unitPrice: z.string().refine((val) => Number(val) >= 0, 'Price cannot be negative').optional(),
  resolvePriceFromCatalog: z.boolean().optional(),
  discountPercent: z.string().default('0.00'),
  taxRate: z.string().default('0.00'),
  salesUnitId: z.number().int().optional().nullable(),
  conversionFactor: z.string().optional().nullable(),
  priceListId: z.string().optional().nullable(),
  priceListVersionId: z.string().optional().nullable(),
  basePrice: z.string().optional().nullable(),
  priceSource: z.string().optional().nullable(),
  pricingSnapshot: z.any().optional().nullable(),
  manualPriceReason: z.string().optional().nullable(),
  approvedByUserId: z.string().optional().nullable(),
});

export const CreateSalesOrderRequestSchema = z
  .object({
    companyId: z.string().optional(),
    customerId: z.string().min(1, 'Customer is required'),
    branchId: z
      .string()
      .trim()
      .optional()
      .nullable()
      .transform((v) => (v && v.length > 0 ? v : undefined)),
    orderDate: z.string().optional(),
    deliveryDate: z.string().optional().nullable(),
    currencyId: z.number().int().optional(),
    exchangeRate: z.string().default('1.000000'),
    lines: z.array(SalesOrderLineInputSchema).min(1, 'Order must contain at least one line'),
    couponCodes: z.array(z.string()).default([]),
    applyPromotions: z.boolean().default(true),
    enforceStockAvailability: z.boolean().default(true),
    channel: z
      .enum(['POS', 'ONLINE_STORE', 'MOBILE_APP', 'DIRECT_SALES', 'B2B_WHOLESALE'])
      .default('B2B_WHOLESALE'),
    salesChannelId: z.string().uuid().optional().nullable(),
    salesTypeId: z.string().optional().nullable(),
    salesTypeCode: z.string().optional().nullable(),
    shippingAddressId: z.string().optional().nullable(),
    deliveryMethodCode: z.string().max(50).optional().nullable(),
    paymentMethodCode: z.string().optional().nullable(),
    salesChannelPaymentMethodId: z.string().uuid().optional().nullable(),
    autoConfirm: z.boolean().optional(),
    submitForApproval: z.boolean().optional(),
    enforceChannelRules: z.boolean().default(true),
    notes: z.string().optional().nullable(),
  })
  .superRefine((data, ctx) => {
    const deliveryKey = toDateOnlyKey(data.deliveryDate);
    if (!deliveryKey) return;
    const orderKey = toDateOnlyKey(data.orderDate) ?? new Date().toISOString().slice(0, 10);
    if (deliveryKey < orderKey) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['deliveryDate'],
        message: 'Expected delivery date cannot be earlier than order date',
      });
    }
  });

export const CheckSalesOrderStockRequestSchema = z.object({
  inventoryItemIds: z.array(z.string().min(1)).min(1),
  warehouseIds: z.array(z.string().min(1)).optional(),
  salesChannelId: z.string().uuid().optional().nullable(),
  salesTypeId: z.string().optional().nullable(),
  salesTypeCode: z.string().optional().nullable(),
});
export type CheckSalesOrderStockRequest = z.infer<typeof CheckSalesOrderStockRequestSchema>;

export const ResolveSalesOrderLinePriceRequestSchema = z.object({
  inventoryItemId: z.string().min(1),
  quantity: z.string().refine((val) => Number(val) > 0, 'Quantity must be positive'),
  customerId: z.string().optional(),
  branchId: z.string().optional(),
  salesChannelId: z.string().uuid().optional().nullable(),
});
export type ResolveSalesOrderLinePriceRequest = z.infer<
  typeof ResolveSalesOrderLinePriceRequestSchema
>;

export const SalesOrderCreateFormLineSchema = z.object({
  inventoryItemId: z.string().min(1, 'Product is required'),
  warehouseId: z.string().min(1, 'Fulfillment warehouse is required'),
  orderedQuantity: z
    .string()
    .refine((v) => v.trim() !== '' && !Number.isNaN(Number(v)) && Number(v) > 0, {
      message: 'Quantity must be greater than 0',
    }),
  unitPrice: z
    .string()
    .refine((v) => v.trim() !== '' && !Number.isNaN(Number(v)) && Number(v) >= 0, {
      message: 'Unit price cannot be negative',
    }),
  discountPercent: z
    .string()
    .refine(
      (v) => v.trim() === '' || (!Number.isNaN(Number(v)) && Number(v) >= 0 && Number(v) <= 100),
      { message: 'Discount % must be between 0 and 100' }
    ),
  taxRate: z
    .string()
    .refine(
      (v) => v.trim() === '' || (!Number.isNaN(Number(v)) && Number(v) >= 0 && Number(v) <= 100),
      { message: 'Tax % must be between 0 and 100' }
    ),
  priceListId: z.string().optional().nullable(),
  priceListVersionId: z.string().optional().nullable(),
  priceListCode: z.string().optional().nullable(),
  priceListName: z.string().optional().nullable(),
  basePrice: z.string().optional().nullable(),
  priceSource: z.string().optional().nullable(),
  pricingSnapshot: z.any().optional().nullable(),
  manualPriceReason: z.string().optional().nullable(),
});

export const SalesOrderCreateFormSchema = z
  .object({
    customerId: z.string().min(1, 'Customer is required'),
    branchId: z.string().optional().default(''),
    salesChannelId: z.string().optional().default(''),
    orderDate: z.string().min(1, 'Order date is required'),
    deliveryDate: z.string().optional().default(''),
    notes: z.string().max(2000, 'Notes cannot exceed 2000 characters').optional().default(''),
    lines: z.array(SalesOrderCreateFormLineSchema).min(1, 'At least one order line is required'),
  })
  .superRefine((data, ctx) => {
    const deliveryKey = toDateOnlyKey(data.deliveryDate);
    const orderKey = toDateOnlyKey(data.orderDate);
    if (deliveryKey && orderKey && deliveryKey < orderKey) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['deliveryDate'],
        message: 'Expected delivery date cannot be earlier than order date',
      });
    }
  });

export type SalesOrderCreateFormValues = z.infer<typeof SalesOrderCreateFormSchema>;
export type SalesOrderCreateFormLineValues = z.infer<typeof SalesOrderCreateFormLineSchema>;

export const ConfirmSalesOrderRequestSchema = z.object({
  companyId: z.string().optional(),
  salesOrderId: z.string(),
  reservationExpiryHours: z.number().int().default(72),
  reservationExpiryMinutes: z.number().int().optional().nullable(),
  enforceChannelRules: z.boolean().default(true),
  bypassApproval: z.boolean().optional(),
  bypassCreditCheck: z.boolean().optional(),
  creditOverrideReason: z.string().optional(),
});

export const UpdateSalesOrderRequestSchema = z.object({
  salesOrderId: z.string(),
  customerId: z.string().optional(),
  branchId: z.string().optional(),
  deliveryDate: z.string().optional().nullable(),
  salesChannelId: z.string().uuid().optional().nullable(),
  channel: z
    .enum(['POS', 'ONLINE_STORE', 'MOBILE_APP', 'DIRECT_SALES', 'B2B_WHOLESALE', 'ALL'])
    .optional(),
  couponCodes: z.array(z.string()).optional(),
  applyPromotions: z.boolean().optional(),
  salesTypeId: z.string().optional().nullable(),
  shippingAddressId: z.string().optional().nullable(),
  deliveryMethodCode: z.string().max(50).optional().nullable(),
  notes: z.string().optional().nullable(),
  lines: z.array(SalesOrderLineInputSchema).min(1).optional(),
});
export type UpdateSalesOrderRequest = z.input<typeof UpdateSalesOrderRequestSchema>;

export const FulfillSalesOrderRequestSchema = z.object({
  companyId: z.string().optional(),
  salesOrderId: z.string(),
  fulfillments: z
    .array(
      z.object({
        salesOrderLineId: z.string(),
        warehouseId: z.string(),
        fulfillQuantity: z.string().refine((val) => Number(val) > 0, 'Quantity must be positive'),
        locationId: z.string().optional().nullable(),
        batchId: z.string().optional().nullable(),
        priceListId: z.string().optional().nullable(),
        priceListVersionId: z.string().optional().nullable(),
        basePrice: z.string().optional().nullable(),
        priceSource: z.string().optional().nullable(),
        pricingSnapshot: z.any().optional().nullable(),
        manualPriceReason: z.string().optional().nullable(),
        approvedByUserId: z.string().optional().nullable(),
      })
    )
    .min(1, 'At least one fulfillment line is required'),
  generateInvoice: z.boolean().default(true),
  idempotencyKey: z.string().min(1, 'Idempotency key is required'),
});

export const CreateSalesInvoiceRequestSchema = z.object({
  companyId: z.string().optional(),
  customerId: z.string(),
  branchId: z.string(),
  warehouseId: z.string(),
  invoiceDate: z.string().optional(),
  currencyId: z.number().int().optional(),
  exchangeRate: z.string().default('1.000000'),
  salesOrderId: z.string().optional().nullable(),
  items: z
    .array(
      z.object({
        inventoryItemId: z.string(),
        warehouseId: z.string().optional(),
        quantity: z.string().refine((val) => Number(val) > 0, 'Quantity must be positive'),
        unitOfMeasureId: z.union([z.number().int(), z.string()]).transform((v) => String(v)),
        unitPrice: z.string().refine((val) => Number(val) >= 0, 'Price cannot be negative'),
        discountAmount: z.string().default('0.0000'),
        taxAmount: z.string().default('0.0000'),
        locationId: z.string().optional().nullable(),
        batchId: z.string().optional().nullable(),
        priceListId: z.string().optional().nullable(),
        priceListVersionId: z.string().optional().nullable(),
        basePrice: z.string().optional().nullable(),
        priceSource: z.string().optional().nullable(),
        pricingSnapshot: z.any().optional().nullable(),
        manualPriceReason: z.string().optional().nullable(),
        approvedByUserId: z.string().optional().nullable(),
      })
    )
    .min(1, 'Invoice must contain at least one line item'),
  notes: z.string().optional().nullable(),
  couponCodes: z.array(z.string()).default([]),
  applyPromotions: z.boolean().default(true),
  channel: z
    .enum(['POS', 'ONLINE_STORE', 'MOBILE_APP', 'DIRECT_SALES', 'B2B_WHOLESALE'])
    .default('B2B_WHOLESALE'),
  salesChannelId: z.string().uuid().optional().nullable(),
  idempotencyKey: z.string().min(1, 'Idempotency key is required'),
});

export type SalesOrderLineInput = z.input<typeof SalesOrderLineInputSchema>;
export type CreateSalesOrderRequest = z.input<typeof CreateSalesOrderRequestSchema>;
export type ConfirmSalesOrderRequest = z.input<typeof ConfirmSalesOrderRequestSchema>;
export type FulfillSalesOrderRequest = z.input<typeof FulfillSalesOrderRequestSchema>;
export type CreateSalesInvoiceRequest = z.input<typeof CreateSalesInvoiceRequestSchema>;

// ============================================================================
// Feature 016-sales-management Extended Contracts
// ============================================================================

export const CancelSalesOrderRequestSchema = z.object({
  salesOrderId: z.string().min(1, 'Sales Order ID is required'),
  cancellationReason: z.string().min(5, 'A descriptive cancellation reason is required'),
});
export type CancelSalesOrderRequest = z.infer<typeof CancelSalesOrderRequestSchema>;

export const SalesOrderApprovalDecisionSchema = z.object({
  approvalId: z.string().min(1, 'Approval ID is required'),
  decision: z.enum(['APPROVED', 'REJECTED']),
  decisionNotes: z.string().max(1000).optional(),
});
export type SalesOrderApprovalDecision = z.infer<typeof SalesOrderApprovalDecisionSchema>;

export const FulfillmentLineAllocationSchema = z.object({
  salesOrderLineId: z.string().min(1, 'Sales Order Line ID is required'),
  requestedQuantity: z.string().regex(/^\d+(\.\d{1,4})?$/, 'Must be valid decimal with up to 4 decimal places'),
});

export const CreateFulfillmentRequestSchema = z.object({
  salesOrderId: z.string().min(1, 'Sales Order ID is required'),
  warehouseId: z.string().min(1, 'Warehouse ID is required'),
  carrierCode: z.string().max(50).optional(),
  trackingNumber: z.string().max(100).optional(),
  deliveryContactName: z.string().max(100).optional(),
  deliveryPhone: z.string().max(50).optional(),
  shippingAddressId: z.string().optional(),
  notes: z.string().max(1000).optional(),
  lines: z.array(FulfillmentLineAllocationSchema).min(1, 'At least one line item is required'),
});
export type CreateFulfillmentRequest = z.infer<typeof CreateFulfillmentRequestSchema>;

export const UpdatePickingProgressSchema = z.object({
  fulfillmentId: z.string().min(1, 'Fulfillment ID is required'),
  lines: z
    .array(
      z.object({
        fulfillmentLineId: z.string().min(1),
        pickedQuantity: z.string().regex(/^\d+(\.\d{1,4})?$/),
        batchId: z.string().optional(),
        serialNumbers: z.array(z.string()).optional(),
      })
    )
    .min(1),
});
export type UpdatePickingProgressRequest = z.infer<typeof UpdatePickingProgressSchema>;

export const VerifyPackingRequestSchema = z.object({
  fulfillmentId: z.string().min(1, 'Fulfillment ID is required'),
  lines: z
    .array(
      z.object({
        fulfillmentLineId: z.string().min(1),
        packedQuantity: z.string().regex(/^\d+(\.\d{1,4})?$/),
      })
    )
    .min(1),
});
export type VerifyPackingRequest = z.infer<typeof VerifyPackingRequestSchema>;

export const DispatchFulfillmentRequestSchema = z.object({
  fulfillmentId: z.string().min(1, 'Fulfillment ID is required'),
  idempotencyKey: z.string().min(10, 'Idempotency key is required to guarantee atomic Goods Issue'),
  notes: z.string().max(500).optional(),
});
export type DispatchFulfillmentRequest = z.infer<typeof DispatchFulfillmentRequestSchema>;

export const IssueSalesInvoiceRequestSchema = z.object({
  invoiceId: z.string().min(1, 'Invoice ID is required'),
  idempotencyKey: z.string().min(10, 'Idempotency key required'),
});
export type IssueSalesInvoiceRequest = z.infer<typeof IssueSalesInvoiceRequestSchema>;

export const VoidSalesInvoiceRequestSchema = z.object({
  invoiceId: z.string().min(1, 'Invoice ID is required'),
  reason: z.string().min(5, 'A descriptive reason for voiding/correction is required'),
  createCreditNote: z.boolean().default(true),
});
export type VoidSalesInvoiceRequest = z.infer<typeof VoidSalesInvoiceRequestSchema>;

export const CreateAllocatedInvoiceRequestSchema = z.object({
  salesOrderId: z.string().min(1, 'Sales Order ID is required'),
  invoiceDate: z.string().optional(),
  dueDate: z.string().optional(),
  salesFulfillmentId: z.string().optional(),
  notes: z.string().max(1000).optional(),
  idempotencyKey: z.string().min(10, 'Idempotency key required'),
  lines: z
    .array(
      z.object({
        salesOrderLineId: z.string().min(1, 'Sales Order Line ID is required'),
        quantityToInvoice: z.string().regex(/^\d+(\.\d{1,4})?$/, 'Must be valid decimal'),
        salesFulfillmentId: z.string().optional(),
      })
    )
    .min(1, 'At least one line item is required'),
});
export type CreateAllocatedInvoiceRequest = z.infer<typeof CreateAllocatedInvoiceRequestSchema>;

export const UpdateCustomerCreditProfileSchema = z.object({
  customerId: z.string().min(1, 'Customer ID is required'),
  creditLimit: z.string().regex(/^\d+(\.\d{1,4})?$/, 'Must be valid decimal'),
  paymentTermsDays: z.number().int().min(0).default(30),
  gracePeriodDays: z.number().int().min(0).default(5),
  maxOverdueDaysAllowed: z.number().int().min(0).default(15),
  notes: z.string().max(1000).optional(),
});
export type UpdateCustomerCreditProfileRequest = z.infer<typeof UpdateCustomerCreditProfileSchema>;

export const PlaceCreditHoldSchema = z.object({
  customerId: z.string().min(1, 'Customer ID is required'),
  holdReason: z.string().min(5, 'Hold reason is required'),
});
export type PlaceCreditHoldRequest = z.infer<typeof PlaceCreditHoldSchema>;

export const ReleaseCreditHoldSchema = z.object({
  customerId: z.string().min(1, 'Customer ID is required'),
  releaseJustification: z.string().min(5, 'Justification for releasing hold is required'),
});
export type ReleaseCreditHoldRequest = z.infer<typeof ReleaseCreditHoldSchema>;

export const AllocatePaymentRequestSchema = z.object({
  paymentTransactionId: z.string().min(1, 'Payment Transaction ID is required'),
  allocations: z
    .array(
      z.object({
        salesInvoiceId: z.string().min(1),
        allocatedAmount: z.string().regex(/^\d+(\.\d{1,4})?$/),
      })
    )
    .min(1),
});
export type AllocatePaymentRequest = z.infer<typeof AllocatePaymentRequestSchema>;


