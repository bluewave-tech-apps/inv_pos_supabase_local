/**
 * Transfers Picking Contract & Schemas
 * Feature: 011-inventory-transfers
 */

import { z } from 'zod';

export const PickingStatusSchema = z.enum(['ASSIGNED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED']);
export type PickingStatus = z.infer<typeof PickingStatusSchema>;

export const CreatePickingTaskSchema = z.object({
  transferId: z.string().min(1, 'Transfer ID is required'),
  assignedPickerEmployeeId: z.string().min(1, 'Picker Employee ID is required'),
  notes: z.string().optional(),
  idempotencyKey: z.string().uuid(),
});
export type CreatePickingTask = z.infer<typeof CreatePickingTaskSchema>;

export const PickItemInputSchema = z.object({
  pickingItemId: z.string().min(1),
  locationId: z.string().optional(),
  batchId: z.string().optional(),
  quantityPicked: z.string().refine((val) => Number(val) > 0, {
    message: 'Picked quantity must be positive',
  }),
  barcodeScanned: z.string().optional(),
  serialNumbers: z.array(z.string()).optional(),
});
export type PickItemInput = z.infer<typeof PickItemInputSchema>;

export const RecordPickingProgressSchema = z.object({
  pickingId: z.string().min(1),
  items: z.array(PickItemInputSchema).min(1),
  idempotencyKey: z.string().uuid(),
});
export type RecordPickingProgress = z.infer<typeof RecordPickingProgressSchema>;

export const CompletePickingTaskSchema = z.object({
  pickingId: z.string().min(1),
  idempotencyKey: z.string().uuid(),
  notes: z.string().optional(),
});
export type CompletePickingTask = z.infer<typeof CompletePickingTaskSchema>;

