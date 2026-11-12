/**
 * Zod Validation Schemas for Transfer Dispatch Posting, Carrier Metadata & Manifests
 * Feature: 011-inventory-transfers (US4: T035)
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

const positiveQtySchema = z
  .union([z.string(), z.number()])
  .refine(
    (val) => {
      try {
        const d = toTransferDecimal(val);
        return d.isFinite() && d.greaterThan(0);
      } catch {
        return false;
      }
    },
    { message: 'Dispatched quantity must be greater than zero' }
  )
  .transform((val) => toTransferDecimal(val).toFixed(4));

export const DispatchLineInputSchema = z.object({
  transferItemId: idSchema,
  inventoryItemId: optionalIdSchema,
  locationId: optionalIdSchema,
  batchId: optionalIdSchema,
  quantityDispatched: positiveQtySchema,
  serialNumbers: z.array(z.string().trim().min(1)).optional().nullable(),
});

export const PostTransferDispatchSchema = z.object({
  companyId: idSchema,
  transferId: idSchema,
  dispatchedByEmployeeId: idSchema,
  carrierName: z.string().max(150).optional().nullable(),
  driverName: z.string().max(100).optional().nullable(),
  driverPhone: z.string().max(30).optional().nullable(),
  vehiclePlateNumber: z.string().max(30).optional().nullable(),
  manifestNumber: z.string().max(50).optional().nullable(),
  trackingNumber: z.string().max(100).optional().nullable(),
  trackingUrl: z.string().max(500).optional().nullable(),
  notes: z.string().max(2000).optional().nullable(),
  idempotencyKey: z.string().trim().min(3, 'Idempotency key is required').max(100),
  lines: z.array(DispatchLineInputSchema).min(1, 'At least one dispatch line is required'),
});

export type DispatchLineInput = z.infer<typeof DispatchLineInputSchema>;
export type PostTransferDispatchInput = z.infer<typeof PostTransferDispatchSchema>;

