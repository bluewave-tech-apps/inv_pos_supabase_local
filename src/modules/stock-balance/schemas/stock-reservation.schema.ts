/**
 * Stock Reservation Validation Schemas
 * Feature: 007-stock-balance-engine (US4 / T029)
 */

import { z } from 'zod';

export const ReservationReferenceTypeSchema = z.enum([
  'SALES_ORDER',
  'POS_ORDER',
  'TRANSFER_ORDER',
  'MANUAL',
]);

export const ReservationStatusSchema = z.enum([
  'DRAFT',
  'ACTIVE',
  'PARTIALLY_FULFILLED',
  'FULFILLED',
  'PARTIALLY_RELEASED',
  'RELEASED',
  'EXPIRED',
  'CANCELLED',
]);

export const ReservationLineInputSchema = z.object({
  inventoryItemId: z.string().min(1, 'Inventory Item ID is required'),
  warehouseId: z.string().min(1, 'Warehouse ID is required'),
  locationId: z.string().nullable().optional(),
  batchId: z.string().nullable().optional(),
  quantityRequested: z
    .string()
    .regex(/^\d+(\.\d{1,4})?$/, 'Quantity must have up to 4 decimal places')
    .refine((v) => parseFloat(v) > 0, 'Quantity requested must be greater than 0'),
});

export const CreateReservationRequestSchema = z.object({
  companyId: z.string().min(1, 'Company ID is required'),
  referenceType: ReservationReferenceTypeSchema,
  referenceId: z.string().max(100).nullable().optional(),
  expiresAt: z.string().datetime({ message: 'Valid expiration ISO timestamp required' }),
  notes: z.string().max(1000).nullable().optional(),
  lines: z.array(ReservationLineInputSchema).min(1, 'At least one reservation line is required'),
  allowPartialAllocation: z.boolean().default(false),
});

export const FulfillReservationLineInputSchema = z.object({
  reservationLineId: z.string().min(1, 'Reservation Line ID is required'),
  quantityToFulfill: z
    .string()
    .regex(/^\d+(\.\d{1,4})?$/, 'Quantity must have up to 4 decimal places')
    .refine((v) => parseFloat(v) > 0, 'Quantity to fulfill must be greater than 0'),
});

export const FulfillReservationRequestSchema = z.object({
  reservationId: z.string().min(1, 'Reservation ID is required'),
  idempotencyKey: z.string().min(8).max(128),
  lines: z.array(FulfillReservationLineInputSchema).min(1, 'At least one line is required to fulfill'),
  notes: z.string().max(500).optional(),
});

export const ReleaseReservationRequestSchema = z.object({
  reservationId: z.string().min(1, 'Reservation ID is required'),
  lines: z
    .array(
      z.object({
        reservationLineId: z.string().min(1),
        quantityToRelease: z
          .string()
          .regex(/^\d+(\.\d{1,4})?$/)
          .refine((v) => parseFloat(v) > 0, 'Quantity to release must be greater than 0'),
      })
    )
    .optional(),
  reason: z.string().min(3, 'Release reason is mandatory').max(500),
});

export const GetReservationByIdRequestSchema = z.object({
  reservationId: z.string().min(1, 'Reservation ID is required'),
});

