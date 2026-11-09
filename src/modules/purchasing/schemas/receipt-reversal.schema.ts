/**
 * Purchase Receipt Reversal Zod Validation Schemas
 * Feature: 008-purchase-order-receiving
 * @module modules/purchasing/schemas/receipt-reversal.schema
 */

import { z } from 'zod';

const decimalStringRegex = /^\d+(\.\d{1,4})?$/;

export const PurchaseReceiptReversalLineInputSchema = z.object({
  purchaseReceiptLineId: z.string().min(1, 'Receipt line ID is required'),
  reversedBaseQuantity: z
    .string()
    .regex(decimalStringRegex, 'Must be a valid positive decimal string')
    .refine((val) => Number(val) > 0, 'Reversed quantity must be greater than zero'),
  locationId: z.string().nullable().optional(),
  notes: z.string().max(500).optional(),
});

export const CreateReceiptReversalRequestSchema = z.object({
  companyId: z.string().optional(),
  purchaseReceiptId: z.string().min(1, 'Purchase Receipt ID is required'),
  reversalReason: z.string().min(5, 'Reversal reason must be at least 5 characters'),
  idempotencyKey: z.string().min(10, 'Unique idempotency key required (min 10 chars)'),
  lines: z
    .array(PurchaseReceiptReversalLineInputSchema)
    .min(1, 'At least one line item must be selected for reversal'),
});

export type PurchaseReceiptReversalLineInput = z.infer<
  typeof PurchaseReceiptReversalLineInputSchema
>;
export type CreateReceiptReversalRequest = z.infer<
  typeof CreateReceiptReversalRequestSchema
>;

