/**
 * Server Functions for Inventory Ledger & Financial Payment Reconciliation
 * Feature: 010-transactions-management (US11: T076)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { ACTIVE_NON_DELETED_WAREHOUSE_WHERE } from '@/modules/warehouse/utils/warehouse-filters';
import { getTenantContext } from '@/modules/products/api/tenant-context.server';
import { authorizeOperation } from '@/modules/rbac/services/operation-authorizer.server';
import { reconciliationService } from '../services/reconciliation.service';

export const listReconciliationWarehousesServerFn = createServerFn({ method: 'GET' })
  .handler(async () => {
    const ctx = await getTenantContext();
    await authorizeOperation({
      requiredPermission: 'transactions.reconciliation.view',
      employeeId: ctx.employeeId ? ctx.employeeId.toString() : null,
      throwOnDenied: true,
    });

    const warehouses = await prisma.warehouse.findMany({
      where: {
        branch: { companyId: ctx.companyId, isActive: true },
        ...ACTIVE_NON_DELETED_WAREHOUSE_WHERE,
      },
      select: {
        id: true,
        name: true,
        warehouseCode: true,
        branch: { select: { name: true } },
      },
      orderBy: { name: 'asc' },
    });

    return warehouses.map((w) => ({
      id: w.id.toString(),
      name: w.name,
      warehouseCode: w.warehouseCode,
      branchName: w.branch.name,
    }));
  });

export const runInventoryLedgerReconciliationServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      companyId: z.string().min(1).optional(),
      warehouseId: z.string().min(1),
      executedByEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    const auth = await authorizeOperation({
      requiredPermission: 'transactions.reconciliation.view',
      warehouseId: data.warehouseId,
      employeeId: ctx.employeeId ? ctx.employeeId.toString() : null,
      throwOnDenied: true,
    });

    return await reconciliationService.runInventoryLedgerReconciliation({
      companyId: ctx.companyId.toString(),
      warehouseId: data.warehouseId,
      executedByEmployeeId:
        auth.employeeId ||
        (ctx.employeeId ? ctx.employeeId.toString() : data.executedByEmployeeId),
    });
  });

export const runFinancialPaymentReconciliationServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      companyId: z.string().min(1).optional(),
      branchId: z.string().optional(),
    })
  )
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    await authorizeOperation({
      requiredPermission: 'transactions.reconciliation.view',
      branchId: data.branchId ?? null,
      employeeId: ctx.employeeId ? ctx.employeeId.toString() : null,
      throwOnDenied: true,
    });

    return await reconciliationService.runFinancialPaymentReconciliation({
      companyId: ctx.companyId.toString(),
      branchId: data.branchId,
    });
  });

