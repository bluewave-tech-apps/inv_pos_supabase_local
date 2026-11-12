/**
 * Transfers Receiving Contract & Schemas
 * Feature: 011-inventory-transfers
 */

import { z } from 'zod';

export const ReceiptStatusSchema = z.enum(['RECEIVED', 'EXCEPTION_PENDING', 'RECONCILED']);
export type ReceiptStatus = z.infer<typeof ReceiptStatusSchema>;

export const ReceiptLineInputSchema = z.object({
  transferItemId: z.string().min(1),
  inventoryItemId: z.string().min(1),
  destinationLocationId: z.string().optional(),
  damagedLocationId: z.string().optional(),
  batchId: z.string().optional(),
  quantityReceivedGood: z.string().refine((val) => Number(val) >= 0, {
    message: 'Good received quantity must be non-negative',
  }),
  quantityReceivedDamaged: z.string().refine((val) => Number(val) >= 0, {
    message: 'Damaged received quantity must be non-negative',
  }),
  serialNumbersGood: z.array(z.string()).optional(),
  serialNumbersDamaged: z.array(z.string()).optional(),
  damageReason: z.string().optional(),
  damagePhotoUrls: z.array(z.string().url()).optional(),
}).refine(
  (data) => Number(data.quantityReceivedGood) + Number(data.quantityReceivedDamaged) > 0,
  {
    message: 'Combined received quantity (good + damaged) must be greater than zero',
    path: ['quantityReceivedGood'],
  }
);
export type ReceiptLineInput = z.infer<typeof ReceiptLineInputSchema>;

export const PostTransferReceiptSchema = z.object({
  transferId: z.string().min(1, 'Transfer ID is required'),
  dispatchId: z.string().min(1, 'Dispatch ID is required'),
  proofDocumentUrls: z.array(z.string().url()).optional(),
  notes: z.string().optional(),
  lines: z.array(ReceiptLineInputSchema).min(1, 'At least one line item must be received'),
  idempotencyKey: z.string().uuid('Valid UUID idempotency key required'),
});
export type PostTransferReceipt = z.infer<typeof PostTransferReceiptSchema>;

export const ReceiptDetailsResponseSchema = z.object({
  id: z.string(),
  receiptNumber: z.string(),
  transferId: z.string(),
  dispatchId: z.string(),
  receivedByEmployeeId: z.string(),
  status: ReceiptStatusSchema,
  receivedAt: z.string(),
  lines: z.array(
    z.object({
      id: z.string(),
      inventoryItemId: z.string(),
      quantityReceivedGood: z.string(),
      quantityReceivedDamaged: z.string(),
      damageReason: z.string().nullable(),
      serialNumbersGood: z.array(z.string()).nullable(),
      serialNumbersDamaged: z.array(z.string()).nullable(),
    })
  ),
});
export type ReceiptDetailsResponse = z.infer<typeof ReceiptDetailsResponseSchema>;

