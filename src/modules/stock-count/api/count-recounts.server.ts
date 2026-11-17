/**
 * Server Functions for Stock Count Recounts & Discrepancy Investigation
 * Feature: 019-stock-count-management (T047)
 */

import { countRecountService } from '../services/count-recount.service';
import type {
  RequestRecountInput,
  ResolveRecountInput,
  LogVarianceInvestigationInput,
} from '../schemas/count-recount.schema';

export async function requestRecountServer(
  input: RequestRecountInput,
  requestedByEmployeeId: string
) {
  try {
    const recount = await countRecountService.requestRecount(input, requestedByEmployeeId);
    return { success: true, data: recount };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to request recount' };
  }
}

export async function recordRecountEntryServer(params: {
  countSessionId: string;
  varianceId: string;
  physicalQuantity: number | string;
  counterEmployeeId: string;
  roundNumber: number;
  notes?: string;
}) {
  try {
    const entry = await countRecountService.recordRecountEntry(params);
    return { success: true, data: entry };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to record recount entry' };
  }
}

export async function resolveRecountServer(
  input: ResolveRecountInput,
  resolverEmployeeId: string
) {
  try {
    const result = await countRecountService.resolveRecount(input, resolverEmployeeId);
    return { success: true, data: result };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to resolve recount' };
  }
}

export async function logVarianceInvestigationServer(
  input: LogVarianceInvestigationInput,
  investigatorEmployeeId: string
) {
  try {
    const variance = await countRecountService.logInvestigation(input, investigatorEmployeeId);
    return { success: true, data: variance };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to log investigation' };
  }
}

export async function getMultiRoundComparisonServer(varianceId: string) {
  try {
    const data = await countRecountService.getMultiRoundComparison(varianceId);
    return { success: true, data };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to fetch multi-round comparison' };
  }
}

export async function getRecountsForSessionServer(sessionId: string) {
  try {
    const data = await countRecountService.getRecountsForSession(sessionId);
    return { success: true, data };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to fetch recounts for session' };
  }
}
