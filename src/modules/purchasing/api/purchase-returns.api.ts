/**
 * Server Functions for Purchase Returns
 * Feature: 010-transactions-management (US6: T047)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server';
import {
  CreatePurchaseReturnRequestSchema,
  PostPurchaseReturnRequestSchema,
  purchaseReturnService,
} from '../services/purchase-return.service';

export const createPurchaseReturnServerFn = createServerFn({ method: 'POST' })
  .validator(
    (input: unknown) =>
      CreatePurchaseReturnRequestSchema.extend({
        createdByEmployeeId: z.string().optional(),
      }).parse(input)
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'purchasing.returns' });
    const { createdByEmployeeId: _ignored, ...payload } = data;
    return await purchaseReturnService.createPurchaseReturn(
      { ...payload, companyId: ctx.companyId.toString() },
      ctx.employeeId.toString()
    );
  });

export const approvePurchaseReturnServerFn = createServerFn({ method: 'POST' })
  .validator(
    (input: unknown) =>
      z
        .object({
          purchaseReturnId: z.string().min(1),
          approverEmployeeId: z.string().min(1).optional(),
          notes: z.string().optional(),
        })
        .parse(input)
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'purchasing.approvals' });
    return await purchaseReturnService.approvePurchaseReturn({
      ...data,
      approverEmployeeId: ctx.employeeId.toString(),
    });
  });

export const postPurchaseReturnServerFn = createServerFn({ method: 'POST' })
  .validator(
    (input: unknown) =>
      PostPurchaseReturnRequestSchema.extend({
        actorEmployeeId: z.string().optional(),
      }).parse(input)
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'purchasing.returns' });
    const { prisma } = await import('@/lib/db/prisma');
    const existing = await prisma.purchaseReturn.findFirst({
      where: { id: BigInt(data.purchaseReturnId), companyId: ctx.companyId },
      select: { id: true },
    });
    if (!existing) {
      throw new Error('FORBIDDEN: Purchase return does not belong to your company');
    }
    const { actorEmployeeId: _ignored, ...payload } = data;
    return await purchaseReturnService.postPurchaseReturn(
      payload,
      ctx.employeeId.toString()
    );
  });

export const listPurchaseReturnsServerFn = createServerFn({ method: 'GET' })
  .validator(
    (input: unknown) =>
      z
        .object({
          companyId: z.string().min(1).optional(),
          branchId: z.string().optional(),
          supplierId: z.string().optional(),
          status: z.string().optional(),
          limit: z.number().int().positive().max(200).optional(),
        })
        .parse(input)
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['purchasing.returns', 'purchasing.orders.view'],
      branchId: data.branchId,
    });
    return await purchaseReturnService.listPurchaseReturns({
      ...data,
      companyId: ctx.companyId.toString(),
    });
  });

