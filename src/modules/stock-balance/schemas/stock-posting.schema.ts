/**
 * Stock Posting Engine Validation Schemas
 * Feature: 007-stock-balance-engine (T008, T011)
 */

import { z } from 'zod';

export const StockStatusSchema = z.enum([
  'AVAILABLE',
  'QUARANTINED',
  'DAMAGED',
  'EXPIRED',
  'BLOCKED',
  'IN_TRANSIT',
]);

export const InventoryTransactionTypeSchema = z.enum([
  'OPENING_BALANCE',
  'PURCHASE_RECEIPT',
  'SALES_ISSUE',
  'SALES_RETURN',
  'PURCHASE_RETURN',
  'STOCK_ADJUSTMENT',
  'TRANSFER_DISPATCH',
  'TRANSFER_RECEIPT',
  'INVENTORY_REVERSAL',
  'STOCK_RECONCILIATION',
  'STATUS_TRANSFER',
]);

export const InventoryTransactionStatusSchema = z.enum([
  'DRAFT',
  'SUBMITTED',
  'APPROVED',
  'POSTED',
  'REVERSED',
  'CANCELLED',
]);

export const TransactionDirectionSchema = z.enum(['IN', 'OUT']);

/**
 * Line item schema for stock posting transactions
 */
export const PostTransactionLineInputSchema = z.object({
  inventoryItemId: z.union([z.string(), z.bigint(), z.number()]).transform(String),
  warehouseId: z.union([z.string(), z.bigint(), z.number()]).transform(String),
  locationId: z.union([z.string(), z.bigint(), z.number()]).transform(String).nullable().optional(),
  batchId: z.union([z.string(), z.bigint(), z.number()]).transform(String).nullable().optional(),
  stockStatus: StockStatusSchema.default('AVAILABLE'),
  quantity: z
    .string()
    .regex(/^\d+(\.\d{1,4})?$/, 'Quantity must be positive with up to 4 decimal places')
    .refine((val) => parseFloat(val) > 0, 'Quantity must be greater than 0'),
  direction: TransactionDirectionSchema,
  unitCost: z
    .string()
    .regex(/^\d+(\.\d{1,4})?$/, 'Unit cost must have up to 4 decimal places')
    .nullable()
    .optional(),
  notes: z.string().max(500).nullable().optional(),
  serialNumbers: z.array(z.string().min(1).max(100)).optional(),
});

// Type inference for schema outputs
export type PostTransactionLineInputDTO = z.infer<typeof PostTransactionLineInputSchema>;

/**
 * Top-level transaction submission request schema
 */
export const PostInventoryTransactionRequestSchema = z.object({
  companyId: z.union([z.string(), z.bigint(), z.number()]).transform(String),
  warehouseId: z.union([z.string(), z.bigint(), z.number()]).transform(String),
  destinationWarehouseId: z.union([z.string(), z.bigint(), z.number()]).transform(String).nullable().optional(),
  transactionType: InventoryTransactionTypeSchema,
  transactionNumber: z.string().min(3).max(50).optional(),
  transactionDate: z.string().datetime().optional(),
  referenceType: z.string().max(50).nullable().optional(),
  referenceId: z.string().max(100).nullable().optional(),
  notes: z.string().max(1000).nullable().optional(),
  idempotencyKey: z.string().min(8).max(128),
  reversedTransactionId: z.union([z.string(), z.bigint(), z.number()]).transform(String).nullable().optional(),
  lines: z.array(PostTransactionLineInputSchema).min(1, 'Transaction must contain at least one line'),
  allowNegativeOverride: z.boolean().default(false),
  negativeOverrideReason: z.string().max(500).optional(),
});

export type PostInventoryTransactionRequestDTO = z.infer<typeof PostInventoryTransactionRequestSchema>;

/**
 * Compensatory Reversal Request Schema
 */
