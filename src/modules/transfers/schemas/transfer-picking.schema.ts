/**
 * Zod Validation Schemas for Warehouse Picking, Barcode Scanning, Batch & Serial Verification
 * Feature: 011-inventory-transfers (US3: T028)
 */

import { z } from 'zod';
import { toTransferDecimal } from '../utils/transfer-math';

const idSchema = z.union([
  z.string().min(1, 'ID is required'),
  z.number().int().positive(),
  z.bigint(),
]);

const optionalIdSchema = z
  .union([z.string().min(1), z.number().int().positive(), z.bigint()])
  .optional()
  .nullable();

const nonNegativeQtySchema = z
  .union([z.string(), z.number()])
  .refine(
    (val) => {
      try {
        const d = toTransferDecimal(val);
        return d.isFinite() && d.greaterThanOrEqualTo(0);
      } catch {
        return false;
      }
    },
    { message: 'Quantity must be a non-negative number' }
  )
  .transform((val) => toTransferDecimal(val).toFixed(4));

export const CreatePickingSlipSchema = z.object({
  companyId: idSchema,
  transferId: idSchema,
  assignedPickerEmployeeId: idSchema,
  notes: z.string().max(1000).optional().nullable(),
  actorEmployeeId: optionalIdSchema,
});

export const ScanPickingItemSchema = z.object({
  companyId: idSchema,
  pickingId: idSchema,
  pickingItemId: idSchema,
  quantityPicked: nonNegativeQtySchema,
  barcodeScanned: z.string().trim().min(1).max(100).optional().nullable(),
  locationId: optionalIdSchema,
  batchId: optionalIdSchema,
  serialNumbers: z.array(z.string().trim().min(1)).optional().nullable(),
  actorEmployeeId: idSchema,
});

export const CompletePickingSlipSchema = z.object({
  companyId: idSchema,
  pickingId: idSchema,
  actorEmployeeId: idSchema,
  notes: z.string().max(1000).optional().nullable(),
});

export type CreatePickingSlipInput = z.infer<typeof CreatePickingSlipSchema>;
export type ScanPickingItemInput = z.infer<typeof ScanPickingItemSchema>;
export type CompletePickingSlipInput = z.infer<typeof CompletePickingSlipSchema>;

