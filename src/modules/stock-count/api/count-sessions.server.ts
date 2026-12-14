/**
 * Server Functions for Stock Count Sessions
 * Feature: 019-stock-count-management (T015)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server';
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
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['stock_count.active', 'inventory.items.update'],
      isMutation: true,
    });
    const { countSessionService } = await import('../services/count-session.service');
    return await countSessionService.createSession(
      { ...payload.data, companyId: ctx.companyId.toString() },
      ctx.employeeId.toString()
    );
  });

export const transitionCountSessionStatusServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      data: TransitionSessionStatusSchema,
      actorEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['stock_count.active', 'stock_count.approvals', 'inventory.items.update'],
      isMutation: true,
    });
    const existing = await prisma.inventoryCountSession.findFirst({
      where: { id: payload.data.sessionId, companyId: ctx.companyId },
      select: { id: true },
    });
    if (!existing) {
      throw new Error('FORBIDDEN: Stock count session not found in your company');
    }
    const { countSessionService } = await import('../services/count-session.service');
    return await countSessionService.transitionStatus(
      payload.data,
      ctx.employeeId.toString()
    );
  });

export const getCountSessionByIdServerFn = createServerFn({ method: 'GET' })
  .validator(z.object({ id: z.string() }))
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['stock_count.active', 'stock_count.progress', 'inventory.items.view'],
    });
    const existing = await prisma.inventoryCountSession.findFirst({
      where: { id: payload.id, companyId: ctx.companyId },
      select: { id: true },
    });
    if (!existing) {
      throw new Error('FORBIDDEN: Stock count session not found in your company');
    }
    const { countSessionService } = await import('../services/count-session.service');
    return await countSessionService.getSessionById(payload.id);
  });

export const listCountSessionsServerFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      companyId: z.string().optional(),
      warehouseId: z.string().optional(),
      status: z.string().optional(),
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
    const { countSessionService } = await import('../services/count-session.service');
    return await countSessionService.listSessions({
      ...payload,
      companyId: ctx.companyId.toString(),
    });
  });


