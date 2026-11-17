/**
 * Server Functions for Scope-Based Operational Locks
 * Feature: 019-stock-count-management (T026)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import {
  EvaluateLockRequestSchema,
  EmergencyLockReleaseSchema,
} from '../schemas/count-lock.schema';

export const evaluateLockServerFn = createServerFn({ method: 'POST' })
  .validator(EvaluateLockRequestSchema)
  .handler(async ({ data: payload }) => {
    const { countLockService } = await import('../services/count-lock.service');
    return await countLockService.evaluateLock(payload);
  });

export const emergencyReleaseLockServerFn = createServerFn({ method: 'POST' })
  .validator(EmergencyLockReleaseSchema)
  .handler(async ({ data: payload }) => {
    const { countLockService } = await import('../services/count-lock.service');
    return await countLockService.emergencyRelease(payload);
  });

export const getActiveLocksForWarehouseServerFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      companyId: z.string(),
      warehouseId: z.string(),
    })
  )
  .handler(async ({ data: payload }) => {
    const { countLockService } = await import('../services/count-lock.service');
    return await countLockService.getActiveLocksForWarehouse(payload.companyId, payload.warehouseId);
  });

export const getActivePosNotificationsServerFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      companyId: z.string(),
      warehouseId: z.string(),
    })
  )
  .handler(async ({ data: payload }) => {
    const { countLockService } = await import('../services/count-lock.service');
    return await countLockService.getActivePosNotificationsForWarehouse(
      payload.companyId,
      payload.warehouseId
    );
  });

export const getActiveLocksSummaryServerFn = createServerFn({ method: 'GET' })
  .validator(z.object({ companyId: z.string() }))
  .handler(async ({ data: payload }) => {
    const { countLockService } = await import('../services/count-lock.service');
    return await countLockService.getAllActiveLocks(payload.companyId);
  });
