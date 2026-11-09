/**
 * Receipt Reversal Server Functions & API
 * Feature: 008-purchase-order-receiving
 * @module modules/purchasing/api/receipt-reversals.api
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { getTenantContext } from '@/modules/products/api/tenant-context.server';
import { ReceiptReversalService } from '../services/receipt-reversal.service';
import { CreateReceiptReversalRequestSchema } from '../schemas/receipt-reversal.schema';

const getReversalService = () => new ReceiptReversalService();

/**
 * Create and post a compensating goods receipt reversal
 */
export const createReceiptReversalServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => CreateReceiptReversalRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    return await getReversalService().createAndPostReversal(
      {
        ...data,
        companyId: ctx.companyId.toString(),
      },
      ctx.employeeId ? ctx.employeeId.toString() : undefined
    );
  });

/**
 * Get reversal history for a specific purchase receipt
 */
export const getReversalsForReceiptServerFn = createServerFn({ method: 'GET' })
  .validator((receiptId: unknown) => z.string().min(1).parse(receiptId))
  .handler(async ({ data: receiptId }) => {
    return await getReversalService().getReversalsForReceipt(receiptId);
  });

