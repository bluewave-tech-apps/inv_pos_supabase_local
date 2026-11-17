/**
 * Stock Count Entry & Barcode Execution Validation Schemas
 * Feature: 019-stock-count-management (T030)
 */

import { z } from 'zod';

export const SubmitCountEntrySchema = z.object({
  sessionId: z.string().uuid('Valid Session ID is required'),
  snapshotItemId: z.string().uuid().optional().nullable(),
  inventoryItemId: z.string().min(1, 'Inventory Item ID is required'),
  locationId: z.string().optional().nullable(),
  batchId: z.string().optional().nullable(),
  roundNumber: z.number().int().min(1).default(1),
  physicalQuantity: z
    .string()
    .regex(/^\d+(\.\d{1,4})?$/, 'Quantity must be a valid positive decimal (up to 4 decimals)'),
  scannedBarcode: z.string().optional().nullable(),
  serialNumbersScanned: z.array(z.string()).default([]),
  deviceInfo: z.string().max(150).optional().nullable(),
  notes: z.string().optional().nullable(),
});

export const BulkSubmitCountEntriesSchema = z.object({
  sessionId: z.string().uuid('Valid Session ID is required'),
  idempotencyKey: z.string().min(8, 'Idempotency key must be at least 8 characters'),
  entries: z.array(SubmitCountEntrySchema).min(1, 'At least one count entry is required'),
});

export const BarcodeLookupSchema = z.object({
  barcode: z.string().min(1, 'Barcode is required'),
  warehouseId: z.string().min(1, 'Warehouse ID is required'),
  sessionId: z.string().uuid('Valid Session ID is required'),
});

export const AssignCountTaskSchema = z.object({
  sessionId: z.string().uuid('Valid Session ID is required'),
  assigneeEmployeeId: z.string().min(1, 'Assignee Employee ID is required'),
  zoneId: z.string().optional().nullable(),
  locationId: z.string().optional().nullable(),
  categoryId: z.string().optional().nullable(),
  roundNumber: z.number().int().min(1).default(1),
  notes: z.string().optional().nullable(),
});

export type SubmitCountEntryInput = z.input<typeof SubmitCountEntrySchema>;
export type BulkSubmitCountEntriesInput = z.input<typeof BulkSubmitCountEntriesSchema>;
export type BarcodeLookupInput = z.input<typeof BarcodeLookupSchema>;
export type AssignCountTaskInput = z.input<typeof AssignCountTaskSchema>;
