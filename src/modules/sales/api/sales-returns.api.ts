/**
 * Sales Returns Reconciliation Server Functions
 * Feature: 016-sales-management (T064)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { AuthGuardError, requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server';
import { salesReturnReconciliationService } from '../services/sales-return-reconciliation.service';

export const getInvoiceReturnSummaryServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => z.object({ salesInvoiceId: z.string().min(1) }).parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['returns.sales.list', 'sales.invoices.view'],
    });
    const owned = await prisma.salesInvoice.findFirst({
      where: { id: BigInt(data.salesInvoiceId), companyId: ctx.companyId },
      select: { id: true },
    });
    if (!owned) {
      throw new AuthGuardError('FORBIDDEN: Sales invoice not found in your company.', 403, 'FORBIDDEN');
    }
    return await salesReturnReconciliationService.getInvoiceReturnSummary(
      data.salesInvoiceId
    );
  });

export const createAndReconcileInvoiceReturnServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    z
      .object({
        salesInvoiceId: z.string().min(1),
        refundMode: z.enum([
          'STORE_CREDIT',
          'CASH_REFUND',
          'BANK_REFUND',
          'REPLACE_EXCHANGE',
        ]),
        idempotencyKey: z.string().min(4),
        lines: z
          .array(
            z.object({
              salesInvoiceLineId: z.string().min(1),
              quantity: z.string().refine((v) => Number(v) > 0),
              condition: z.enum([
                'GOOD',
                'DAMAGED',
                'DEFECTIVE',
                'QUARANTINE',
                'EXPIRED',
                'MISSING_PARTS',
              ]),
              disposition: z.enum([
                'RESTOCK_SELLABLE',
                'RESTOCK_DAMAGED',
                'MOVE_TO_QUARANTINE',
                'RETURN_TO_SUPPLIER',
                'WRITE_OFF_PENDING',
                'SCRAP_AFTER_APPROVAL',
              ]),
              destinationWarehouseId: z.string().optional(),
              reasonNotes: z.string().optional().nullable(),
            })
          )
          .min(1),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['returns.sales.new', 'pos.return.create'],
      isMutation: true,
    });
    const owned = await prisma.salesInvoice.findFirst({
      where: { id: BigInt(data.salesInvoiceId), companyId: ctx.companyId },
      select: { id: true },
    });
    if (!owned) {
      throw new AuthGuardError('FORBIDDEN: Sales invoice not found in your company.', 403, 'FORBIDDEN');
    }
    return await salesReturnReconciliationService.createAndReconcileFromInvoice(
      data,
      ctx.employeeId.toString()
    );
  });
