/**
 * Server Functions for Multi-Stage Stock Transfer Dispatch, Receipt & Shortage Resolution
 * Feature: 010-transactions-management (US7: T053)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import {
  TransferDispatchInputSchema,
  TransferReceiptInputSchema,
  transferPostingService,
} from '../services/transfer-posting.service';
import { transferShortageService } from '../services/transfer-shortage.service';

export const dispatchStockTransferServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    TransferDispatchInputSchema.extend({
      actorEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data }) => {
    const { actorEmployeeId, ...payload } = data;
    return await transferPostingService.dispatchTransfer(payload, actorEmployeeId);
  });

export const receiveStockTransferServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    TransferReceiptInputSchema.extend({
      actorEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data }) => {
    const { actorEmployeeId, ...payload } = data;
    return await transferPostingService.receiveTransfer(payload, actorEmployeeId);
  });

export const resolveTransferShortageServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    z.object({
      investigationId: z.string().min(1),
      resolutionAction: z.enum(['WRITE_OFF_LOSS', 'LOCATED_LATE_RECEIPT']),
      resolutionNotes: z.string().min(3),
      approverEmployeeId: z.string().min(1),
      idempotencyKey: z.string().min(4),
    })
  )
  .handler(async ({ data }) => {
    return await transferShortageService.resolveShortageInvestigation(data);
  });

