/**
 * Multi-Warehouse Fulfillment, Picking, Packing & Goods Issue Server Functions
 * Feature: 016-sales-management (T037)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { AuthGuardError, requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server';
import { salesFulfillmentService } from '../services/sales-fulfillment.service';
import { salesGoodsIssueService } from '../services/sales-goods-issue.service';
import {
  CreateFulfillmentRequestSchema,
  UpdatePickingProgressSchema,
  VerifyPackingRequestSchema,
  DispatchFulfillmentRequestSchema,
} from '../schemas/sales.schema';

export const createFulfillmentServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => CreateFulfillmentRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'sales.fulfillment.create',
      isMutation: true,
    });
    const order = await prisma.salesOrder.findFirst({
      where: { id: BigInt(data.salesOrderId), companyId: ctx.companyId },
      select: { id: true },
    });
    if (!order) {
      throw new AuthGuardError('FORBIDDEN: Sales order not found in your company.', 403, 'FORBIDDEN');
    }
    return await salesFulfillmentService.createFulfillment(
      data,
      ctx.employeeId.toString()
    );
  });

export const listFulfillmentsServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        warehouseId: z.string().optional(),
        status: z.string().optional(),
        salesOrderId: z.string().optional(),
        page: z.number().int().optional(),
        pageSize: z.number().int().optional(),
      })
      .optional()
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'sales.fulfillment.view',
    });
    return await salesFulfillmentService.listFulfillments({
      companyId: ctx.companyId.toString(),
      warehouseId: data?.warehouseId,
      status: data?.status,
      salesOrderId: data?.salesOrderId,
      page: data?.page,
      pageSize: data?.pageSize,
    });
  });

export const getFulfillmentByIdServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => z.object({ fulfillmentId: z.string() }).parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'sales.fulfillment.view',
    });
    const owned = await prisma.fulfillment.findFirst({
      where: { id: BigInt(data.fulfillmentId), companyId: ctx.companyId },
      select: { id: true },
    });
    if (!owned) {
      throw new AuthGuardError('FORBIDDEN: Fulfillment not found in your company.', 403, 'FORBIDDEN');
    }
    return await salesFulfillmentService.getFulfillmentById(data.fulfillmentId);
  });

export const updatePickingServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => UpdatePickingProgressSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'sales.fulfillment.pick',
      isMutation: true,
    });
    const owned = await prisma.fulfillment.findFirst({
      where: { id: BigInt(data.fulfillmentId), companyId: ctx.companyId },
      select: { id: true },
    });
    if (!owned) {
      throw new AuthGuardError('FORBIDDEN: Fulfillment not found in your company.', 403, 'FORBIDDEN');
    }
    return await salesFulfillmentService.updatePicking(
      data,
      ctx.employeeId.toString()
    );
  });

export const verifyPackingServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => VerifyPackingRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'sales.fulfillment.pack',
      isMutation: true,
    });
    const owned = await prisma.fulfillment.findFirst({
      where: { id: BigInt(data.fulfillmentId), companyId: ctx.companyId },
      select: { id: true },
    });
    if (!owned) {
      throw new AuthGuardError('FORBIDDEN: Fulfillment not found in your company.', 403, 'FORBIDDEN');
    }
    return await salesFulfillmentService.verifyPacking(
      data,
      ctx.employeeId.toString()
    );
  });

export const dispatchFulfillmentServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => DispatchFulfillmentRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'sales.fulfillment.dispatch',
      isMutation: true,
    });
    const owned = await prisma.fulfillment.findFirst({
      where: { id: BigInt(data.fulfillmentId), companyId: ctx.companyId },
      select: { id: true },
    });
    if (!owned) {
      throw new AuthGuardError('FORBIDDEN: Fulfillment not found in your company.', 403, 'FORBIDDEN');
    }
    return await salesGoodsIssueService.dispatchFulfillment(
      data,
      ctx.employeeId.toString()
    );
  });
