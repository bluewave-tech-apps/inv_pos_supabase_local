/**
 * Server Functions for Stock Count Approvals & Adjustment Posting
 * Feature: 019-stock-count-management (T054)
 */

import { countApprovalService } from '../services/count-approval.service';
import type {
  SubmitForApprovalInput,
  ApproveCountSessionInput,
  RejectCountSessionInput,
  PostAdjustmentsInput,
} from '../schemas/count-approval.schema';

export async function submitForApprovalServer(
  input: SubmitForApprovalInput,
  actorEmployeeId: string
) {
  try {
    const session = await countApprovalService.submitForApproval(input, actorEmployeeId);
    return { success: true, data: session };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to submit for approval' };
  }
}

export async function approveSessionServer(
  input: ApproveCountSessionInput,
  approverEmployeeId: string
) {
  try {
    const session = await countApprovalService.approveSession(input, approverEmployeeId);
    return { success: true, data: session };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to approve session' };
  }
}

export async function rejectSessionServer(
  input: RejectCountSessionInput,
  approverEmployeeId: string
) {
  try {
    const session = await countApprovalService.rejectSession(input, approverEmployeeId);
    return { success: true, data: session };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to reject session' };
  }
}

export async function postAdjustmentsServer(
  input: PostAdjustmentsInput,
  actorEmployeeId: string
) {
  try {
    const result = await countApprovalService.postAdjustments(input, actorEmployeeId);
    return { success: true, data: result };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to post stock adjustments' };
  }
}

export async function getApprovalQueueServer(companyId: string) {
  try {
    const queue = await countApprovalService.getApprovalQueue(companyId);
    return { success: true, data: queue };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to fetch approval queue' };
  }
}
