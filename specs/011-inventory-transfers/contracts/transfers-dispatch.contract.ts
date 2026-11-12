/**
 * Transfers Dispatch Contract & Schemas
 * Feature: 011-inventory-transfers
 */

import { z } from 'zod';

export const DispatchStatusSchema = z.enum(['DISPATCHED', 'PARTIALLY_RECEIVED', 'FULLY_RECEIVED']);
export type DispatchStatus = z.infer<typeof DispatchStatusSchema>;

export const DispatchLineInputSchema = z.object({
  transferItemId: z.string().min(1),
  inventoryItemId: z.string().min(1),
  batchId: z.string().optional(),
  quantityDispatched: z.string().refine((val) => Number(val) > 0, {
    message: 'Dispatched quantity must be positive',
  }),
  serialNumbers: z.array(z.string()).optional(),
});
export type DispatchLineInput = z.infer<typeof DispatchLineInputSchema>;

export const PostTransferDispatchSchema = z.object({
  transferId: z.string().min(1, 'Transfer ID is required'),
  carrierName: z.string().optional(),
  driverName: z.string().optional(),
  driverPhone: z.string().optional(),
  vehiclePlateNumber: z.string().optional(),
  manifestNumber: z.string().optional(),
  trackingNumber: z.string().optional(),
  trackingUrl: z.string().url().optional().or(z.literal('')),
  notes: z.string().optional(),
  lines: z.array(DispatchLineInputSchema).min(1, 'At least one line item must be dispatched'),
  idempotencyKey: z.string().uuid('Valid UUID idempotency key required'),
});
export type PostTransferDispatch = z.infer<typeof PostTransferDispatchSchema>;

export const DispatchDetailsResponseSchema = z.object({
  id: z.string(),
  dispatchNumber: z.string(),
  transferId: z.string(),
  dispatchedByEmployeeId: z.string(),
  carrierName: z.string().nullable(),
  driverName: z.string().nullable(),
  vehiclePlateNumber: z.string().nullable(),
  trackingNumber: z.string().nullable(),
  status: DispatchStatusSchema,
  dispatchedAt: z.string(),
  lines: z.array(
    z.object({
      id: z.string(),
      inventoryItemId: z.string(),
      batchId: z.string().nullable(),
      quantityDispatched: z.string(),
      unitCost: z.string(),
      serialNumbers: z.array(z.string()).nullable(),
    })
  ),
});
export type DispatchDetailsResponse = z.infer<typeof DispatchDetailsResponseSchema>;