export const ReverseTransactionRequestSchema = z.object({
  transactionId: z.union([z.string(), z.bigint(), z.number()]).transform(String),
  reversalReason: z.string().min(5, 'Reversal reason is mandatory').max(500),
  idempotencyKey: z.string().min(8).max(128),
});

export type ReverseTransactionRequestDTO = z.infer<typeof ReverseTransactionRequestSchema>;

/**
 * User Story 1: Opening Stock Balance Wizard Schemas (T011)
 */
export const OpeningStockLineSchema = z.object({
  inventoryItemId: z.string().min(1, 'Inventory Item is required'),
  locationId: z.string().nullable().optional(),
  batchNumber: z.string().max(60).optional(),
  expiryDate: z.string().date().optional(),
  stockStatus: StockStatusSchema.default('AVAILABLE'),
  quantity: z
    .string()
    .regex(/^\d+(\.\d{1,4})?$/, 'Quantity must be positive with up to 4 decimal places')
    .refine((v) => parseFloat(v) > 0, 'Quantity must be greater than 0'),
  unitCost: z
    .string()
    .regex(/^\d+(\.\d{1,4})?$/, 'Unit cost must have up to 4 decimal places')
    .optional(),
  notes: z.string().max(500).optional(),
});

export const OpeningStockFormSchema = z.object({
  companyId: z.string().min(1, 'Company ID is required'),
  warehouseId: z.string().min(1, 'Warehouse ID is required'),
  transactionDate: z.string().optional(),
  notes: z.string().max(1000).optional(),
  lines: z.array(OpeningStockLineSchema).min(1, 'At least one stock line is required'),
});

export type OpeningStockFormInput = z.infer<typeof OpeningStockFormSchema>;

/**
 * User Story 6: Inter-Warehouse Transfer Schemas (T044, T045, T046)
 */
export const TransferDispatchLineSchema = z.object({
  inventoryItemId: z.string().min(1, 'Inventory Item is required'),
  quantity: z
    .string()
    .regex(/^\d+(\.\d{1,4})?$/, 'Quantity must be positive with up to 4 decimal places')
    .refine((v) => parseFloat(v) > 0, 'Quantity must be greater than 0'),
  originLocationId: z.string().nullable().optional(),
  batchId: z.string().nullable().optional(),
  notes: z.string().max(500).optional(),
});

export const TransferDispatchFormSchema = z.object({
  companyId: z.string().optional(),
  originWarehouseId: z.string().min(1, 'Origin warehouse is required'),
  destinationWarehouseId: z.string().min(1, 'Destination warehouse is required'),
  referenceType: z.string().optional(),
  referenceId: z.string().optional(),
  notes: z.string().max(1000).optional(),
  lines: z.array(TransferDispatchLineSchema).min(1, 'At least one line is required'),
});

export type TransferDispatchFormInput = z.infer<typeof TransferDispatchFormSchema>;

const nonNegativeDecimal4 = z
  .string()
  .regex(/^\d+(\.\d{1,4})?$/, 'Quantity must be non-negative with up to 4 decimal places');

export const TransferReceiptLineSchema = z
  .object({
    inventoryItemId: z.string().min(1, 'Inventory Item is required'),
    batchId: z.string().nullable().optional(),
    quantityReceivedIntact: nonNegativeDecimal4.default('0'),
    quantityDamaged: nonNegativeDecimal4.default('0'),
    quantityShortage: nonNegativeDecimal4.default('0'),
    destinationLocationId: z.string().nullable().optional(),
    damagedLocationId: z.string().nullable().optional(),
    damageNotes: z.string().max(500).optional(),
    shortageNotes: z.string().max(500).optional(),
  })
  .superRefine((line, ctx) => {
    const intact = parseFloat(line.quantityReceivedIntact || '0');
    const damaged = parseFloat(line.quantityDamaged || '0');
    const shortage = parseFloat(line.quantityShortage || '0');

    if (intact + damaged + shortage <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'At least one of Intact, Damaged, or Shortage quantity must be greater than 0',
      });
    }
    if (damaged > 0 && (!line.damageNotes || line.damageNotes.trim().length < 3)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['damageNotes'],
        message: 'Damage reason/notes (min 3 characters) are required when Damaged qty > 0',
      });
    }
    if (shortage > 0 && (!line.shortageNotes || line.shortageNotes.trim().length < 3)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['shortageNotes'],
        message: 'Shortage reason/notes (min 3 characters) are required when Shortage qty > 0',
      });
    }
  });

