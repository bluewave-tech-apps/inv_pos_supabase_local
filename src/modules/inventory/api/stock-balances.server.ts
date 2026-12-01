/**
 * Stock Balances & Dashboard Server Functions
 * Feature: 007-stock-balance-engine (US10 / T067, US11 / T071)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { getTenantContext } from '@/modules/products/api/tenant-context.server';
import { authorizeOperation } from '@/modules/rbac/services/operation-authorizer.server';
import { StockBalancesService } from '../services/stock-balances.service';
import { StockBalanceFilterSchema } from '../schemas/stock-balance.schema';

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

