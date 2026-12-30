/**
 * Server Functions for Stock Count Plans
 * Feature: 019-stock-count-management (T015)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server';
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
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['stock_count.active', 'stock_count.approvals', 'inventory.items.update'],
      isMutation: true,
    });
    const { countPlanService } = await import('../services/count-plan.service');
    return await countPlanService.createPlan(
      { ...payload.data, companyId: ctx.companyId.toString() },
      ctx.employeeId.toString()
    );
  });

export const updateCountPlanServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      data: UpdateCountPlanSchema,
      actorEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['stock_count.active', 'stock_count.approvals', 'inventory.items.update'],
      isMutation: true,
    });
    const existing = await prisma.inventoryCountPlan.findFirst({
      where: { id: payload.data.id, companyId: ctx.companyId },
      select: { id: true },
    });
    if (!existing) {
      throw new Error('FORBIDDEN: Count plan not found in your company');
    }
    const { countPlanService } = await import('../services/count-plan.service');
    return await countPlanService.updatePlan(payload.data, ctx.employeeId.toString());
  });

export const getCountPlanByIdServerFn = createServerFn({ method: 'GET' })
  .validator(z.object({ id: z.string() }))
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['stock_count.active', 'stock_count.progress', 'inventory.items.view'],
    });
    const existing = await prisma.inventoryCountPlan.findFirst({
      where: { id: payload.id, companyId: ctx.companyId },
      select: { id: true },
    });
    if (!existing) {
      throw new Error('FORBIDDEN: Count plan not found in your company');
    }
    const { countPlanService } = await import('../services/count-plan.service');
    return await countPlanService.getPlanById(payload.id);
  });

export const listCountPlansServerFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      companyId: z.string().optional(),
      isActive: z.boolean().optional(),
      countType: z.string().optional(),
      search: z.string().optional(),
      limit: z.number().optional(),
      offset: z.number().optional(),
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['stock_count.active', 'stock_count.progress', 'inventory.items.view'],
    });
    const { countPlanService } = await import('../services/count-plan.service');
    return await countPlanService.listPlans({
      ...payload,
      companyId: ctx.companyId.toString(),
    });
  });


