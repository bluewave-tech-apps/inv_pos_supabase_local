/**
 * Stock Reconciliations Server Functions
 * Feature: 007-stock-balance-engine (US8 / T055)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { getTenantContext } from '@/modules/products/api/tenant-context.server';
import { authorizeOperation } from '@/modules/rbac/services/operation-authorizer.server';
import { StockReconciliationsService } from '../services/stock-reconciliations.service';
import {
  StartReconciliationRequestSchema,
  SubmitReconciliationCountsRequestSchema,
  ApproveReconciliationAdjustmentRequestSchema,
} from '../schemas/stock-reconciliation.schema';

const reconService = new StockReconciliationsService();

/**
 * Initiate an automated mathematical reconciliation audit run
 */
export const startStockReconciliationServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => StartReconciliationRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    await authorizeOperation({
      requiredPermission: 'inventory.stock.view',
      employeeId: ctx.employeeId?.toString(),
      throwOnDenied: true,
    });

    return await reconService.startReconciliation(
      {
        ...data,
        companyId: ctx.companyId.toString(),
      },
      ctx.employeeId?.toString()
    );
  });

/**
 * Submit physical cycle count quantities
 */
export const submitPhysicalCountsServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => SubmitReconciliationCountsRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    await authorizeOperation({
      requiredPermission: 'inventory.stock.view',
      employeeId: ctx.employeeId?.toString(),
      throwOnDenied: true,
    });

    return await reconService.submitPhysicalCounts(data, ctx.employeeId?.toString());
  });

/**
 * Formally approve and post an authorized STOCK_RECONCILIATION adjustment transaction
 */
export const approveReconciliationAdjustmentServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => ApproveReconciliationAdjustmentRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    await authorizeOperation({
      requiredPermission: 'inventory.stock.view',
      employeeId: ctx.employeeId?.toString(),
      throwOnDenied: true,
    });

    return await reconService.approveAndPostAdjustment(data, ctx.employeeId?.toString());
  });

/**
 * List reconciliation runs
 */
export const listStockReconciliationsServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        warehouseId: z.string().optional(),
        status: z.string().optional(),
        page: z.number().int().min(1).default(1),
        pageSize: z.number().int().min(1).max(100).default(20),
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

    return await reconService.listReconciliations(
      {
        ...data,
        companyId: ctx.companyId.toString(),
      },
      ctx.employeeId?.toString()
    );
  });

/**
 * Get single reconciliation details
 */
export const getStockReconciliationByIdServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => z.object({ id: z.string().min(1) }).parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    await authorizeOperation({
      requiredPermission: 'inventory.stock.view',
      employeeId: ctx.employeeId?.toString(),
      throwOnDenied: true,
    });

    return await reconService.getReconciliationById(data.id, ctx.employeeId?.toString());
  });

