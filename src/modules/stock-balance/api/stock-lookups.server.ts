/**
 * Stock Transactions & Balance Lookups Server Functions
 * Feature: 007-stock-balance-engine
 */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getTenantContext } from "@/modules/products/api/tenant-context.server";
import { authorizeOperation } from "@/modules/rbac/services/operation-authorizer.server";
import {
  searchInventoryItemsLookup,
  listCategoriesForStock,
  listWarehouseLocations,
} from "../services/stock-lookups.service";
import type {
  InventoryItemLookupDTO,
  StockCategoryLookupDTO,
  WarehouseLocationLookupDTO,
} from "../types/stock-lookups.types";

/**
 * Server Function: High-performance inventory items lookup with search, category filter, and rich metadata
 */
export const searchInventoryItemsLookupServerFn = createServerFn({
  method: "GET",
})
  .validator((data: unknown) =>
    z
      .object({
        search: z.string().optional(),
        categoryId: z.string().optional(),
        limit: z.number().int().min(1).max(500).default(100),
      })
      .optional()
      .parse(data),
  )
  .handler(async ({ data }): Promise<InventoryItemLookupDTO[]> => {
    const ctx = await getTenantContext();
    await authorizeOperation({
      requiredPermission: "inventory.stock.view",
      employeeId: ctx.employeeId?.toString(),
      throwOnDenied: true,
    });

    return searchInventoryItemsLookup(ctx.companyId, data);
  });

/**
 * Server Function: List active product categories for category filter chips
 */
export const listCategoriesForStockServerFn = createServerFn({
  method: "GET",
}).handler(async (): Promise<StockCategoryLookupDTO[]> => {
  const ctx = await getTenantContext();
  await authorizeOperation({
    requiredPermission: "inventory.stock.view",
    employeeId: ctx.employeeId?.toString(),
    throwOnDenied: true,
  });

  return listCategoriesForStock(ctx.companyId);
});

/**
 * Server Function: List warehouse locations optionally filtered by warehouseId
 */
export const listWarehouseLocationsServerFn = createServerFn({ method: "GET" })
  .validator((data: unknown) =>
    z
      .object({
        warehouseId: z.string().optional(),
      })
      .optional()
      .parse(data),
  )
  .handler(async ({ data }): Promise<WarehouseLocationLookupDTO[]> => {
    const ctx = await getTenantContext();
    await authorizeOperation({
      requiredPermission: "inventory.stock.view",
      employeeId: ctx.employeeId?.toString(),
      throwOnDenied: true,
    });

    return listWarehouseLocations(ctx.companyId, data?.warehouseId);
  });
