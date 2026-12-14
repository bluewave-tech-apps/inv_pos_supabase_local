/**
 * Receipt Reversal Server Functions & API
 * Feature: 008-purchase-order-receiving
 * @module modules/purchasing/api/receipt-reversals.api
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { AuthGuardError, requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server';
import { ReceiptReversalService } from '../services/receipt-reversal.service';
import { CreateReceiptReversalRequestSchema } from '../schemas/receipt-reversal.schema';

const getReversalService = () => new ReceiptReversalService();

/**
 * Create and post a compensating goods receipt reversal
 */
export const createReceiptReversalServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => CreateReceiptReversalRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'purchasing.receipt.reverse',
      isMutation: true,
    });
    return await getReversalService().createAndPostReversal(
      {
        ...data,
        companyId: ctx.companyId.toString(),
      },
      ctx.employeeId.toString()
    );
  });

/**
 * Get reversal history for a specific purchase receipt
 */
export const getReversalsForReceiptServerFn = createServerFn({ method: 'GET' })
  .validator((receiptId: unknown) => z.string().min(1).parse(receiptId))
  .handler(async ({ data: receiptId }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'purchasing.receipt.view',
    });
    const receipt = await prisma.purchaseReceipt.findFirst({
      where: { id: BigInt(receiptId), companyId: ctx.companyId },
      select: { id: true },
    });
    if (!receipt) {
      throw new AuthGuardError('FORBIDDEN: Purchase receipt not found in your company.', 403, 'FORBIDDEN');
    }
    return await getReversalService().getReversalsForReceipt(receiptId);
  });

