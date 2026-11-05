/**
 * Stock Balances API Interface & DTO Contracts
 * Multi-warehouse operational stock balance queries and KPI dashboard reporting.
 * 
 * Branch: 007-stock-balance-engine
 */

import { z } from 'zod';
import { StockStatusSchema } from './stock-posting-engine.contract';

export const StockBalanceFilterSchema = z.object({
  companyId: z.string().optional(),
  branchId: z.string().optional(),
  warehouseId: z.string().optional(),
  locationId: z.string().optional(),
  inventoryItemId: z.string().optional(),
  batchId: z.string().optional(),
  stockStatus: StockStatusSchema.optional(),
  search: z.string().optional(),
  lowStockOnly: z.boolean().default(false),
  outOfStockOnly: z.boolean().default(false),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(200).default(50),
  sortBy: z.enum(['itemName', 'inventoryCode', 'warehouseName', 'onHand', 'available', 'updatedAt']).default('updatedAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});
export type StockBalanceFilter = z.infer<typeof StockBalanceFilterSchema>;

export interface StockBalanceDTO {
  id: string;
  companyId: string;
  inventoryItemId: string;
  inventoryCode: string;
  itemName: string;
  sku: string;
  stockUomName: string;
  warehouseId: string;
  warehouseName: string;
  warehouseCode: string;
  locationId?: string | null;
  locationCode?: string | null;
  locationName?: string | null;
  batchId?: string | null;
  batchNumber?: string | null;
  expiryDate?: string | null;
  stockStatus: string;
  quantityOnHand: string;
  quantityReserved: string;
  quantityAvailable: string;
  reorderPoint?: string | null;
  minStock?: string | null;
  maxStock?: string | null;
  unitCost?: string | null;
  totalValuation?: string | null;
  updatedAt: string;
}

export interface StockKPISummary {
  totalItemsTracked: number;
  totalQuantityOnHand: string;
  totalQuantityReserved: string;
  totalQuantityAvailable: string;
  lowStockCount: number;
  outOfStockCount: number;
  inTransitQuantity: string;
  quarantinedQuantity: string;
  damagedQuantity: string;
}

export interface PaginatedStockBalancesResponse {
  data: StockBalanceDTO[];
  pagination: {
    page: number;
    pageSize: number;
    totalRecords: number;
    totalPages: number;
  };
  kpi: StockKPISummary;
}

export interface IStockBalancesService {
  /**
   * Query filtered, paginated stock balances with facility scoping
   */
  getStockBalances(filter: StockBalanceFilter, actorEmployeeId?: string): Promise<PaginatedStockBalancesResponse>;

  /**
   * Get operational KPI summary for stock balances dashboard
   */
  getStockKPISummary(warehouseId?: string, branchId?: string, actorEmployeeId?: string): Promise<StockKPISummary>;
}

