/**
 * Stock Reservations API Interface & DTO Contracts
 * Time-bounded inventory allocations, incremental fulfillment, and release lifecycle.
 * 
 * Branch: 007-stock-balance-engine
 */

import { z } from 'zod';

export const ReservationReferenceTypeSchema = z.enum([
  'SALES_ORDER',
  'POS_ORDER',
  'TRANSFER_ORDER',
  'MANUAL',
]);
export type ReservationReferenceType = z.infer<typeof ReservationReferenceTypeSchema>;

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
export type ReservationStatus = z.infer<typeof ReservationStatusSchema>;

export const ReservationLineInputSchema = z.object({
  inventoryItemId: z.string().min(1),
  warehouseId: z.string().min(1),
  locationId: z.string().nullable().optional(),
  batchId: z.string().nullable().optional(),
  quantityRequested: z.string().regex(/^\d+(\.\d{1,4})?$/),
});
export type ReservationLineInput = z.infer<typeof ReservationLineInputSchema>;

export const CreateReservationRequestSchema = z.object({
  companyId: z.string().min(1),
  referenceType: ReservationReferenceTypeSchema,
  referenceId: z.string().max(100).nullable().optional(),
  expiresAt: z.string().datetime(),
  notes: z.string().max(1000).nullable().optional(),
  lines: z.array(ReservationLineInputSchema).min(1),
  allowPartialAllocation: z.boolean().default(false),
});
export type CreateReservationRequest = z.infer<typeof CreateReservationRequestSchema>;

export const FulfillReservationLineInputSchema = z.object({
  reservationLineId: z.string().min(1),
  quantityToFulfill: z.string().regex(/^\d+(\.\d{1,4})?$/),
});
export type FulfillReservationLineInput = z.infer<typeof FulfillReservationLineInputSchema>;

export const FulfillReservationRequestSchema = z.object({
  reservationId: z.string().min(1),
  idempotencyKey: z.string().min(8).max(128),
  lines: z.array(FulfillReservationLineInputSchema).min(1),
  notes: z.string().max(500).optional(),
});
export type FulfillReservationRequest = z.infer<typeof FulfillReservationRequestSchema>;

export const ReleaseReservationRequestSchema = z.object({
  reservationId: z.string().min(1),
  lines: z.array(
    z.object({
      reservationLineId: z.string().min(1),
      quantityToRelease: z.string().regex(/^\d+(\.\d{1,4})?$/),
    })
  ).optional(), // If omitted, release all remaining unfulfilled
  reason: z.string().min(3).max(500),
});
export type ReleaseReservationRequest = z.infer<typeof ReleaseReservationRequestSchema>;

export interface ReservationLineDTO {
  id: string;
  inventoryItemId: string;
  inventoryCode: string;
  itemName: string;
  warehouseId: string;
  warehouseName: string;
  locationId?: string | null;
  locationCode?: string | null;
  batchId?: string | null;
  batchNumber?: string | null;
  quantityRequested: string;
  quantityReserved: string;
  quantityFulfilled: string;
  quantityReleased: string;
  quantityRemaining: string;
}

export interface ReservationDTO {
  id: string;
  companyId: string;
  reservationNumber: string;
  referenceType: ReservationReferenceType;
  referenceId?: string | null;
  status: ReservationStatus;
  expiresAt: string;
  notes?: string | null;
  createdByEmployeeName?: string | null;
  createdAt: string;
  updatedAt: string;
  lines: ReservationLineDTO[];
}

export interface IStockReservationsService {
  /**
   * Create and activate a stock reservation, updating stock_balances.quantity_reserved
   */
  createReservation(request: CreateReservationRequest, actorEmployeeId?: string): Promise<ReservationDTO>;

  /**
   * Fulfill a reservation atomically through StockPostingEngine
   */
  fulfillReservation(request: FulfillReservationRequest, actorEmployeeId?: string): Promise<ReservationDTO>;

  /**
   * Release reserved stock back to Available
   */
  releaseReservation(request: ReleaseReservationRequest, actorEmployeeId?: string): Promise<ReservationDTO>;

  /**
   * Sweep and expire overdue reservations (runs via cron or on-demand)
   */
  expireOverdueReservations(): Promise<{ expiredCount: number; releasedBalancesCount: number }>;
}

