/**
 * Stock Balances & Dashboard Server Functions
 * Feature: 007-stock-balance-engine (US10 / T067, US11 / T071)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { getTenantContext } from '@/modules/products/api/tenant-context.server';
import { authorizeOperation } from '@/modules/rbac/services/operation-authorizer.server';
import { StockBalancesService } from '../services/stock-balances.service';
import {
  StockBalanceDimensionsQuerySchema,
  StockBalanceFilterSchema,
} from '../schemas/stock-balance.schema';

const stockBalancesService = new StockBalancesService();

/**
 * Retrieve paginated stock balances with facility scoping & KPI aggregates
 */
export const getStockBalancesServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => StockBalanceFilterSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    await authorizeOperation({
      requiredPermission: 'inventory.stock.view',
      employeeId: ctx.employeeId?.toString(),
      throwOnDenied: true,
    });

    return await stockBalancesService.getStockBalances(
      {
        ...data,
        companyId: ctx.companyId.toString(),
      },
      ctx.employeeId?.toString()
    );
  });

/**
 * Real-time KPI summary counter for dashboard cards
 */
export const getStockKPISummaryServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        warehouseId: z.string().optional(),
      })
      .optional()
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    await authorizeOperation({
      requiredPermission: 'inventory.stock.view',
      employeeId: ctx.employeeId?.toString(),
      throwOnDenied: true,
    });

    return await stockBalancesService.getStockKPISummary(
      ctx.companyId.toString(),
      data?.warehouseId,
      ctx.employeeId?.toString()
    );
  });

/**
 * Stream/export CSV of stock balance records
 */
export const exportStockBalancesCsvServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => StockBalanceFilterSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    await authorizeOperation({
      requiredPermission: 'inventory.stock.view',
      employeeId: ctx.employeeId?.toString(),
      throwOnDenied: true,
    });

    return await stockBalancesService.exportStockBalancesCsv(
      {
        ...data,
        companyId: ctx.companyId.toString(),
      },
      ctx.employeeId?.toString()
    );
  });

/**
 * Retrieve granular bin location, batch, serial, and reorder policy dimensions for a stock record
 */
export const getStockBalanceDimensionsServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => StockBalanceDimensionsQuerySchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    await authorizeOperation({
      requiredPermission: 'inventory.stock.view',
      employeeId: ctx.employeeId?.toString(),
      throwOnDenied: true,
    });

    return await stockBalancesService.getStockBalanceDimensions(
      ctx.companyId.toString(),
      data.inventoryItemId,
      data.warehouseId,
      ctx.employeeId?.toString()
    );
  });

/**
 * Retrieve real-time available stock for an item + warehouse (+ optional bin)
 */
export const getStockAvailabilityServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        inventoryItemId: z.string().min(1),
        warehouseId: z.string().min(1),
        locationId: z.string().optional(),
        mode: z.enum(['RESERVATION', 'DISPATCH']).optional(),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    await authorizeOperation({
      requiredPermission: 'inventory.stock.view',
      employeeId: ctx.employeeId?.toString(),
      throwOnDenied: true,
    });

    return await stockBalancesService.getStockAvailability({
      companyId: ctx.companyId.toString(),
      inventoryItemId: data.inventoryItemId,
      warehouseId: data.warehouseId,
      locationId: data.locationId,
      mode: data.mode,
      actorEmployeeId: ctx.employeeId?.toString(),
    });
  });

/**
 * List active branches authorized for the current user's stock scope
 */
export const listBranchesForStockServerFn = createServerFn({ method: 'GET' }).handler(async () => {
  const ctx = await getTenantContext();
  await authorizeOperation({
    requiredPermission: 'inventory.stock.view',
    employeeId: ctx.employeeId?.toString(),
    throwOnDenied: true,
  });
  const scope = await stockBalancesService.resolveEmployeeFacilityScope(
    ctx.companyId,
    ctx.employeeId
  );

  if (!scope.isAllFacilities && scope.allowedWarehouseIds.length === 0) {
    return [];
  }

  const branches = await prisma.branch.findMany({
    where: {
      companyId: ctx.companyId,
      isActive: true,
      ...(!scope.isAllFacilities
        ? {
            warehouses: {
              some: {
                id: { in: scope.allowedWarehouseIds },
              },
            },
          }
        : {}),
    },
    select: {
      id: true,
      branchCode: true,
      name: true,
    },
    orderBy: { name: 'asc' },
  });

  return branches.map((b) => ({
    id: b.id.toString(),
    branchCode: b.branchCode,
    name: b.name,
  }));
});

