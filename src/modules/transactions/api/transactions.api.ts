/**
 * Server Functions for Unified Enterprise Transactions Dashboard, Lineage Tree & Reversals
 * Feature: 010-transactions-management (US10: T071)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { getTenantContext } from '@/modules/products/api/tenant-context.server';
import { authorizeOperation } from '@/modules/rbac/services/operation-authorizer.server';
import { transactionsQueryService } from '../services/transactions-query.service';
import { transactionReversalService } from '../services/transaction-reversal.service';

export const queryUnifiedTransactionsServerFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      companyId: z.string().min(1).optional(),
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
    const ctx = await getTenantContext();
    await authorizeOperation({
      requiredPermission: 'transactions.transaction.view',
      branchId: data.branchId ?? null,
      employeeId: ctx.employeeId ? ctx.employeeId.toString() : null,
      throwOnDenied: true,
    });

    return await transactionsQueryService.queryUnifiedTransactions({
      ...data,
      companyId: ctx.companyId.toString(),
    });
  });

export const getSalesInvoiceLineageTreeServerFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      companyId: z.string().min(1).optional(),
      salesInvoiceId: z.string().min(1),
    })
  )
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    await authorizeOperation({
      requiredPermission: 'transactions.transaction.view',
      employeeId: ctx.employeeId ? ctx.employeeId.toString() : null,
      throwOnDenied: true,
    });

    return await transactionsQueryService.getSalesInvoiceLineageTree(
      ctx.companyId.toString(),
      data.salesInvoiceId
    );
  });

export const reverseSalesInvoiceServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      salesInvoiceId: z.string().min(1),
      reversalReason: z.string().min(5),
      authorizedByEmployeeId: z.string().min(1).optional(),
      idempotencyKey: z.string().min(4),
    })
  )
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    const auth = await authorizeOperation({
      requiredPermission: 'transactions.transaction.reverse',
      employeeId: ctx.employeeId ? ctx.employeeId.toString() : null,
      throwOnDenied: true,
    });

    const actorEmployeeId =
      auth.employeeId ||
      (ctx.employeeId ? ctx.employeeId.toString() : data.authorizedByEmployeeId);

    if (!actorEmployeeId) {
      throw new Error('UNAUTHORIZED: Active employee context is required for transaction reversal.');
    }

    return await transactionReversalService.reverseSalesInvoice({
      salesInvoiceId: data.salesInvoiceId,
      reversalReason: data.reversalReason,
      authorizedByEmployeeId: actorEmployeeId,
      idempotencyKey: data.idempotencyKey,
    });
  });

