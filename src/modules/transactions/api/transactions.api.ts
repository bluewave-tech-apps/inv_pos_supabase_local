/**
 * Server Functions for Unified Enterprise Transactions Dashboard, Lineage Tree & Reversals
 * Feature: 010-transactions-management (US10: T071)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { transactionsQueryService } from '../services/transactions-query.service';
import { transactionReversalService } from '../services/transaction-reversal.service';

export const queryUnifiedTransactionsServerFn = createServerFn({ method: 'GET' })
  .inputValidator(
    z.object({
      companyId: z.string().min(1),
      branchId: z.string().optional(),
      category: z
        .enum(['SALES', 'RETURN', 'PURCHASING', 'FINANCIAL', 'INVENTORY', 'TRANSFER'])
        .optional(),
      status: z.string().optional(),
      search: z.string().optional(),
      limit: z.number().int().positive().max(200).optional(),
    })
  )
  .handler(async ({ data }) => {
    return await transactionsQueryService.queryUnifiedTransactions(data);
  });

export const getSalesInvoiceLineageTreeServerFn = createServerFn({ method: 'GET' })
  .inputValidator(
    z.object({
      companyId: z.string().min(1),
      salesInvoiceId: z.string().min(1),
    })
  )
  .handler(async ({ data }) => {
    return await transactionsQueryService.getSalesInvoiceLineageTree(
      data.companyId,
      data.salesInvoiceId
    );
  });

export const reverseSalesInvoiceServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    z.object({
      salesInvoiceId: z.string().min(1),
      reversalReason: z.string().min(5),
      authorizedByEmployeeId: z.string().min(1),
      idempotencyKey: z.string().min(4),
    })
  )
  .handler(async ({ data }) => {
    return await transactionReversalService.reverseSalesInvoice(data);
  });

