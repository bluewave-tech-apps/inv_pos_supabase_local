/**
 * TanStack Start Server Functions: Transfer Receiving & Stock Intake
 * Feature: 011-inventory-transfers (US5: T044)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server';
import { PostTransferReceiptSchema } from '../schemas/transfer-receiving.schema';

function serializeBigInt<T>(obj: T): T {
  return JSON.parse(
    JSON.stringify(obj, (_key, value) => (typeof value === 'bigint' ? value.toString() : value))
  ) as T;
}

export const postTransferReceiptFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => PostTransferReceiptSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'transfers.receiving.post' });
    const { transferReceivingService } = await import('../services/transfer-receiving.service');
    const res = await transferReceivingService.postReceipt({
      ...data,
      companyId: ctx.companyId.toString(),
      receivedByEmployeeId: ctx.employeeId.toString(),
    });
    return serializeBigInt(res);
  });

export const listReceiptsByTransferFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        companyId: z.union([z.string(), z.number()]).transform(String).optional(),
        transferId: z.union([z.string(), z.number()]).transform(String),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'transfers.receiving.view' });
    const { transferReceivingService } = await import('../services/transfer-receiving.service');
    const res = await transferReceivingService.listReceiptsByTransfer(
      ctx.companyId.toString(),
      data.transferId
    );
    return serializeBigInt(res);
  });

