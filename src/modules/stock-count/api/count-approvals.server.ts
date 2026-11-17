/**
 * Server Functions for Stock Count Approvals & Adjustment Posting
 * Feature: 019-stock-count-management (T054)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import {
  SubmitForApprovalSchema,
  ApproveCountSessionSchema,
  RejectCountSessionSchema,
  PostAdjustmentsSchema,
} from '../schemas/count-approval.schema';

function serializeBigInt<T>(obj: T): any {
  return JSON.parse(
    JSON.stringify(obj, (_key, value) => (typeof value === 'bigint' ? value.toString() : value))
  );
}

export const submitForApprovalServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      input: SubmitForApprovalSchema,
      actorEmployeeId: z.string(),
    })
  )
  .handler(async ({ data }): Promise<{ success: boolean; data?: any; error?: string }> => {
    try {
      const { countApprovalService } = await import('../services/count-approval.service');
      const session = await countApprovalService.submitForApproval(data.input, data.actorEmployeeId);
      return serializeBigInt({ success: true, data: session });
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to submit for approval' };
    }
  });

export const approveSessionServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      input: ApproveCountSessionSchema,
      approverEmployeeId: z.string(),
    })
  )
  .handler(async ({ data }): Promise<{ success: boolean; data?: any; error?: string }> => {
    try {
      const { countApprovalService } = await import('../services/count-approval.service');
      const session = await countApprovalService.approveSession(data.input, data.approverEmployeeId);
      return serializeBigInt({ success: true, data: session });
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to approve session' };
    }
  });

export const rejectSessionServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      input: RejectCountSessionSchema,
      approverEmployeeId: z.string(),
    })
  )
  .handler(async ({ data }): Promise<{ success: boolean; data?: any; error?: string }> => {
    try {
      const { countApprovalService } = await import('../services/count-approval.service');
      const session = await countApprovalService.rejectSession(data.input, data.approverEmployeeId);
      return serializeBigInt({ success: true, data: session });
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to reject session' };
    }
  });

export const postAdjustmentsServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      input: PostAdjustmentsSchema,
      actorEmployeeId: z.string(),
    })
  )
  .handler(async ({ data }): Promise<{ success: boolean; data?: any; error?: string }> => {
    try {
      const { countApprovalService } = await import('../services/count-approval.service');
      const result = await countApprovalService.postAdjustments(data.input, data.actorEmployeeId);
      return serializeBigInt({ success: true, data: result });
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to post stock adjustments' };
    }
  });

export const getApprovalQueueServerFn = createServerFn({ method: 'GET' })
  .validator(z.object({ companyId: z.string() }))
  .handler(async ({ data }): Promise<{ success: boolean; data?: any; error?: string }> => {
    try {
      const { countApprovalService } = await import('../services/count-approval.service');
      const queue = await countApprovalService.getApprovalQueue(data.companyId);
      return serializeBigInt({ success: true, data: queue });
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to fetch approval queue' };
    }
  });
