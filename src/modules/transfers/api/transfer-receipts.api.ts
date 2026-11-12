/**
 * TanStack Start Server Functions: Transfer Receiving & Stock Intake
 * Feature: 011-inventory-transfers (US5: T044)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { PostTransferReceiptSchema } from '../schemas/transfer-receiving.schema';

function serializeBigInt<T>(obj: T): T {
  return JSON.parse(
    JSON.stringify(obj, (_key, value) => (typeof value === 'bigint' ? value.toString() : value))
  ) as T;
}

export const postTransferReceiptFn = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => PostTransferReceiptSchema.parse(data))
  .handler(async ({ data }) => {
    const { transferReceivingService } = await import('../services/transfer-receiving.service');
    const res = await transferReceivingService.postReceipt(data);
    return serializeBigInt(res);
  });

export const listReceiptsByTransferFn = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) =>
    z
      .object({
        companyId: z.union([z.string(), z.number()]).transform(String),
        transferId: z.union([z.string(), z.number()]).transform(String),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    const { transferReceivingService } = await import('../services/transfer-receiving.service');
    const res = await transferReceivingService.listReceiptsByTransfer(
      data.companyId,
      data.transferId
    );
    return serializeBigInt(res);
  });

