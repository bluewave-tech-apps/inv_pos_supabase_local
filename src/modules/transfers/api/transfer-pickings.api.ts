/**
 * Server Functions for Warehouse Transfer Picking, Barcode Scanning & Serial Verification
 * Feature: 011-inventory-transfers (US3: T030)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import {
  CreatePickingSlipSchema,
  ScanPickingItemSchema,
  CompletePickingSlipSchema,
} from '../schemas/transfer-picking.schema';

export const createPickingSlipServerFn = createServerFn({ method: 'POST' })
  .inputValidator(CreatePickingSlipSchema)
  .handler(async ({ data }) => {
    const { transferPickingService } = await import('../services/transfer-picking.service');
    return await transferPickingService.createPickingSlip(data);
  });

export const scanPickingItemServerFn = createServerFn({ method: 'POST' })
  .inputValidator(ScanPickingItemSchema)
  .handler(async ({ data }) => {
    const { transferPickingService } = await import('../services/transfer-picking.service');
    return await transferPickingService.scanPickingItem(data);
  });

export const completePickingSlipServerFn = createServerFn({ method: 'POST' })
  .inputValidator(CompletePickingSlipSchema)
  .handler(async ({ data }) => {
    const { transferPickingService } = await import('../services/transfer-picking.service');
    return await transferPickingService.completePickingSlip(data);
  });

export const listPickingsByTransferServerFn = createServerFn({ method: 'GET' })
  .inputValidator(
    z.object({
      companyId: z.string().min(1),
      transferId: z.string().min(1),
    })
  )
  .handler(async ({ data }) => {
    const { transferPickingService } = await import('../services/transfer-picking.service');
    return await transferPickingService.listPickingsByTransfer(data.companyId, data.transferId);
  });

