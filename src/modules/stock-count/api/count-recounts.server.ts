/**
 * Server Functions for Stock Count Recounts & Discrepancy Investigation
 * Feature: 019-stock-count-management (T047)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server';
import {
  RequestRecountSchema,
  ResolveRecountSchema,
  LogVarianceInvestigationSchema,
} from '../schemas/count-recount.schema';

async function assertSessionOwned(sessionId: string, companyId: bigint) {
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

export const requestRecountServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      input: RequestRecountSchema,
      requestedByEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data }): Promise<{ success: boolean; data?: any; error?: string }> => {
    try {
      const ctx = await requireAuthenticatedContext({ requiredPermission: 'stock_count.recounts' });
      await assertSessionOwned(data.input.countSessionId, ctx.companyId);
      const { countRecountService } = await import('../services/count-recount.service');
      const recount = await countRecountService.requestRecount(
        data.input,
        ctx.employeeId.toString()
      );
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
      counterEmployeeId: z.string().optional(),
      roundNumber: z.number(),
      notes: z.string().optional(),
    })
  )
  .handler(async ({ data }): Promise<{ success: boolean; data?: any; error?: string }> => {
    try {
      const ctx = await requireAuthenticatedContext();
      await assertSessionOwned(data.countSessionId, ctx.companyId);
      const { countRecountService } = await import('../services/count-recount.service');
      const entry = await countRecountService.recordRecountEntry({
        ...data,
        counterEmployeeId: ctx.employeeId.toString(),
      });
      return serializeBigInt({ success: true, data: entry });
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to record recount entry' };
    }
  });

export const resolveRecountServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      input: ResolveRecountSchema,
      resolverEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data }): Promise<{ success: boolean; data?: any; error?: string }> => {
    try {
      const ctx = await requireAuthenticatedContext({ requiredPermission: 'stock_count.recounts' });
      const recountRow = await prisma.inventoryCountRecount.findFirst({
        where: {
          id: data.input.recountId,
          countSession: { companyId: ctx.companyId },
        },
        select: { id: true },
      });
      if (!recountRow) {
        return { success: false, error: 'Recount record not found in your company' };
      }
      const { countRecountService } = await import('../services/count-recount.service');
      const result = await countRecountService.resolveRecount(
        data.input,
        ctx.employeeId.toString()
      );
      return serializeBigInt({ success: true, data: result });
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to resolve recount' };
    }
  });

export const getRecountsForSessionServerFn = createServerFn({ method: 'GET' })
  .validator(z.object({ sessionId: z.string() }))
  .handler(async ({ data }): Promise<{ success: boolean; data?: any; error?: string }> => {
    try {
      const ctx = await requireAuthenticatedContext();
      await assertSessionOwned(data.sessionId, ctx.companyId);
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
      const ctx = await requireAuthenticatedContext();
      await assertSessionOwned(data.sessionId, ctx.companyId);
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
      actorEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data }): Promise<{ success: boolean; data?: any; error?: string }> => {
    try {
      const ctx = await requireAuthenticatedContext({ requiredPermission: 'stock_count.variances' });
      const varianceRow = await prisma.inventoryCountVariance.findFirst({
        where: {
          id: data.input.varianceId,
          countSession: { companyId: ctx.companyId },
        },
        select: { id: true },
      });
      if (!varianceRow) {
        return { success: false, error: 'Variance record not found in your company' };
      }
      const { countRecountService } = await import('../services/count-recount.service');
      const log = await countRecountService.logInvestigation(
        data.input,
        ctx.employeeId.toString()
      );
      return serializeBigInt({ success: true, data: log });
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to log variance investigation' };
    }
  });
