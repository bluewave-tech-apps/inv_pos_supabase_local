/**
 * POS Cash Drawer Sessions & Reconciliation Server Functions
 * Feature: 010-transactions-management (US3: T031)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { getTenantContext } from '@/modules/products/api/tenant-context.server';
import { posSessionService } from '../services/pos-session.service';
import {
  OpenPOSSessionRequestSchema,
  ClosePOSSessionRequestSchema,
  ReconcilePOSSessionRequestSchema,
  POSCashMovementRequestSchema,
} from '../schemas/pos.schema';

export const openPOSSessionServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => OpenPOSSessionRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    return await posSessionService.openSession(
      {
        ...data,
        companyId: data.companyId || ctx.companyId,
      },
      ctx.employeeId
    );
  });

export const recordPOSCashMovementServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => POSCashMovementRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    return await posSessionService.recordCashMovement(
      {
        ...data,
        companyId: data.companyId || ctx.companyId,
      },
      ctx.employeeId
    );
  });

export const closePOSSessionServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => ClosePOSSessionRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    return await posSessionService.closeSession(
      {
        ...data,
        companyId: data.companyId || ctx.companyId,
      },
      ctx.employeeId
    );
  });

export const reconcilePOSSessionServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => ReconcilePOSSessionRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    return await posSessionService.reconcileSession({
      ...data,
      companyId: data.companyId || ctx.companyId,
      managerEmployeeId: data.managerEmployeeId || ctx.employeeId || '1',
    });
  });

export const listPOSSessionsServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        companyId: z.string().optional(),
        terminalId: z.string().optional(),
        status: z.string().optional(),
        limit: z.number().int().optional(),
      })
      .optional()
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    return await posSessionService.listSessions({
      companyId: data?.companyId || ctx.companyId,
      terminalId: data?.terminalId,
      status: data?.status,
      limit: data?.limit,
    });
  });

