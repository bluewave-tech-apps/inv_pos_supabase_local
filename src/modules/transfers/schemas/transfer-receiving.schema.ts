/**
 * Zod Validation Schemas: Transfer Receiving, Inspection & Stock Intake
 * Feature: 011-inventory-transfers (US5: T042, US7: T054, US8: T058)
 */

import { z } from 'zod';

const PositiveOrZeroDecimalSchema = z
  .union([z.string(), z.number()])
  .transform((v) => String(v).trim())
  .refine((v) => /^\d+(\.\d{1,4})?$/.test(v) && Number(v) >= 0, {
    message: 'Quantity must be a non-negative decimal with up to 4 decimal places',
  });

export const TransferReceiptLineInputSchema = z.object({
  transferItemId: z.union([z.string(), z.number()]).transform(String),
  dispatchItemId: z.union([z.string(), z.number()]).transform(String).nullable().optional(),
  quantityReceivedGood: PositiveOrZeroDecimalSchema.default('0.0000'),
  quantityReceivedDamaged: PositiveOrZeroDecimalSchema.default('0.0000'),
  /**
   * Optional explicit shortage quantity declared on this receipt line.
   * When > 0 (or when declareRemainingAsShortage is true on the receipt),
   * a SHORTAGE investigation is automatically opened and missing units remain in WH-TRANSIT-VIRTUAL.
   */
  quantityShortageDeclared: PositiveOrZeroDecimalSchema.default('0.0000').optional(),
  destinationLocationId: z.union([z.string(), z.number()]).transform(String).nullable().optional(),
  damagedLocationId: z.union([z.string(), z.number()]).transform(String).nullable().optional(),
  batchId: z.union([z.string(), z.number()]).transform(String).nullable().optional(),
  barcodeScanned: z.string().trim().max(120).nullable().optional(),
  serialNumbers: z.array(z.string().trim().min(1)).nullable().optional(),
  damageReason: z.string().trim().max(500).nullable().optional(),
  damagePhotoUrls: z.array(z.string().trim().min(1)).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});

export const PostTransferReceiptSchema = z.object({
  companyId: z.union([z.string(), z.number()]).transform(String),
  transferId: z.union([z.string(), z.number()]).transform(String),
  dispatchId: z.union([z.string(), z.number()]).transform(String).nullable().optional(),
  receivedByEmployeeId: z.union([z.string(), z.number()]).transform(String),
  notes: z.string().trim().max(1000).nullable().optional(),
  /**
   * When true, any remaining unreceived quantity on the target dispatch (or transfer)
   * is declared missing in transit and triggers a non-silent SHORTAGE exception case.
   */
  isFinalReceiptForShipment: z.boolean().default(false),
  idempotencyKey: z.string().trim().min(4).max(120),
  lines: z.array(TransferReceiptLineInputSchema).min(1, 'At least one receipt line is required'),
});

export type TransferReceiptLineInput = z.infer<typeof TransferReceiptLineInputSchema>;
export type PostTransferReceiptInput = z.infer<typeof PostTransferReceiptSchema>;

