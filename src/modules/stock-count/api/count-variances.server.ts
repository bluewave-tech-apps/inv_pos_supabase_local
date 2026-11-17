/**
 * Server Functions for Stock Count Variances & Snapshot Reconciliation
 * Feature: 019-stock-count-management (T041)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';

export const captureBaselineSnapshotServerFn = createServerFn({ method: 'POST' })
  .validator(z.object({ sessionId: z.string().uuid() }))
  .handler(async ({ data: payload }) => {
    const { countSnapshotService } = await import('../services/count-snapshot.service');
    return await countSnapshotService.captureBaselineSnapshot(payload.sessionId);
  });

export const getSnapshotItemsServerFn = createServerFn({ method: 'GET' })
  .validator(z.object({ sessionId: z.string().uuid() }))
  .handler(async ({ data: payload }) => {
    const { countSnapshotService } = await import('../services/count-snapshot.service');
    return await countSnapshotService.getSnapshotItems(payload.sessionId);
  });

export const evaluateVariancesServerFn = createServerFn({ method: 'POST' })
  .validator(z.object({ sessionId: z.string().uuid() }))
  .handler(async ({ data: payload }) => {
    const { countVarianceEngineService } = await import('../services/count-variance-engine.service');
    return await countVarianceEngineService.evaluateVariancesForSession(payload.sessionId);
  });
