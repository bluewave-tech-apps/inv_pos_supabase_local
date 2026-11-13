/**
 * Sales Returns, Multi-Condition Inspection & Product Exchanges Schemas
 * Feature: 010-transactions-management (US4 & US5)
 */

import { z } from 'zod';

export const ReturnConditionSchema = z.enum([
  'GOOD',
  'DAMAGED',
  'DEFECTIVE',
  'QUARANTINE',
  'EXPIRED',
  'MISSING_PARTS',
]);

export const ReturnDispositionSchema = z.enum([
  'RESTOCK_SELLABLE',
  'RESTOCK_DAMAGED',
  'MOVE_TO_QUARANTINE',
  'RETURN_TO_SUPPLIER',
  'WRITE_OFF_PENDING',
  'SCRAP_AFTER_APPROVAL',
]);

export const CreateSalesReturnLineSchema = z.object({
  salesInvoiceLineId: z.string(),
  inventoryItemId: z.string(),
  quantity: z.string().refine((val) => Number(val) > 0, 'Returned quantity must be positive'),
  condition: ReturnConditionSchema,
  disposition: ReturnDispositionSchema,
  destinationWarehouseId: z.string(),
  destinationLocationId: z.string().optional().nullable(),
  reasonNotes: z.string().optional().nullable(),
});

export const CreateSalesReturnRequestSchema = z.object({
  companyId: z.string().optional(),
  salesInvoiceId: z.string(),
  branchId: z.string(),
  lines: z.array(CreateSalesReturnLineSchema).min(1, 'Return must contain at least one line'),
  autoPost: z.boolean().default(false),
  refundMode: z
    .enum(['STORE_CREDIT', 'CASH_REFUND', 'BANK_REFUND', 'REPLACE_EXCHANGE'])
    .optional(),
  approvedByEmployeeId: z.string().optional().nullable(),
  promotionReturnPolicyOverride: z
    .enum(['RETURN_ALL', 'RECALCULATE_ELIGIBILITY', 'KEEP_GIFT', 'DEDUCT_GIFT_VALUE'])
    .optional(),
  giftReturned: z.boolean().optional(),
  giftFallbackValue: z.union([z.string(), z.number()]).optional(),
  idempotencyKey: z.string().min(1, 'Idempotency key is required'),
});

export const PostSalesReturnRequestSchema = z.object({
  companyId: z.string().optional(),
  salesReturnId: z.string(),
  refundMode: z.enum(['STORE_CREDIT', 'CASH_REFUND', 'BANK_REFUND', 'REPLACE_EXCHANGE']),
  approvedByEmployeeId: z.string().optional().nullable(),
  posSessionId: z.string().optional().nullable(),
  idempotencyKey: z.string().min(1, 'Idempotency key is required'),
});

export const RecordReturnInspectionRequestSchema = z.object({
  salesReturnId: z.string(),
  salesReturnLineId: z.string(),
  inspectorEmployeeId: z.string().optional(),
  condition: ReturnConditionSchema,
  recommendedDisposition: ReturnDispositionSchema,
  destinationWarehouseId: z.string().optional(),
  notes: z.string().optional().nullable(),
});

export const CreateProductExchangeRequestSchema = z.object({
  companyId: z.string().optional(),
  salesReturnId: z.string(),
  branchId: z.string().optional(),
  posSessionId: z.string().optional().nullable(),
  replacementItems: z
    .array(
      z.object({
        inventoryItemId: z.string(),
        quantity: z.string().refine((val) => Number(val) > 0, 'Quantity must be positive'),
        unitOfMeasureId: z.union([z.number().int(), z.string()]).transform((v) => String(v)),
        unitPrice: z.string().refine((val) => Number(val) >= 0, 'Price cannot be negative'),
        discountAmount: z.string().default('0.0000'),
        taxAmount: z.string().default('0.0000'),
        warehouseId: z.string(),
      })
    )
    .min(1, 'At least one replacement product must be selected'),
  paymentMethodForSurplus: z
    .enum(['CASH', 'CARD', 'BANK_TRANSFER', 'MOBILE_WALLET', 'STORE_CREDIT', 'OTHER'])
    .optional(),
  refundMethodForExcessCredit: z
    .enum(['STORE_CREDIT', 'CASH', 'CARD', 'BANK_TRANSFER'])
    .default('STORE_CREDIT'),
  idempotencyKey: z.string().min(1, 'Idempotency key is required'),
});

export type ReturnCondition = z.infer<typeof ReturnConditionSchema>;
export type ReturnDisposition = z.infer<typeof ReturnDispositionSchema>;
export type CreateSalesReturnLineInput = z.infer<typeof CreateSalesReturnLineSchema>;
export type CreateSalesReturnRequest = z.infer<typeof CreateSalesReturnRequestSchema>;
export type PostSalesReturnRequest = z.infer<typeof PostSalesReturnRequestSchema>;
export type RecordReturnInspectionRequest = z.infer<typeof RecordReturnInspectionRequestSchema>;
export type CreateProductExchangeRequest = z.infer<typeof CreateProductExchangeRequestSchema>;