export const TransferReceiptFormSchema = z.object({
  companyId: z.string().optional(),
  dispatchTransactionId: z.string().min(1, 'Dispatch transaction ID or number is required'),
  destinationWarehouseId: z.string().min(1, 'Destination warehouse is required'),
  notes: z.string().max(1000).optional(),
  lines: z.array(TransferReceiptLineSchema).min(1, 'At least one line is required'),
});

export type TransferReceiptFormInput = z.infer<typeof TransferReceiptFormSchema>;

export const TransferReturnToSourceRequestSchema = z.object({
  companyId: z.union([z.string(), z.bigint(), z.number()]).transform(String),
  dispatchTransactionId: z
    .union([z.string(), z.bigint(), z.number()])
    .transform(String)
    .refine((v) => v.trim().length > 0, 'Dispatch transaction ID or number is required'),
  recallReason: z
    .string()
    .trim()
    .min(5, 'Recall reason is mandatory (minimum 5 characters)')
    .max(500),
  idempotencyKey: z.string().min(8).max(128),
});

export type TransferReturnToSourceRequestDTO = z.infer<
  typeof TransferReturnToSourceRequestSchema
>;

export const TransferReturnToSourceFormSchema = z.object({
  dispatchTransactionId: z.string().min(1, 'Dispatch transaction ID or number is required'),
  recallReason: z
    .string()
    .trim()
    .min(5, 'Recall reason is mandatory (minimum 5 characters)')
    .max(500),
  idempotencyKey: z.string().min(8).max(128).optional(),
});

export type TransferReturnToSourceFormInput = z.infer<
  typeof TransferReturnToSourceFormSchema
>;

/**
 * Manual Stock Adjustment Modal Schema (from Stock Ledger & Movements)
 */
export const ManualAdjustmentReasonCodeSchema = z.enum([
  'DAMAGED_STOCK',
  'CYCLE_COUNT_CORRECTION',
  'SHRINKAGE_LOSS',
  'EXPIRED_WRITE_OFF',
  'FOUND_SURPLUS',
  'QUALITY_QUARANTINE',
  'OTHER',
]);

export type ManualAdjustmentReasonCode = z.infer<typeof ManualAdjustmentReasonCodeSchema>;

export const ManualStockAdjustmentFormSchema = z.object({
  warehouseId: z.string().min(1, 'Warehouse is required'),
  inventoryItemId: z.string().min(1, 'Inventory item is required'),
  locationId: z.string().nullable().optional(),
  batchId: z.string().nullable().optional(),
  stockStatus: StockStatusSchema.refine(
    (s) => s !== 'IN_TRANSIT',
    'Manual adjustments cannot target IN_TRANSIT stock status'
  ).default('AVAILABLE'),
  direction: TransactionDirectionSchema,
  quantity: z
    .string()
    .regex(/^\d+(\.\d{1,4})?$/, 'Quantity must be positive with up to 4 decimal places')
    .refine((v) => parseFloat(v) > 0, 'Quantity must be greater than 0'),
  unitCost: z
    .string()
    .regex(/^\d+(\.\d{1,4})?$/, 'Unit cost must have up to 4 decimal places')
    .nullable()
    .optional(),
  reasonCode: ManualAdjustmentReasonCodeSchema,
  notes: z.string().min(5, 'Business justification is required (minimum 5 characters)').max(1000),
  idempotencyKey: z.string().min(8).max(128).optional(),
});

export type ManualStockAdjustmentFormInput = z.infer<typeof ManualStockAdjustmentFormSchema>;

