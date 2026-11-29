/**
 * Stock Balance Query & Filter Validation Schemas
 * Feature: 007-stock-balance-engine (T009)
 */

import { z } from 'zod';
import {
  InventoryTransactionTypeSchema,
  StockStatusSchema,
  TransactionDirectionSchema,
} from './stock-posting.schema';

export const StockLevelFilterSchema = z.enum(['ALL', 'IN_STOCK', 'LOW_STOCK', 'OUT_OF_STOCK']);

export const StockBalanceFilterSchema = z.object({
  companyId: z.string().optional(),
  branchId: z.string().optional(),
  warehouseId: z.string().optional(),
  locationId: z.string().optional(),
  categoryId: z.string().optional(),
  inventoryItemId: z.string().optional(),
  batchId: z.string().optional(),
  stockStatus: StockStatusSchema.optional(),
  stockLevel: StockLevelFilterSchema.optional(),
  includeInactiveWarehouses: z.boolean().default(false),
  search: z.string().optional(),
  lowStockOnly: z.boolean().default(false),
  outOfStockOnly: z.boolean().default(false),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(200).default(50),
  sortBy: z
    .enum(['itemName', 'inventoryCode', 'warehouseName', 'onHand', 'reserved', 'available', 'updatedAt'])
    .default('updatedAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

export type StockBalanceFilterInput = z.infer<typeof StockBalanceFilterSchema>;

export const StockBalanceDimensionsQuerySchema = z.object({
  inventoryItemId: z.string().min(1, 'Inventory Item ID is required'),
  warehouseId: z.string().min(1, 'Warehouse ID is required'),
});

export type StockBalanceDimensionsQueryInput = z.infer<typeof StockBalanceDimensionsQuerySchema>;

/**
 * Dynamic store availability query schema
 */
export const StoreAvailabilityQuerySchema = z.object({
  storeId: z.string().min(1, 'Store ID is required'),
  inventoryItemIds: z.array(z.string()).optional(),
  productVariantIds: z.array(z.string()).optional(),
  includeWarehouseBreakdown: z.boolean().default(true),
});

export type StoreAvailabilityQueryInput = z.infer<typeof StoreAvailabilityQuerySchema>;

/**
 * Store order allocation and routing request schema
 */
export const StoreOrderAllocationRequestSchema = z.object({
  storeId: z.string().min(1, 'Store ID is required'),
  orderReference: z.string().min(1).max(100),
  items: z
    .array(
      z.object({
        inventoryItemId: z.string().min(1),
        quantity: z.string().regex(/^\d+(\.\d{1,4})?$/, 'Quantity must have up to 4 decimal places'),
      })
    )
    .min(1, 'At least one item is required for allocation'),
  requireFullAllocation: z.boolean().default(true),
});

export type StoreOrderAllocationRequestInput = z.infer<typeof StoreOrderAllocationRequestSchema>;

/**
 * Inventory Ledger filter schema (US5 / T037 / T038 + Movements Workbench)
 */
export const MovementCategorySchema = z.enum([
  'ALL',
  'RECEIPTS',
  'SALES_OUTBOUND',
  'TRANSFERS',
  'ADJUSTMENTS_COUNTS',
  'REVERSALS',
]);

export const TransitViewFilterSchema = z.enum(['ALL', 'PHYSICAL_ONLY', 'TRANSIT_ONLY']);

export const InventoryLedgerFilterSchema = z.object({
  companyId: z.string().optional(),
  warehouseId: z.string().optional(),
  locationId: z.string().optional(),
  inventoryItemId: z.string().optional(),
  batchId: z.string().optional(),
  stockStatus: StockStatusSchema.optional(),
  direction: TransactionDirectionSchema.optional(),
  category: MovementCategorySchema.optional(),
  transactionType: InventoryTransactionTypeSchema.optional(),
  transitView: TransitViewFilterSchema.optional(),
  transactionId: z.string().optional(),
  fromDate: z.string().optional(),
  toDate: z.string().optional(),
  search: z.string().optional(),
  cursor: z.string().optional(),
  pageSize: z.number().int().min(1).max(100).default(50),
});

export type InventoryLedgerFilterInput = z.infer<typeof InventoryLedgerFilterSchema>;

export const InventoryLedgerEntryDetailQuerySchema = z.object({
  entryId: z.string().min(1, 'Ledger entry ID is required'),
});

/**
 * Historical point-in-time balance reconstruction query schema
 */
export const ReconstructBalanceQuerySchema = z.object({
  inventoryItemId: z.string().min(1, 'Inventory Item ID is required'),
  warehouseId: z.string().min(1, 'Warehouse ID is required'),
  asOfTimestamp: z.string().min(1, 'As of timestamp is required'),
  locationId: z.string().optional(),
  batchId: z.string().optional(),
  stockStatus: StockStatusSchema.optional(),
});

export type ReconstructBalanceQueryInput = z.infer<typeof ReconstructBalanceQuerySchema>;

