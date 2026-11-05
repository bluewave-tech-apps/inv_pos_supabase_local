/**
 * Inventory Ledger API Interface & DTO Contracts
 * Append-only immutable movement history and point-in-time balance reconstruction.
 * 
 * Branch: 007-stock-balance-engine
 */

import { z } from 'zod';
import { StockStatusSchema, TransactionDirectionSchema } from './stock-posting-engine.contract';

export const InventoryLedgerFilterSchema = z.object({
  companyId: z.string().optional(),
  warehouseId: z.string().optional(),
  locationId: z.string().optional(),
  inventoryItemId: z.string().optional(),
  batchId: z.string().optional(),
  stockStatus: StockStatusSchema.optional(),
  direction: TransactionDirectionSchema.optional(),
  transactionId: z.string().optional(),
  fromDate: z.string().datetime().optional(),
  toDate: z.string().datetime().optional(),
  search: z.string().optional(),
  cursor: z.string().optional(), // Keyset pagination for high-volume logs
  pageSize: z.number().int().min(1).max(200).default(50),
});
export type InventoryLedgerFilter = z.infer<typeof InventoryLedgerFilterSchema>;

export interface InventoryLedgerEntryDTO {
  id: string;
  companyId: string;
  transactionId: string;
  transactionNumber: string;
  transactionType: string;
  transactionLineId: string;
  inventoryItemId: string;
  inventoryCode: string;
  itemName: string;
  sku: string;
  warehouseId: string;
  warehouseName: string;
  warehouseCode: string;
  locationId?: string | null;
  locationCode?: string | null;
  batchId?: string | null;
  batchNumber?: string | null;
  stockStatus: string;
  direction: 'IN' | 'OUT';
  quantityIn: string;
  quantityOut: string;
  quantityBefore: string;
  quantityAfter: string;
  unitCost?: string | null;
  totalCost?: string | null;
  transactionDate: string;
  createdAt: string;
}

export interface PaginatedLedgerResponse {
  data: InventoryLedgerEntryDTO[];
  nextCursor?: string | null;
  totalEstimatedCount?: number;
}

export const ReconstructBalanceQuerySchema = z.object({
  inventoryItemId: z.string().min(1),
  warehouseId: z.string().min(1),
  asOfTimestamp: z.string().datetime(),
  locationId: z.string().optional(),
  batchId: z.string().optional(),
  stockStatus: StockStatusSchema.optional(),
});
export type ReconstructBalanceQuery = z.infer<typeof ReconstructBalanceQuerySchema>;

export interface HistoricalBalanceReconstruction {
  inventoryItemId: string;
  inventoryCode: string;
  warehouseId: string;
  warehouseName: string;
  asOfTimestamp: string;
  calculatedHistoricalOnHand: string;
  totalQuantityIn: string;
  totalQuantityOut: string;
  ledgerEntriesAnalyzed: number;
  latestLedgerEntryId?: string | null;
}

export interface IInventoryLedgerService {
  /**
   * Query chronological immutable ledger entries with keyset pagination
   */
  getLedgerEntries(filter: InventoryLedgerFilter, actorEmployeeId?: string): Promise<PaginatedLedgerResponse>;

  /**
   * Reconstruct exact historical stock quantity as of any point in time
   */
  reconstructHistoricalBalance(query: ReconstructBalanceQuery, actorEmployeeId?: string): Promise<HistoricalBalanceReconstruction>;
}

