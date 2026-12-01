/**
 * Server Functions for Transfer Requests, Multi-Tier Approvals, and Cancellations
 * Feature: 011-inventory-transfers (US1: T016)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server';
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
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'transfers.request.create' });
    const { transferRequestService } = await import('../services/transfer-request.service');
    return await transferRequestService.createTransferRequest({
      ...data,
      companyId: ctx.companyId.toString(),
      requestedByEmployeeId: ctx.employeeId.toString(),
    });
  });

export const updateTransferDraftServerFn = createServerFn({ method: 'POST' })
  .validator(UpdateTransferDraftSchema)
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'transfers.request.update' });
    const { transferRequestService } = await import('../services/transfer-request.service');
    return await transferRequestService.updateDraft({
      ...data,
      companyId: ctx.companyId.toString(),
      actorEmployeeId: ctx.employeeId.toString(),
    });
  });

export const submitTransferRequestServerFn = createServerFn({ method: 'POST' })
  .validator(SubmitTransferRequestSchema)
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'transfers.request.submit' });
    const { transferRequestService } = await import('../services/transfer-request.service');
    return await transferRequestService.submitTransferRequest({
      ...data,
      companyId: ctx.companyId.toString(),
      actorEmployeeId: ctx.employeeId.toString(),
    });
  });

export const approveTransferRequestServerFn = createServerFn({ method: 'POST' })
  .validator(ApproveTransferRequestSchema)
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'transfers.approval.approve' });
    const { transferApprovalService } = await import('../services/transfer-approval.service');
    return await transferApprovalService.approveTransfer({
      ...data,
      companyId: ctx.companyId.toString(),
      approverEmployeeId: ctx.employeeId.toString(),
    });
  });

export const rejectTransferRequestServerFn = createServerFn({ method: 'POST' })
  .validator(RejectTransferRequestSchema)
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'transfers.approval.reject' });
    const { transferApprovalService } = await import('../services/transfer-approval.service');
    return await transferApprovalService.rejectTransfer({
      ...data,
      companyId: ctx.companyId.toString(),
      approverEmployeeId: ctx.employeeId.toString(),
    });
  });

export const returnTransferForCorrectionServerFn = createServerFn({ method: 'POST' })
  .validator(ReturnTransferForCorrectionSchema)
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'transfers.approval.reject' });
    const { transferApprovalService } = await import('../services/transfer-approval.service');
    return await transferApprovalService.returnForCorrection({
      ...data,
      companyId: ctx.companyId.toString(),
      approverEmployeeId: ctx.employeeId.toString(),
    });
  });

export const cancelTransferRequestServerFn = createServerFn({ method: 'POST' })
  .validator(CancelTransferRequestSchema)
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'transfers.request.cancel' });
    const { transferRequestService } = await import('../services/transfer-request.service');
    return await transferRequestService.cancelTransferRequest({
      ...data,
      companyId: ctx.companyId.toString(),
      actorEmployeeId: ctx.employeeId.toString(),
    });
  });

export const closeRemainingTransferBalanceServerFn = createServerFn({ method: 'POST' })
  .validator(CloseRemainingBalanceSchema)
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'transfers.request.update' });
    const { transferRequestService } = await import('../services/transfer-request.service');
    return await transferRequestService.closeRemainingTransferBalance({
      ...data,
      companyId: ctx.companyId.toString(),
      actorEmployeeId: ctx.employeeId.toString(),
    });
  });

export const getTransferByIdServerFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      companyId: z.string().min(1).optional(),
      transferId: z.string().min(1),
    })
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'transfers.request.view' });
    const { transferRequestService } = await import('../services/transfer-request.service');
    return await transferRequestService.getTransferById(
      ctx.companyId.toString(),
      data.transferId
    );
  });

export const listTransfersServerFn = createServerFn({ method: 'GET' })
  .validator(ListTransfersQuerySchema)
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'transfers.request.view' });
    const { transferRequestService } = await import('../services/transfer-request.service');
    return await transferRequestService.listTransfers({
      ...data,
      companyId: ctx.companyId.toString(),
    });
  });

export const listPendingTransferApprovalsServerFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      companyId: z.string().min(1).optional(),
      warehouseId: z.string().optional(),
    })
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'transfers.approval.view' });
    const { transferApprovalService } = await import('../services/transfer-approval.service');
    return await transferApprovalService.listPendingApprovals(
      ctx.companyId.toString(),
      data.warehouseId
    );
  });

export const checkSourceWarehouseAvailableStockServerFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      companyId: z.string().min(1).optional(),
      warehouseId: z.string().min(1),
      inventoryItemIds: z.array(z.string().min(1)),
    })
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'transfers.request.view' });
    const { transferRequestService } = await import('../services/transfer-request.service');
    const map = await transferRequestService.getAvailableStockAtWarehouse(
      ctx.companyId,
      BigInt(data.warehouseId),
      data.inventoryItemIds.map((id) => BigInt(id))
    );
    return Object.fromEntries(map);
  });

export const getTransferDetailFn = getTransferByIdServerFn;
export const closeRemainingTransferBalanceFn = closeRemainingTransferBalanceServerFn;
