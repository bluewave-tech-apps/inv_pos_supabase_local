/**
 * Server Functions for Stock Count Plans
 * Feature: 019-stock-count-management (T015)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import {
  CreateCountPlanSchema,
  UpdateCountPlanSchema,
} from '../schemas/count-plan.schema';

export const createCountPlanServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      data: CreateCountPlanSchema,
      actorEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data: payload }) => {
    const { countPlanService } = await import('../services/count-plan.service');
    return await countPlanService.createPlan(payload.data, payload.actorEmployeeId);
  });

export const updateCountPlanServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      data: UpdateCountPlanSchema,
      actorEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data: payload }) => {
    const { countPlanService } = await import('../services/count-plan.service');
    return await countPlanService.updatePlan(payload.data, payload.actorEmployeeId);
  });

export const getCountPlanByIdServerFn = createServerFn({ method: 'GET' })
  .validator(z.object({ id: z.string() }))
  .handler(async ({ data: payload }) => {
    const { countPlanService } = await import('../services/count-plan.service');
    return await countPlanService.getPlanById(payload.id);
  });

export const listCountPlansServerFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      companyId: z.string(),
      isActive: z.boolean().optional(),
      countType: z.string().optional(),
      search: z.string().optional(),
      limit: z.number().optional(),
      offset: z.number().optional(),
    })
  )
  .handler(async ({ data: payload }) => {
    const { countPlanService } = await import('../services/count-plan.service');
    return await countPlanService.listPlans(payload);
  });

export async function listCountPlansServer(companyId: string) {
  const { countPlanService } = await import('../services/count-plan.service');
  return await countPlanService.listPlans({ companyId });
}
