/**
 * Real-Time Store Availability & Order Routing Service
 * Feature: 007-stock-balance-engine (US2 / T017)
 */

import Decimal from 'decimal.js';
import { prisma } from '@/lib/db/prisma';
import {
  StoreAvailabilityQuerySchema,
  StoreOrderAllocationRequestSchema,
} from '../schemas/stock-balance.schema';
import type {
  StoreAvailabilityResponse,
  StoreOrderAllocationPlan,
  WarehouseStockContribution,
  ItemStoreAvailability,
  ItemAllocationPlan,
  WarehouseSplitAllocation,
} from '../types/stock-balance.types';

export class StoreAvailabilityService {
  /**
   * Dynamically aggregate sellable stock availability for a retail store
   */
  async getStoreAvailability(queryInput: {
    storeId: string;
    inventoryItemIds?: string[];
    productVariantIds?: string[];
    includeWarehouseBreakdown?: boolean;
  }): Promise<StoreAvailabilityResponse> {
    const query = StoreAvailabilityQuerySchema.parse(queryInput);
    const now = new Date();

    // 1. Fetch store metadata
    const store = await prisma.store.findUnique({
      where: { id: query.storeId },
      select: { id: true, name: true, storeCode: true },
    });

    if (!store) {
      throw new Error(`Store with ID ${query.storeId} not found.`);
    }

    // 2. Query authorized, active, and approved warehouse assignments
    const authorizedAssignments = await prisma.storeWarehouse.findMany({
      where: {
        storeId: query.storeId,
        isActive: true,
        canSell: true,
        approvalStatus: 'APPROVED',
        effectiveFrom: { lte: now },
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: now } }],
      },
      include: {
        warehouse: {
          select: {
            id: true,
            name: true,
            warehouseCode: true,
          },
        },
      },
      orderBy: { priority: 'asc' },
    });

    if (authorizedAssignments.length === 0) {
      return {
        storeId: store.id,
        storeName: store.name,
        queriedAt: now.toISOString(),
        authorizedWarehousesCount: 0,
        items: [],
      };
    }

    const warehouseIds = authorizedAssignments.map((a) => a.warehouseId);
    const warehousePriorityMap = new Map<string, { priority: number; name: string; code: string }>();

    for (const a of authorizedAssignments) {
      warehousePriorityMap.set(a.warehouseId.toString(), {
        priority: a.priority,
        name: a.warehouse.name,
        code: a.warehouse.warehouseCode,
      });
    }

    // 3. Query stock balances across authorized warehouses with AVAILABLE status
    const itemFilter: any = {};
    if (query.inventoryItemIds && query.inventoryItemIds.length > 0) {
      itemFilter.id = { in: query.inventoryItemIds.map((id) => BigInt(id)) };
    }
    if (query.productVariantIds && query.productVariantIds.length > 0) {
      itemFilter.productVariantId = { in: query.productVariantIds.map((id) => BigInt(id)) };
    }

    const targetItems = await prisma.inventoryItem.findMany({
      where: itemFilter,
      select: {
        id: true,
        inventoryCode: true,
        productVariantId: true,
        stockUom: { select: { name: true } },
      },
    });

    if (targetItems.length === 0) {
      return {
        storeId: store.id,
        storeName: store.name,
        queriedAt: now.toISOString(),
        authorizedWarehousesCount: authorizedAssignments.length,
        items: [],
      };
    }

    const targetItemIds = targetItems.map((item) => item.id);

    const balances = await prisma.stockBalance.findMany({
      where: {
        inventoryItemId: { in: targetItemIds },
        warehouseId: { in: warehouseIds },
        stockStatus: 'AVAILABLE',
      },
    });

    // 4. Aggregate stock per inventory item
    const itemMap = new Map<string, ItemStoreAvailability>();

    for (const item of targetItems) {
      const itemIdStr = item.id.toString();
      itemMap.set(itemIdStr, {
        inventoryItemId: itemIdStr,
        inventoryCode: item.inventoryCode,
        productVariantId: item.productVariantId.toString(),
        stockUomName: item.stockUom.name,
        totalStoreAvailable: '0.0000',
        totalStoreOnHand: '0.0000',
        totalStoreReserved: '0.0000',
        warehouseBreakdown: query.includeWarehouseBreakdown ? [] : undefined,
      });
    }

    for (const bal of balances) {
      const itemIdStr = bal.inventoryItemId.toString();
      const whIdStr = bal.warehouseId.toString();
      const itemRecord = itemMap.get(itemIdStr);
      if (!itemRecord) continue;

      const onHand = new Decimal(bal.quantityOnHand.toString());
      const reserved = new Decimal(bal.quantityReserved.toString());
      const available = Decimal.max(0, onHand.minus(reserved));

      itemRecord.totalStoreOnHand = new Decimal(itemRecord.totalStoreOnHand).plus(onHand).toFixed(4);
      itemRecord.totalStoreReserved = new Decimal(itemRecord.totalStoreReserved).plus(reserved).toFixed(4);
      itemRecord.totalStoreAvailable = new Decimal(itemRecord.totalStoreAvailable).plus(available).toFixed(4);

      if (query.includeWarehouseBreakdown && itemRecord.warehouseBreakdown) {
        const whMeta = warehousePriorityMap.get(whIdStr);
        if (whMeta) {
          itemRecord.warehouseBreakdown.push({
            warehouseId: whIdStr,
            warehouseCode: whMeta.code,
            warehouseName: whMeta.name,
            priority: whMeta.priority,
            quantityOnHand: onHand.toFixed(4),
            quantityReserved: reserved.toFixed(4),
            quantityAvailable: available.toFixed(4),
          });
        }
      }
    }

    // Sort warehouse breakdown by priority for each item
    if (query.includeWarehouseBreakdown) {
      for (const itemRecord of itemMap.values()) {
        itemRecord.warehouseBreakdown?.sort((a, b) => a.priority - b.priority);
      }
    }

    return {
      storeId: store.id,
      storeName: store.name,
      queriedAt: now.toISOString(),
      authorizedWarehousesCount: authorizedAssignments.length,
      items: Array.from(itemMap.values()),
    };
  }

  /**
   * Calculate optimal warehouse priority-based routing and split allocation plan
   */
  async calculateAllocationPlan(requestInput: {
    storeId: string;
    orderReference: string;
    items: Array<{ inventoryItemId: string; quantity: string }>;
    requireFullAllocation?: boolean;
  }): Promise<StoreOrderAllocationPlan> {
    const request = StoreOrderAllocationRequestSchema.parse(requestInput);
    const now = new Date();

    // Fetch authorized warehouses ordered strictly by priority ascending
    const authorizedAssignments = await prisma.storeWarehouse.findMany({
      where: {
        storeId: request.storeId,
        isActive: true,
        canFulfill: true,
        approvalStatus: 'APPROVED',
        effectiveFrom: { lte: now },
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: now } }],
      },
      include: {
        warehouse: {
          select: {
            id: true,
            name: true,
            warehouseCode: true,
          },
        },
      },
      orderBy: { priority: 'asc' },
    });

    const warehouseIds = authorizedAssignments.map((a) => a.warehouseId);
    let canFulfillCompletely = true;
    const allocationPlans: ItemAllocationPlan[] = [];

    for (const reqItem of request.items) {
      const requestedQty = new Decimal(reqItem.quantity);
      let remainingToAllocate = new Decimal(reqItem.quantity);
      let totalAllocated = new Decimal(0);
      const splits: WarehouseSplitAllocation[] = [];

      // Query stock across authorized warehouses for this specific item
      const balances = await prisma.stockBalance.findMany({
        where: {
          inventoryItemId: BigInt(reqItem.inventoryItemId),
          warehouseId: { in: warehouseIds },
          stockStatus: 'AVAILABLE',
        },
      });

      const balanceByWarehouse = new Map<string, Decimal>();
      for (const b of balances) {
        const onHand = new Decimal(b.quantityOnHand.toString());
        const reserved = new Decimal(b.quantityReserved.toString());
        const available = Decimal.max(0, onHand.minus(reserved));
        const prev = balanceByWarehouse.get(b.warehouseId.toString()) || new Decimal(0);
        balanceByWarehouse.set(b.warehouseId.toString(), prev.plus(available));
      }

      // Allocate greedily by warehouse priority
      for (const assignment of authorizedAssignments) {
        if (remainingToAllocate.isZero()) break;

        const whIdStr = assignment.warehouseId.toString();
        const whAvailable = balanceByWarehouse.get(whIdStr) || new Decimal(0);

        if (whAvailable.isPositive()) {
          const allocQty = Decimal.min(remainingToAllocate, whAvailable);
          splits.push({
            warehouseId: whIdStr,
            warehouseName: assignment.warehouse.name,
            priority: assignment.priority,
            allocatedQuantity: allocQty.toFixed(4),
          });

          totalAllocated = totalAllocated.plus(allocQty);
          remainingToAllocate = remainingToAllocate.minus(allocQty);
        }
      }

      const isFullyAllocated = remainingToAllocate.isZero();
      if (!isFullyAllocated) {
        canFulfillCompletely = false;
      }

      allocationPlans.push({
        inventoryItemId: reqItem.inventoryItemId,
        requestedQuantity: requestedQty.toFixed(4),
        totalAllocatedQuantity: totalAllocated.toFixed(4),
        isFullyAllocated,
        unallocatedQuantity: remainingToAllocate.toFixed(4),
        splits,
      });
    }

    return {
      storeId: request.storeId,
      orderReference: request.orderReference,
      canFulfillCompletely,
      allocations: allocationPlans,
    };
  }
}

