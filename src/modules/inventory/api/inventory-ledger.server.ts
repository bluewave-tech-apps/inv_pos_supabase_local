/**
 * Inventory Ledger Server Functions
 * Feature: 007-stock-balance-engine (US5 / T038)
 */

import { createServerFn } from '@tanstack/react-start';
import { getTenantContext } from '@/modules/products/api/tenant-context.server';
import { authorizeOperation } from '@/modules/rbac/services/operation-authorizer.server';
import { InventoryLedgerService } from '../services/inventory-ledger.service';
import {
  InventoryLedgerFilterSchema,
  ReconstructBalanceQuerySchema,
} from '../schemas/stock-balance.schema';

const ledgerService = new InventoryLedgerService();

/**
 * Retrieve immutable inventory ledger entries with keyset pagination
 */
export const getInventoryLedgerEntriesServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => InventoryLedgerFilterSchema.parse(data))
  .handler(async ({ data }) => {
    await authorizeOperation({
      requiredPermission: 'inventory.stock.view',
      throwOnDenied: false,
    });

    const ctx = await getTenantContext();
    return await ledgerService.getLedgerEntries(
      {
        ...data,
        companyId: data.companyId || ctx.companyId.toString(),
      },
      ctx.employeeId?.toString()
    );
  });

/**
 * Reconstruct point-in-time stock balance as of a given timestamp
 */
export const reconstructHistoricalBalanceServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => ReconstructBalanceQuerySchema.parse(data))
  .handler(async ({ data }) => {
    await authorizeOperation({
      requiredPermission: 'inventory.stock.view',
      throwOnDenied: false,
    });

    const ctx = await getTenantContext();
    return await ledgerService.reconstructHistoricalBalance(data, ctx.employeeId?.toString());
  });

