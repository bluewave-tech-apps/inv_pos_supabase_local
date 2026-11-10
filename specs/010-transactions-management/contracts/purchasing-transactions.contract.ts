/**
 * Purchasing Transactions and Returns API Contract
 * Module: Purchasing Integration & Vendor Returns
 */

import { z } from 'zod';

export const CreatePurchaseReturnLineSchema = z.object({
  purchaseReceiptLineId: z.string(),
  inventoryItemId: z.string(),
  warehouseId: z.string(),
  quantity: z.string().refine((val) => Number(val) > 0, 'Return quantity must be positive'),
  reason: z.string().min(3, 'Reason is required'),
});

export const CreatePurchaseReturnRequestSchema = z.object({
  purchaseReceiptId: z.string(),
  branchId: z.string(),
  supplierId: z.string(),
  lines: z.array(CreatePurchaseReturnLineSchema).min(1, 'At least one return line is required'),
  notes: z.string().optional(),
  idempotencyKey: z.string().min(1, 'Idempotency key is required'),
});

export const PostPurchaseReturnRequestSchema = z.object({
  purchaseReturnId: z.string(),
  supplierCreditNoteRef: z.string().optional(),
  idempotencyKey: z.string().min(1, 'Idempotency key is required'),
});

export type CreatePurchaseReturnRequest = z.infer<typeof CreatePurchaseReturnRequestSchema>;
export type PostPurchaseReturnRequest = z.infer<typeof PostPurchaseReturnRequestSchema>;

