/**
 * Server Functions for Stock Count Approvals & Adjustment Posting
 * Feature: 019-stock-count-management (T054)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server';
import {
  SubmitForApprovalSchema,
  ApproveCountSessionSchema,
  RejectCountSessionSchema,
  PostAdjustmentsSchema,
} from '../schemas/count-approval.schema';

async function assertCountSessionCompany(sessionId: string, companyId: bigint) {
  const row = await prisma.inventoryCountSession.findFirst({
    where: { id: sessionId, companyId },
    select: { id: true },
  });
  if (!row) {
    throw new Error('FORBIDDEN: Stock count session not found in your company');
  }
}

function serializeBigInt<T>(obj: T): any {
  return JSON.parse(
    JSON.stringify(obj, (_key, value) => (typeof value === 'bigint' ? value.toString() : value))
  );
}

export const submitForApprovalServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      input: SubmitForApprovalSchema,
      actorEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data }): Promise<{ success: boolean; data?: any; error?: string }> => {
    try {
      const ctx = await requireAuthenticatedContext();
      await assertCountSessionCompany(data.input.sessionId, ctx.companyId);
      const { countApprovalService } = await import('../services/count-approval.service');
      const session = await countApprovalService.submitForApproval(
        data.input,
        ctx.employeeId.toString()
      );
      return serializeBigInt({ success: true, data: session });
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to submit for approval' };
    }
  });

export const approveSessionServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      input: ApproveCountSessionSchema,
      approverEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data }): Promise<{ success: boolean; data?: any; error?: string }> => {
    try {
      const ctx = await requireAuthenticatedContext({ requiredPermission: 'stock_count.approvals' });
      await assertCountSessionCompany(data.input.sessionId, ctx.companyId);
      const { countApprovalService } = await import('../services/count-approval.service');
      const session = await countApprovalService.approveSession(
        data.input,
        ctx.employeeId.toString()
      );
      return serializeBigInt({ success: true, data: session });
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to approve session' };
    }
  });

export const rejectSessionServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      input: RejectCountSessionSchema,
      approverEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data }): Promise<{ success: boolean; data?: any; error?: string }> => {
    try {
      const ctx = await requireAuthenticatedContext({ requiredPermission: 'stock_count.approvals' });
      await assertCountSessionCompany(data.input.sessionId, ctx.companyId);
      const { countApprovalService } = await import('../services/count-approval.service');
      const session = await countApprovalService.rejectSession(
        data.input,
        ctx.employeeId.toString()
      );
      return serializeBigInt({ success: true, data: session });
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to reject session' };
    }
  });

export const postAdjustmentsServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      input: PostAdjustmentsSchema,
      actorEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data }): Promise<{ success: boolean; data?: any; error?: string }> => {
    try {
      const ctx = await requireAuthenticatedContext({ requiredPermission: 'stock_count.approvals' });
      await assertCountSessionCompany(data.input.sessionId, ctx.companyId);
      const { countApprovalService } = await import('../services/count-approval.service');
      const result = await countApprovalService.postAdjustments(
        data.input,
        ctx.employeeId.toString()
      );
      return serializeBigInt({ success: true, data: result });
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to post stock adjustments' };
    }
  });

export const getApprovalQueueServerFn = createServerFn({ method: 'GET' })
  .validator(z.object({ companyId: z.string().optional() }))
  .handler(async (): Promise<{ success: boolean; data?: any; error?: string }> => {
    try {
      const ctx = await requireAuthenticatedContext({ requiredPermission: 'stock_count.approvals' });
      const { countApprovalService } = await import('../services/count-approval.service');
      const queue = await countApprovalService.getApprovalQueue(ctx.companyId.toString());
      return serializeBigInt({ success: true, data: queue });
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to fetch approval queue' };
    }
  });
