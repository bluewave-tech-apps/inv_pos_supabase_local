/**
 * Server Functions for Transfer Stock Reservations & Cancellations
 * Feature: 011-inventory-transfers (US2: T026)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { CancelTransferRequestSchema } from '../schemas/transfer-request.schema';

export const getTransferReservationsServerFn = createServerFn({ method: 'GET' })
  .inputValidator(
    z.object({
      companyId: z.string().min(1),
      transferNumber: z.string().min(1),
    })
  )
  .handler(async ({ data }) => {
    const { transferReservationService } = await import('../services/transfer-reservation.service');
    return await transferReservationService.getTransferReservations(
      data.companyId,
      data.transferNumber
    );
  });

export const releaseTransferReservationOnCancelServerFn = createServerFn({ method: 'POST' })
  .inputValidator(CancelTransferRequestSchema)
  .handler(async ({ data }) => {
    const { transferCancellationService } = await import(
      '../services/transfer-cancellation.service'
    );
    return await transferCancellationService.cancelTransfer(data);
  });

