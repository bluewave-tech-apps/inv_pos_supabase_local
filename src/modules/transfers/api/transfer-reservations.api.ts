/**
 * Server Functions for Transfer Stock Reservations & Cancellations
 * Feature: 011-inventory-transfers (US2: T026)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server';
import { CancelTransferRequestSchema } from '../schemas/transfer-request.schema';

export const getTransferReservationsServerFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      companyId: z.string().min(1).optional(),
      transferNumber: z.string().min(1),
    })
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'transfers.request.view' });
    const { transferReservationService } = await import('../services/transfer-reservation.service');
    return await transferReservationService.getTransferReservations(
      ctx.companyId.toString(),
      data.transferNumber
    );
  });

export const releaseTransferReservationOnCancelServerFn = createServerFn({ method: 'POST' })
  .validator(CancelTransferRequestSchema)
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'transfers.request.cancel' });
    const { transferCancellationService } = await import(
      '../services/transfer-cancellation.service'
    );
    return await transferCancellationService.cancelTransfer({
      ...data,
      companyId: ctx.companyId.toString(),
      actorEmployeeId: ctx.employeeId.toString(),
    });
  });

