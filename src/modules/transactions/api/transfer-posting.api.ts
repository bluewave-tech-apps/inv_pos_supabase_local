/**
 * Server Functions for Multi-Stage Stock Transfer Dispatch, Receipt & Shortage Resolution
 * Feature: 010-transactions-management (US7: T053)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server';
import {
  TransferDispatchInputSchema,
  TransferReceiptInputSchema,
  transferPostingService,
} from '../services/transfer-posting.service';
import { transferShortageService } from '../services/transfer-shortage.service';

export const dispatchStockTransferServerFn = createServerFn({ method: 'POST' })
  .validator(
    TransferDispatchInputSchema.extend({
      actorEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['transfers.dispatch.post', 'inventory.transfers.dispatch'],
    });
    const { actorEmployeeId: _ignored, ...payload } = data;
    return await transferPostingService.dispatchTransfer(
      { ...payload, companyId: ctx.companyId.toString() },
      ctx.employeeId.toString()
    );
  });

export const receiveStockTransferServerFn = createServerFn({ method: 'POST' })
  .validator(
    TransferReceiptInputSchema.extend({
      actorEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['transfers.receiving.post', 'inventory.transfers.receive'],
    });
    const { actorEmployeeId: _ignored, ...payload } = data;
    return await transferPostingService.receiveTransfer(
      { ...payload, companyId: ctx.companyId.toString() },
      ctx.employeeId.toString()
    );
  });

export const resolveTransferShortageServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      investigationId: z.string().min(1),
      resolutionAction: z.enum(['WRITE_OFF_LOSS', 'LOCATED_LATE_RECEIPT']),
      resolutionNotes: z.string().min(3),
      approverEmployeeId: z.string().min(1).optional(),
      idempotencyKey: z.string().min(4),
    })
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['transfers.exception.resolve', 'inventory.transfers.receive'],
    });
    return await transferShortageService.resolveShortageInvestigation({
      ...data,
      approverEmployeeId: ctx.employeeId.toString(),
    });
  });

