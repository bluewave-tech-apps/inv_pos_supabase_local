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
  .inputValidator(CreateTransferRequestSchema)
  .handler(async ({ data }) => {
    const { transferRequestService } = await import('../services/transfer-request.service');
    return await transferRequestService.createTransferRequest(data);
  });

export const updateTransferDraftServerFn = createServerFn({ method: 'POST' })
  .inputValidator(UpdateTransferDraftSchema)
  .handler(async ({ data }) => {
    const { transferRequestService } = await import('../services/transfer-request.service');
    return await transferRequestService.updateDraft(data);
  });

export const submitTransferRequestServerFn = createServerFn({ method: 'POST' })
  .inputValidator(SubmitTransferRequestSchema)
  .handler(async ({ data }) => {
    const { transferRequestService } = await import('../services/transfer-request.service');
    return await transferRequestService.submitTransferRequest(data);
  });

export const approveTransferRequestServerFn = createServerFn({ method: 'POST' })
  .inputValidator(ApproveTransferRequestSchema)
  .handler(async ({ data }) => {
    const { transferApprovalService } = await import('../services/transfer-approval.service');
    return await transferApprovalService.approveTransfer(data);
  });

export const rejectTransferRequestServerFn = createServerFn({ method: 'POST' })
  .inputValidator(RejectTransferRequestSchema)
  .handler(async ({ data }) => {
    const { transferApprovalService } = await import('../services/transfer-approval.service');
    return await transferApprovalService.rejectTransfer(data);
  });

export const returnTransferForCorrectionServerFn = createServerFn({ method: 'POST' })
  .inputValidator(ReturnTransferForCorrectionSchema)
  .handler(async ({ data }) => {
    const { transferApprovalService } = await import('../services/transfer-approval.service');
    return await transferApprovalService.returnForCorrection(data);
  });

export const cancelTransferRequestServerFn = createServerFn({ method: 'POST' })
  .inputValidator(CancelTransferRequestSchema)
  .handler(async ({ data }) => {
    const { transferRequestService } = await import('../services/transfer-request.service');
    return await transferRequestService.cancelTransferRequest(data);
  });

export const closeRemainingTransferBalanceServerFn = createServerFn({ method: 'POST' })
  .inputValidator(CloseRemainingBalanceSchema)
  .handler(async ({ data }) => {
    const { transferRequestService } = await import('../services/transfer-request.service');
    return await transferRequestService.closeRemainingTransferBalance(data);
  });

export const getTransferByIdServerFn = createServerFn({ method: 'GET' })
  .inputValidator(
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
  .inputValidator(ListTransfersQuerySchema)
  .handler(async ({ data }) => {
    const { transferRequestService } = await import('../services/transfer-request.service');
    return await transferRequestService.listTransfers(data);
  });

export const listPendingTransferApprovalsServerFn = createServerFn({ method: 'GET' })
  .inputValidator(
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
  .inputValidator(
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
