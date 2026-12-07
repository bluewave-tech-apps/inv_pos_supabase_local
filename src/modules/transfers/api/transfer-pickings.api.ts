/**
 * Server Functions for Warehouse Transfer Picking, Barcode Scanning & Serial Verification
 * Feature: 011-inventory-transfers (US3: T030)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server';
import {
  CreatePickingSlipSchema,
  ScanPickingItemSchema,
  CompletePickingSlipSchema,
} from '../schemas/transfer-picking.schema';

export const createPickingSlipServerFn = createServerFn({ method: 'POST' })
  .validator(CreatePickingSlipSchema)
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'transfers.picking.create' });
    const { transferPickingService } = await import('../services/transfer-picking.service');
    return await transferPickingService.createPickingSlip({
      ...data,
      companyId: ctx.companyId.toString(),
      actorEmployeeId: ctx.employeeId.toString(),
    });
  });

export const scanPickingItemServerFn = createServerFn({ method: 'POST' })
  .validator(ScanPickingItemSchema)
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'transfers.picking.execute' });
    const { transferPickingService } = await import('../services/transfer-picking.service');
    return await transferPickingService.scanPickingItem({
      ...data,
      companyId: ctx.companyId.toString(),
      actorEmployeeId: ctx.employeeId.toString(),
    });
  });

export const completePickingSlipServerFn = createServerFn({ method: 'POST' })
  .validator(CompletePickingSlipSchema)
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'transfers.picking.execute' });
    const { transferPickingService } = await import('../services/transfer-picking.service');
    return await transferPickingService.completePickingSlip({
      ...data,
      companyId: ctx.companyId.toString(),
      actorEmployeeId: ctx.employeeId.toString(),
    });
  });

export const listPickingsByTransferServerFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      companyId: z.string().min(1).optional(),
      transferId: z.string().min(1),
    })
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'transfers.picking.view' });
    const { transferPickingService } = await import('../services/transfer-picking.service');
    return await transferPickingService.listPickingsByTransfer(
      ctx.companyId.toString(),
      data.transferId
    );
  });

