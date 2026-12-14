/**
 * Sales Payments & Multi-Invoice Allocation Server Functions
 * Feature: 016-sales-management (T056)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { AuthGuardError, requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server';
import { salesPaymentAllocationService } from '../services/sales-payment-allocation.service';
import { AllocatePaymentRequestSchema } from '../schemas/sales.schema';

export const getOrderPaymentSummaryServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => z.object({ salesOrderId: z.string().min(1) }).parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'sales.payments.view',
    });
    const owned = await prisma.salesOrder.findFirst({
      where: { id: BigInt(data.salesOrderId), companyId: ctx.companyId },
      select: { id: true },
    });
    if (!owned) {
      throw new AuthGuardError('FORBIDDEN: Sales order not found in your company.', 403, 'FORBIDDEN');
    }
    return await salesPaymentAllocationService.getOrderPaymentSummary(
      data.salesOrderId,
      ctx.employeeId.toString()
    );
  });

export const allocatePaymentToInvoicesServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => AllocatePaymentRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'sales.payments.allocate',
      isMutation: true,
    });
    return await salesPaymentAllocationService.allocatePayment(
      data,
      ctx.employeeId.toString()
    );
  });

export const collectAndAllocateInvoicePaymentServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    z
      .object({
        branchId: z.string().min(1),
        customerId: z.string().min(1),
        paymentMethod: z.enum([
          'CASH',
          'CARD',
          'BANK_TRANSFER',
          'MOBILE_WALLET',
          'STORE_CREDIT',
          'OTHER',
        ]),
        amount: z.string().refine((v) => !isNaN(Number(v)) && Number(v) > 0),
        paymentReference: z.string().optional(),
        idempotencyKey: z.string().min(4),
        allocations: z
          .array(
            z.object({
              salesInvoiceId: z.string().min(1),
              allocatedAmount: z.string(),
            })
          )
          .min(1),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['sales.payments.collect', 'sales.payments.allocate'],
      branchId: data.branchId,
      isMutation: true,
    });
    return await salesPaymentAllocationService.collectAndAllocatePayment(
      {
        companyId: ctx.companyId.toString(),
        ...data,
      },
      ctx.employeeId.toString()
    );
  });
