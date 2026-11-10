/**
 * Sales Returns and Exchanges API Contract
 * Module: Returns, Inspections, & Exchanges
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
  destinationLocationId: z.string().optional(),
  reasonNotes: z.string().optional(),
});

export const CreateSalesReturnRequestSchema = z.object({
  salesInvoiceId: z.string(),
  branchId: z.string(),
  lines: z.array(CreateSalesReturnLineSchema).min(1, 'Return must contain at least one line'),
  idempotencyKey: z.string().min(1, 'Idempotency key is required'),
});

export const PostSalesReturnRequestSchema = z.object({
  salesReturnId: z.string(),
  refundMode: z.enum(['STORE_CREDIT', 'CASH_REFUND', 'BANK_REFUND', 'REPLACE_EXCHANGE']),
  idempotencyKey: z.string().min(1, 'Idempotency key is required'),
});

export const CreateProductExchangeRequestSchema = z.object({
  salesReturnId: z.string(),
  replacementItems: z.array(
    z.object({
      inventoryItemId: z.string(),
      quantity: z.string().refine((val) => Number(val) > 0, 'Quantity must be positive'),
      unitOfMeasureId: z.number().int(),
      unitPrice: z.string().refine((val) => Number(val) >= 0, 'Price cannot be negative'),
      warehouseId: z.string(),
    })
  ).min(1, 'At least one replacement product must be selected'),
  paymentMethodForSurplus: z.enum(['CASH', 'CARD', 'CUSTOMER_ACCOUNT']).optional(),
  idempotencyKey: z.string().min(1, 'Idempotency key is required'),
});

export type CreateSalesReturnRequest = z.infer<typeof CreateSalesReturnRequestSchema>;
export type PostSalesReturnRequest = z.infer<typeof PostSalesReturnRequestSchema>;
export type CreateProductExchangeRequest = z.infer<typeof CreateProductExchangeRequestSchema>;

