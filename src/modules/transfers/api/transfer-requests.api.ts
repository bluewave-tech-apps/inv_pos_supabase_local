/**
 * Server Functions for Transfer Requests, Multi-Tier Approvals, and Cancellations
 * Feature: 011-inventory-transfers (US1: T016)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import {
  CreateTransferRequestSchema,
  UpdateTransferDraftSchema,
  SubmitTransferRequestSchema,
  ApproveTransferRequestSchema,
  RejectTransferRequestSchema,
  ReturnTransferForCorrectionSchema,
  CancelTransferRequestSchema,
  CloseRemainingBalanceSchema,
  ListTransfersQuerySchema,
} from '../schemas/transfer-request.schema';

export const createTransferRequestServerFn = createServerFn({ method: 'POST' })
  .validator(CreateTransferRequestSchema)
  .handler(async ({ data }) => {
    const { transferRequestService } = await import('../services/transfer-request.service');
    return await transferRequestService.createTransferRequest(data);
  });

export const updateTransferDraftServerFn = createServerFn({ method: 'POST' })
  .validator(UpdateTransferDraftSchema)
  .handler(async ({ data }) => {
    const { transferRequestService } = await import('../services/transfer-request.service');
    return await transferRequestService.updateDraft(data);
  });

export const submitTransferRequestServerFn = createServerFn({ method: 'POST' })
  .validator(SubmitTransferRequestSchema)
  .handler(async ({ data }) => {
    const { transferRequestService } = await import('../services/transfer-request.service');
    return await transferRequestService.submitTransferRequest(data);
  });

export const approveTransferRequestServerFn = createServerFn({ method: 'POST' })
  .validator(ApproveTransferRequestSchema)
  .handler(async ({ data }) => {
    const { transferApprovalService } = await import('../services/transfer-approval.service');
    return await transferApprovalService.approveTransfer(data);
  });

export const rejectTransferRequestServerFn = createServerFn({ method: 'POST' })
  .validator(RejectTransferRequestSchema)
  .handler(async ({ data }) => {
    const { transferApprovalService } = await import('../services/transfer-approval.service');
    return await transferApprovalService.rejectTransfer(data);
  });

export const returnTransferForCorrectionServerFn = createServerFn({ method: 'POST' })
  .validator(ReturnTransferForCorrectionSchema)
  .handler(async ({ data }) => {
    const { transferApprovalService } = await import('../services/transfer-approval.service');
    return await transferApprovalService.returnForCorrection(data);
  });

export const cancelTransferRequestServerFn = createServerFn({ method: 'POST' })
  .validator(CancelTransferRequestSchema)
  .handler(async ({ data }) => {
    const { transferRequestService } = await import('../services/transfer-request.service');
    return await transferRequestService.cancelTransferRequest(data);
  });

export const closeRemainingTransferBalanceServerFn = createServerFn({ method: 'POST' })
  .validator(CloseRemainingBalanceSchema)
  .handler(async ({ data }) => {
    const { transferRequestService } = await import('../services/transfer-request.service');
    return await transferRequestService.closeRemainingTransferBalance(data);
  });

export const getTransferByIdServerFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      companyId: z.string().min(1),
      transferId: z.string().min(1),
    })
  )
  .handler(async ({ data }) => {
    const { transferRequestService } = await import('../services/transfer-request.service');
    return await transferRequestService.getTransferById(data.companyId, data.transferId);
  });

export const listTransfersServerFn = createServerFn({ method: 'GET' })
  .validator(ListTransfersQuerySchema)
  .handler(async ({ data }) => {
    const { transferRequestService } = await import('../services/transfer-request.service');
    return await transferRequestService.listTransfers(data);
  });

export const listPendingTransferApprovalsServerFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      companyId: z.string().min(1),
      warehouseId: z.string().optional(),
    })
  )
  .handler(async ({ data }) => {
    const { transferApprovalService } = await import('../services/transfer-approval.service');
    return await transferApprovalService.listPendingApprovals(data.companyId, data.warehouseId);
  });

export const checkSourceWarehouseAvailableStockServerFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      companyId: z.string().min(1),
      warehouseId: z.string().min(1),
      inventoryItemIds: z.array(z.string().min(1)),
    })
  )
  .handler(async ({ data }) => {
    const { transferRequestService } = await import('../services/transfer-request.service');
    const map = await transferRequestService.getAvailableStockAtWarehouse(
      BigInt(data.companyId),
      BigInt(data.warehouseId),
      data.inventoryItemIds.map((id) => BigInt(id))
    );
    return Object.fromEntries(map);
  });

export const getTransferDetailFn = getTransferByIdServerFn;
export const closeRemainingTransferBalanceFn = closeRemainingTransferBalanceServerFn;
