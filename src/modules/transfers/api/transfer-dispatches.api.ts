/**
 * TanStack Start Server Functions: Transfer Dispatches
 * Feature: 011-inventory-transfers (US4: T037)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server';
import { PostTransferDispatchSchema } from '../schemas/transfer-dispatch.schema';

function serializeBigInt<T>(obj: T): T {
  return JSON.parse(
    JSON.stringify(obj, (_key, value) => (typeof value === 'bigint' ? value.toString() : value))
  ) as T;
}

export const postTransferDispatchFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => PostTransferDispatchSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'transfers.dispatch.post' });
    const { transferDispatchService } = await import('../services/transfer-dispatch.service');
    const res = await transferDispatchService.postDispatch({
      ...data,
      companyId: ctx.companyId.toString(),
      dispatchedByEmployeeId: ctx.employeeId.toString(),
    });
    return serializeBigInt(res);
  });

export const listDispatchesByTransferFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        companyId: z.union([z.string(), z.number()]).transform(String).optional(),
        transferId: z.union([z.string(), z.number()]).transform(String),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'transfers.dispatch.view' });
    const { transferDispatchService } = await import('../services/transfer-dispatch.service');
    const res = await transferDispatchService.listDispatchesByTransfer(
      ctx.companyId.toString(),
      data.transferId
    );
    return serializeBigInt(res);
  });

