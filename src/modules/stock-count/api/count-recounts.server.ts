/**
 * Server Functions for Stock Count Recounts & Discrepancy Investigation
 * Feature: 019-stock-count-management (T047)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import {
  RequestRecountSchema,
  ResolveRecountSchema,
  LogVarianceInvestigationSchema,
} from '../schemas/count-recount.schema';

function serializeBigInt<T>(obj: T): any {
  return JSON.parse(
    JSON.stringify(obj, (_key, value) => (typeof value === 'bigint' ? value.toString() : value))
  );
}

export const requestRecountServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      input: RequestRecountSchema,
      requestedByEmployeeId: z.string(),
    })
  )
  .handler(async ({ data }): Promise<{ success: boolean; data?: any; error?: string }> => {
    try {
      const { countRecountService } = await import('../services/count-recount.service');
      const recount = await countRecountService.requestRecount(data.input, data.requestedByEmployeeId);
      return serializeBigInt({ success: true, data: recount });
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to request recount' };
    }
  });

export const recordRecountEntryServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      countSessionId: z.string(),
      varianceId: z.string(),
      physicalQuantity: z.union([z.number(), z.string()]),
      counterEmployeeId: z.string(),
      roundNumber: z.number(),
      notes: z.string().optional(),
    })
  )
  .handler(async ({ data }): Promise<{ success: boolean; data?: any; error?: string }> => {
    try {
      const { countRecountService } = await import('../services/count-recount.service');
      const entry = await countRecountService.recordRecountEntry(data);
      return serializeBigInt({ success: true, data: entry });
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to record recount entry' };
    }
  });

export const resolveRecountServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      input: ResolveRecountSchema,
      resolverEmployeeId: z.string(),
    })
  )
  .handler(async ({ data }): Promise<{ success: boolean; data?: any; error?: string }> => {
    try {
      const { countRecountService } = await import('../services/count-recount.service');
      const result = await countRecountService.resolveRecount(data.input, data.resolverEmployeeId);
      return serializeBigInt({ success: true, data: result });
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to resolve recount' };
    }
  });

export const getRecountsForSessionServerFn = createServerFn({ method: 'GET' })
  .validator(z.object({ sessionId: z.string() }))
  .handler(async ({ data }): Promise<{ success: boolean; data?: any; error?: string }> => {
    try {
      const { countRecountService } = await import('../services/count-recount.service');
      const recounts = await countRecountService.getRecountsForSession(data.sessionId);
      return serializeBigInt({ success: true, data: recounts });
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to fetch session recounts' };
    }
  });

export const getMultiRoundComparisonServerFn = createServerFn({ method: 'GET' })
  .validator(z.object({ sessionId: z.string() }))
  .handler(async ({ data }): Promise<{ success: boolean; data?: any; error?: string }> => {
    try {
      const { countRecountService } = await import('../services/count-recount.service');
      const comparison = await countRecountService.getMultiRoundComparison(data.sessionId);
      return serializeBigInt({ success: true, data: comparison });
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to fetch round comparison' };
    }
  });

export const logVarianceInvestigationServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      input: LogVarianceInvestigationSchema,
      actorEmployeeId: z.string(),
    })
  )
  .handler(async ({ data }): Promise<{ success: boolean; data?: any; error?: string }> => {
    try {
      const { countRecountService } = await import('../services/count-recount.service');
      const log = await countRecountService.logInvestigation(data.input, data.actorEmployeeId);
      return serializeBigInt({ success: true, data: log });
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to log variance investigation' };
    }
  });
