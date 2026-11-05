/**
 * Retail Store Sellable Inventory Availability API Contracts
 * Dynamic aggregation from active, approved store-to-warehouse assignments.
 * 
 * Branch: 007-stock-balance-engine
 */

import { z } from 'zod';

export const StoreAvailabilityQuerySchema = z.object({
  storeId: z.string().min(1, 'Store ID is required'),
  inventoryItemIds: z.array(z.string()).optional(),
  productVariantIds: z.array(z.string()).optional(),
  includeWarehouseBreakdown: z.boolean().default(true),
});
export type StoreAvailabilityQuery = z.infer<typeof StoreAvailabilityQuerySchema>;

export interface WarehouseStockContribution {
  warehouseId: string;
  warehouseCode: string;
  warehouseName: string;
  priority: number;
  quantityOnHand: string;
  quantityReserved: string;
  quantityAvailable: string;
}

export interface ItemStoreAvailability {
  inventoryItemId: string;
  inventoryCode: string;
  productVariantId: string;
  stockUomName: string;
  totalStoreAvailable: string;
  totalStoreOnHand: string;
  totalStoreReserved: string;
  warehouseBreakdown?: WarehouseStockContribution[];
}

export interface StoreAvailabilityResponse {
  storeId: string;
  storeName: string;
  queriedAt: string;
  authorizedWarehousesCount: number;
  items: ItemStoreAvailability[];
}

/**
 * Order Allocation & Routing request
 */
export const StoreOrderAllocationRequestSchema = z.object({
  storeId: z.string().min(1),
  orderReference: z.string().min(1).max(100),
  items: z.array(
    z.object({
      inventoryItemId: z.string().min(1),
      quantity: z.string().regex(/^\d+(\.\d{1,4})?$/),
    })
  ).min(1),
  requireFullAllocation: z.boolean().default(true),
});
export type StoreOrderAllocationRequest = z.infer<typeof StoreOrderAllocationRequestSchema>;

export interface WarehouseSplitAllocation {
  warehouseId: string;
  warehouseName: string;
  priority: number;
  allocatedQuantity: string;
}

export interface ItemAllocationPlan {
  inventoryItemId: string;
  requestedQuantity: string;
  totalAllocatedQuantity: string;
  isFullyAllocated: boolean;
  unallocatedQuantity: string;
  splits: WarehouseSplitAllocation[];
}

export interface StoreOrderAllocationPlan {
  storeId: string;
  orderReference: string;
  canFulfillCompletely: boolean;
  allocations: ItemAllocationPlan[];
}

export interface IStoreAvailabilityService {
  /**
   * Get dynamic sellable stock availability for a retail store
   */
  getStoreAvailability(query: StoreAvailabilityQuery): Promise<StoreAvailabilityResponse>;

  /**
   * Calculate optimal warehouse priority-based routing and split allocation plan
   */
  calculateAllocationPlan(request: StoreOrderAllocationRequest): Promise<StoreOrderAllocationPlan>;
}

