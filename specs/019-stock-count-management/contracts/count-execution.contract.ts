/**
 * Stock Count Execution & Mobile Barcode Scanning Interface Contracts
 * Feature: 019-stock-count-management
 */

import { z } from 'zod';

export const SubmitCountEntrySchema = z.object({
  sessionId: z.string().uuid(),
  snapshotItemId: z.string().uuid().optional(),
  inventoryItemId: z.string().min(1, 'Inventory Item ID is required'),
  locationId: z.string().optional().nullable(),
  batchId: z.string().optional().nullable(),
  roundNumber: z.number().int().min(1).default(1),
  physicalQuantity: z.string().regex(/^\d+(\.\d{1,4})?$/, 'Quantity must be a valid positive decimal'),
  scannedBarcode: z.string().optional(),
  serialNumbersScanned: z.array(z.string()).default([]),
  deviceInfo: z.string().max(150).optional(),
  notes: z.string().optional(),
});

export const BulkSubmitCountEntriesSchema = z.object({
  sessionId: z.string().uuid(),
  idempotencyKey: z.string().min(8),
  entries: z.array(SubmitCountEntrySchema).min(1),
});

export type SubmitCountEntryInput = z.infer<typeof SubmitCountEntrySchema>;
export type BulkSubmitCountEntriesInput = z.infer<typeof BulkSubmitCountEntriesSchema>;

/**
 * Task item strictly stripped of expected system quantities for Blind Count enforcement
 */
export interface BlindCountTaskItemDTO {
  id: string;
  sessionId: string;
  inventoryItemId: string;
  sku: string;
  productName: string;
  barcode?: string | null;
  locationId?: string | null;
  locationCode?: string | null;
  batchId?: string | null;
  batchNumber?: string | null;
  requiresSerial: boolean;
  unitOfMeasure: string;
  countedQuantity?: string | null;
  isCounted: boolean;
  roundNumber: number;
}

/**
 * Elevated task item including expected quantities and variances for Supervisors / Auditors
 */
export interface SupervisorCountItemDTO extends BlindCountTaskItemDTO {
  expectedQuantity: string;
  systemQuantityOnHand: string;
  quantityReserved: string;
  varianceQuantity?: string | null;
  varianceValue?: string | null;
  requiresRecount: boolean;
}
