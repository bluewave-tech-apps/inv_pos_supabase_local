/**
 * Server Functions for Inventory Ledger & Financial Payment Reconciliation
 * Feature: 010-transactions-management (US11: T076)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { reconciliationService } from '../services/reconciliation.service';

export const runInventoryLedgerReconciliationServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    z.object({
      companyId: z.string().min(1),
      warehouseId: z.string().min(1),
      executedByEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data }) => {
    return await reconciliationService.runInventoryLedgerReconciliation(data);
  });

export const runFinancialPaymentReconciliationServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    z.object({
      companyId: z.string().min(1),
      branchId: z.string().optional(),
    })
  )
  .handler(async ({ data }) => {
    return await reconciliationService.runFinancialPaymentReconciliation(data);
  });

