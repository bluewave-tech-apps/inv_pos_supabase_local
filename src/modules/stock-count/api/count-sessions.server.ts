/**
 * Server Functions for Stock Count Sessions
 * Feature: 019-stock-count-management (T015)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import {
  CreateCountSessionSchema,
  TransitionSessionStatusSchema,
} from '../schemas/count-session.schema';

export const createCountSessionServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      data: CreateCountSessionSchema,
      actorEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data: payload }) => {
    const { countSessionService } = await import('../services/count-session.service');
    return await countSessionService.createSession(payload.data, payload.actorEmployeeId);
  });

export const transitionCountSessionStatusServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      data: TransitionSessionStatusSchema,
      actorEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data: payload }) => {
    const { countSessionService } = await import('../services/count-session.service');
    return await countSessionService.transitionStatus(payload.data, payload.actorEmployeeId);
  });

export const getCountSessionByIdServerFn = createServerFn({ method: 'GET' })
  .validator(z.object({ id: z.string() }))
  .handler(async ({ data: payload }) => {
    const { countSessionService } = await import('../services/count-session.service');
    return await countSessionService.getSessionById(payload.id);
  });

export const listCountSessionsServerFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      companyId: z.string(),
      warehouseId: z.string().optional(),
      status: z.string().optional(),
      countType: z.string().optional(),
      search: z.string().optional(),
      limit: z.number().optional(),
      offset: z.number().optional(),
    })
  )
  .handler(async ({ data: payload }) => {
    const { countSessionService } = await import('../services/count-session.service');
    return await countSessionService.listSessions(payload);
  });

export async function listCountSessionsServer(
  companyId: string,
  filter?: { warehouseId?: string; status?: string; countType?: string; search?: string }
) {
  const { countSessionService } = await import('../services/count-session.service');
  return await countSessionService.listSessions({ companyId, ...filter });
}
