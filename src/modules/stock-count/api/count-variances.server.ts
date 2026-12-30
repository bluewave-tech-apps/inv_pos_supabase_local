/**
 * Server Functions for Stock Count Variances & Snapshot Reconciliation
 * Feature: 019-stock-count-management (T041)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server';

async function assertSessionOwned(sessionId: string, companyId: bigint) {
  const row = await prisma.inventoryCountSession.findFirst({
    where: { id: sessionId, companyId },
    select: { id: true },
  });
  if (!row) {
    throw new Error('FORBIDDEN: Stock count session not found in your company');
  }
}

export const captureBaselineSnapshotServerFn = createServerFn({ method: 'POST' })
  .validator(z.object({ sessionId: z.string().uuid() }))
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext();
    await assertSessionOwned(payload.sessionId, ctx.companyId);
    const { countSnapshotService } = await import('../services/count-snapshot.service');
    return await countSnapshotService.captureBaselineSnapshot(payload.sessionId);
  });

export const getSnapshotItemsServerFn = createServerFn({ method: 'GET' })
  .validator(z.object({ sessionId: z.string().uuid() }))
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext();
    await assertSessionOwned(payload.sessionId, ctx.companyId);
    const { countSnapshotService } = await import('../services/count-snapshot.service');
    return await countSnapshotService.getSnapshotItems(payload.sessionId);
  });

export const evaluateVariancesServerFn = createServerFn({ method: 'POST' })
  .validator(z.object({ sessionId: z.string().uuid() }))
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'stock_count.variances' });
    await assertSessionOwned(payload.sessionId, ctx.companyId);
    const { countVarianceEngineService } = await import('../services/count-variance-engine.service');
    return await countVarianceEngineService.evaluateVariancesForSession(payload.sessionId);
  });
