/**
 * API & Service Contracts: Refund Requests Core Lifecycle
 * Feature: 017-refund-management
 * Endpoints:
 *   GET    /api/refunds
 *   GET    /api/refunds/:id
 *   GET    /api/refunds/eligible-invoices/:invoiceId
 *   POST   /api/refunds
 *   PATCH  /api/refunds/:id
 *   POST   /api/refunds/:id/submit
 *   POST   /api/refunds/:id/cancel
 *   GET    /api/refunds/:id/history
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

export const CreateRefundItemInputSchema = z.object({
  salesItemId: z.string().optional().nullable(),
  salesOrderLineId: z.string().optional().nullable(),
  productId: z.string().min(1),
  variantId: z.string().optional().nullable(),
  inventoryItemId: z.string().min(1),
  unitId: z.string().min(1),
  quantity: z.string().refine((v) => Number(v) > 0, 'Quantity must be positive'),
  reasonId: z.string().optional().nullable(),
  condition: z
    .enum(['GOOD', 'DAMAGED', 'DEFECTIVE', 'QUARANTINE', 'EXPIRED', 'MISSING_PARTS'])
    .default('GOOD'),
  batchId: z.string().optional().nullable(),
  serialNumbers: z.array(z.string()).optional(),
  manualUnitPrice: z.string().optional(), // Only valid when isWithoutInvoice = true + authorized
  notes: z.string().max(1000).optional().nullable(),
});

export const CreateRefundRequestSchema = z.object({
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
  currencyId: z.number().int().positive().optional(),
  notes: z.string().max(2000).optional().nullable(),
  submitImmediately: z.boolean().default(false),
  idempotencyKey: z.string().min(8).max(128),
  items: z.array(CreateRefundItemInputSchema).min(1),
});

export const UpdateDraftRefundSchema = z.object({
  reasonId: z.string().optional().nullable(),
  notes: z.string().max(2000).optional().nullable(),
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

export interface EligibleInvoiceLineDTO {
  salesItemId: string;
  productId: string;
  variantId: string | null;
  inventoryItemId: string;
  sku: string;
  productName: string;
  unitId: string;
  unitName: string;
  soldQuantity: string;
  previouslyRefundedQuantity: string;
  refundableQuantity: string;
  originalUnitPrice: string;
  originalDiscountAmount: string;
  originalTaxAmount: string;
  originalLineTotal: string;
  isGiftLine: boolean;
  requiresSerialTracking: boolean;
  requiresBatchTracking: boolean;
  eligibleBatchId: string | null;
}

export interface EligibleInvoiceDTO {
  salesInvoiceId: string;
  invoiceNumber: string;
  invoiceDate: string;
  branchId: string;
  storeId: string | null;
  salesChannelId: string | null;
  customerId: string | null;
  customerName: string | null;
  currencyId: number;
  currencyCode: string;
  exchangeRate: string;
  grandTotal: string;
  paidAmount: string;
  isWithinReturnPeriod: boolean;
  daysSinceSale: number;
  maxReturnDays: number;
  lines: EligibleInvoiceLineDTO[];
}
