/**
 * Stock Posting Engine Interface & DTO Contracts
 * Centralized, atomic posting service for all inventory-altering operations.
 * 
 * Branch: 007-stock-balance-engine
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
export type StockStatus = z.infer<typeof StockStatusSchema>;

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
]);
export type InventoryTransactionType = z.infer<typeof InventoryTransactionTypeSchema>;

export const InventoryTransactionStatusSchema = z.enum([
  'DRAFT',
  'SUBMITTED',
  'APPROVED',
  'POSTED',
  'REVERSED',
  'CANCELLED',
]);
export type InventoryTransactionStatus = z.infer<typeof InventoryTransactionStatusSchema>;

export const TransactionDirectionSchema = z.enum(['IN', 'OUT']);
export type TransactionDirection = z.infer<typeof TransactionDirectionSchema>;

/**
 * Line item payload for posting
 */
export const PostTransactionLineInputSchema = z.object({
  inventoryItemId: z.union([z.string(), z.bigint(), z.number()]).transform(String),
  warehouseId: z.union([z.string(), z.bigint(), z.number()]).transform(String),
  locationId: z.union([z.string(), z.bigint(), z.number()]).transform(String).nullable().optional(),
  batchId: z.union([z.string(), z.bigint(), z.number()]).transform(String).nullable().optional(),
  stockStatus: StockStatusSchema.default('AVAILABLE'),
  quantity: z.string().regex(/^\d+(\.\d{1,4})?$/, 'Quantity must be positive with up to 4 decimal places'),
  direction: TransactionDirectionSchema,
  unitCost: z.string().regex(/^\d+(\.\d{1,4})?$/).nullable().optional(),
  notes: z.string().max(500).nullable().optional(),
  serialNumbers: z.array(z.string().min(1).max(100)).optional(),
});
export type PostTransactionLineInput = z.infer<typeof PostTransactionLineInputSchema>;

/**
 * Top-level transaction submission request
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
export type PostInventoryTransactionRequest = z.infer<typeof PostInventoryTransactionRequestSchema>;

/**
 * Successful posting output DTO
 */
export interface PostInventoryTransactionResult {
  success: boolean;
  transactionId: string;
  transactionNumber: string;
  status: InventoryTransactionStatus;
  postedAt: string;
  idempotentReplay: boolean;
  affectedBalancesCount: number;
  ledgerEntriesCount: number;
  ledgerEntryIds: string[];
}

/**
 * Reversal request payload
 */
export const ReverseTransactionRequestSchema = z.object({
  transactionId: z.union([z.string(), z.bigint(), z.number()]).transform(String),
  reversalReason: z.string().min(5, 'Reversal reason is mandatory').max(500),
  idempotencyKey: z.string().min(8).max(128),
});
export type ReverseTransactionRequest = z.infer<typeof ReverseTransactionRequestSchema>;

/**
 * Central Stock Posting Engine Contract
 */
export interface IStockPostingEngine {
  /**
   * Execute atomic stock posting inside an isolated ACID transaction with row-level locks
   */
  postTransaction(
    request: PostInventoryTransactionRequest,
    actorEmployeeId?: string
  ): Promise<PostInventoryTransactionResult>;

  /**
   * Reverse an existing posted transaction via an auditable mirror transaction
   */
  reverseTransaction(
    request: ReverseTransactionRequest,
    actorEmployeeId?: string
  ): Promise<PostInventoryTransactionResult>;
}

