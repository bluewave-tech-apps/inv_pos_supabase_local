/**
 * Server Functions for Scope-Based Operational Locks
 * Feature: 019-stock-count-management (T026)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server';
import {
  EvaluateLockRequestSchema,
  EmergencyLockReleaseSchema,
} from '../schemas/count-lock.schema';

export const evaluateLockServerFn = createServerFn({ method: 'POST' })
  .validator(EvaluateLockRequestSchema)
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext();
    const { countLockService } = await import('../services/count-lock.service');
    return await countLockService.evaluateLock({
      ...payload,
      companyId: ctx.companyId.toString(),
    });
  });

export const emergencyReleaseLockServerFn = createServerFn({ method: 'POST' })
  .validator(EmergencyLockReleaseSchema)
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'stock_count.approvals' });
    const { countLockService } = await import('../services/count-lock.service');
    return await countLockService.emergencyRelease({
      ...payload,
      releasedByEmployeeId: ctx.employeeId.toString(),
    });
  });

export const getActiveLocksForWarehouseServerFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      companyId: z.string().optional(),
      warehouseId: z.string(),
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext();
    const { countLockService } = await import('../services/count-lock.service');
    return await countLockService.getActiveLocksForWarehouse(
      ctx.companyId.toString(),
      payload.warehouseId
    );
  });

export const getActivePosNotificationsServerFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      companyId: z.string().optional(),
      warehouseId: z.string(),
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext();
    const { countLockService } = await import('../services/count-lock.service');
    return await countLockService.getActivePosNotificationsForWarehouse(
      ctx.companyId.toString(),
      payload.warehouseId
    );
  });

export const getActiveLocksSummaryServerFn = createServerFn({ method: 'GET' })
  .validator(z.object({ companyId: z.string().optional() }))
  .handler(async () => {
    const ctx = await requireAuthenticatedContext();
    const { countLockService } = await import('../services/count-lock.service');
    return await countLockService.getAllActiveLocks(ctx.companyId.toString());
  });
