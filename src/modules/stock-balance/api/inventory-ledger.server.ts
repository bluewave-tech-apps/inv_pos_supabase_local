/**
 * Inventory Ledger Server Functions
 * Feature: 007-stock-balance-engine (US5 / T038) & 011-inventory-transfers
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { getTenantContext } from '@/modules/products/api/tenant-context.server';
import { authorizeOperation } from '@/modules/rbac/services/operation-authorizer.server';
import { logSecurityEvent } from '@/modules/rbac/services/audit.server';
import { InventoryLedgerService } from '../services/inventory-ledger.service';
import {
  InventoryLedgerEntryDetailQuerySchema,
  InventoryLedgerFilterSchema,
  ReconstructBalanceQuerySchema,
} from '../schemas/stock-balance.schema';

const ledgerService = new InventoryLedgerService();

/**
 * Authorize if actor holds ANY of the provided permission keys.
 */
async function authorizeAnyPermission(
  permissionKeys: string[],
  options: { throwOnDenied: boolean; warehouseId?: string | null; employeeId?: string | null }
): Promise<{ allowed: boolean; reason: string }> {
  let lastReason = 'Permission denied';
  for (const key of permissionKeys) {
    const res = await authorizeOperation({
      requiredPermission: key,
      warehouseId: options.warehouseId ?? undefined,
      employeeId: options.employeeId ?? undefined,
      throwOnDenied: false,
    });
    if (res.allowed) {
      return { allowed: true, reason: res.reason };
    }
    lastReason = res.reason;
  }

  if (options.throwOnDenied) {
    throw new Error(`FORBIDDEN: ${lastReason}`);
  }
  return { allowed: false, reason: lastReason };
}

/**
 * Retrieve immutable inventory ledger entries with composite keyset pagination & ABAC scoping
 */
export const getInventoryLedgerEntriesServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => InventoryLedgerFilterSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();

    await authorizeAnyPermission(['inventory.movements.view', 'inventory.stock.view'], {
      throwOnDenied: true,
      warehouseId: data.warehouseId,
      employeeId: ctx.employeeId?.toString(),
    });

    const costAuth = await authorizeAnyPermission(
      ['inventory.stock.view_cost', 'transfers.cost.view', 'inventory.audit.view'],
      {
        throwOnDenied: false,
        employeeId: ctx.employeeId?.toString(),
      }
    );

    return await ledgerService.getLedgerEntries(
      {
        ...data,
        companyId: data.companyId || ctx.companyId.toString(),
      },
      ctx.employeeId?.toString(),
      { canViewCost: costAuth.allowed }
    );
  });

/**
 * Retrieve KPI summary and live In-Transit SLA metrics for the active ledger filters
 */
export const getInventoryLedgerSummaryServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => InventoryLedgerFilterSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();

    await authorizeAnyPermission(['inventory.movements.view', 'inventory.stock.view'], {
      throwOnDenied: true,
      warehouseId: data.warehouseId,
      employeeId: ctx.employeeId?.toString(),
    });

    const costAuth = await authorizeAnyPermission(
      ['inventory.stock.view_cost', 'transfers.cost.view', 'inventory.audit.view'],
      {
        throwOnDenied: false,
        employeeId: ctx.employeeId?.toString(),
      }
    );

    return await ledgerService.getLedgerSummary(
      {
        ...data,
        companyId: data.companyId || ctx.companyId.toString(),
      },
      ctx.employeeId?.toString(),
      { canViewCost: costAuth.allowed }
    );
  });

/**
 * Retrieve full Audit Drawer details for a single immutable ledger entry
 */
export const getInventoryLedgerEntryDetailServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => InventoryLedgerEntryDetailQuerySchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();

    await authorizeAnyPermission(['inventory.movements.view', 'inventory.stock.view'], {
      throwOnDenied: true,
      employeeId: ctx.employeeId?.toString(),
    });

    const costAuth = await authorizeAnyPermission(
      ['inventory.stock.view_cost', 'transfers.cost.view', 'inventory.audit.view'],
      {
        throwOnDenied: false,
        employeeId: ctx.employeeId?.toString(),
      }
    );

    return await ledgerService.getLedgerEntryDetail(
      data.entryId,
      ctx.companyId.toString(),
      ctx.employeeId?.toString(),
      { canViewCost: costAuth.allowed }
    );
  });

/**
 * Reconstruct point-in-time stock balance as of a given timestamp
 */
export const reconstructHistoricalBalanceServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => ReconstructBalanceQuerySchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();

    await authorizeAnyPermission(['inventory.movements.view', 'inventory.stock.view'], {
      throwOnDenied: true,
      employeeId: ctx.employeeId?.toString(),
    });

    return await ledgerService.reconstructHistoricalBalance(data, ctx.employeeId?.toString());
  });

/**
 * Export filtered & ABAC-scoped ledger entries to UTF-8 BOM CSV
 */
export const exportInventoryLedgerCsvServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => InventoryLedgerFilterSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();

    await authorizeAnyPermission(['inventory.movements.export', 'inventory.audit.view'], {
      throwOnDenied: true,
      warehouseId: data.warehouseId,
      employeeId: ctx.employeeId?.toString(),
    });

    const costAuth = await authorizeAnyPermission(
      ['inventory.stock.view_cost', 'transfers.cost.view', 'inventory.audit.view'],
      {
        throwOnDenied: false,
        employeeId: ctx.employeeId?.toString(),
      }
    );

    const exportRes = await ledgerService.exportLedgerCsv(
      {
        ...data,
        companyId: data.companyId || ctx.companyId.toString(),
      },
      ctx.employeeId?.toString(),
      { canViewCost: costAuth.allowed }
    );

    await logSecurityEvent({
      actorAuthId: ctx.userId,
      actorEmployeeId: ctx.employeeId,
      eventType: 'DOCUMENT_APPROVED',
      targetEntityType: 'DOCUMENT',
      targetEntityId: exportRes.filename,
      newValues: {
        action: 'INVENTORY_LEDGER_CSV_EXPORT',
        rowCount: exportRes.rowCount,
        costIncluded: costAuth.allowed,
        filters: {
          warehouseId: data.warehouseId ?? null,
          category: data.category ?? null,
          transactionType: data.transactionType ?? null,
          transitView: data.transitView ?? null,
        },
      },
      reason: 'Stock Ledger & Movements CSV export',
    });

    return exportRes;
  });

/**
 * List active batches for an inventory item (used by Manual Stock Adjustment Modal)
 */
export const listBatchesForItemServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        inventoryItemId: z.string().min(1),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();

    await authorizeAnyPermission(
      ['inventory.movements.view', 'inventory.stock.view', 'inventory.adjustments.create'],
      {
        throwOnDenied: true,
        employeeId: ctx.employeeId?.toString(),
      }
    );

    const batches = await prisma.inventoryBatch.findMany({
      where: {
        companyId: ctx.companyId,
        inventoryItemId: BigInt(data.inventoryItemId),
        status: { in: ['ACTIVE', 'QUARANTINED'] },
      },
      select: {
        id: true,
        batchNumber: true,
        expiryDate: true,
        status: true,
      },
      orderBy: [{ expiryDate: 'asc' }, { id: 'desc' }],
      take: 100,
    });

    return batches.map((b) => ({
      id: b.id.toString(),
      batchNumber: b.batchNumber,
      expiryDate: b.expiryDate ? b.expiryDate.toISOString() : null,
      status: b.status,
    }));
  });
