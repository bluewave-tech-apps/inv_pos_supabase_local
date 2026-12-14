/**
 * Server Functions for Warehouse Picking Operations
 * Feature: 020-fulfillment-shipment-management
 * @module modules/fulfillment/api/fulfillment-picking.server
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server';
import {
  CreatePickingTaskSchema,
  AssignPickingTaskSchema,
  ConfirmPickingTaskSchema,
  RecordShortageSchema,
  RecordDamagedStockSchema,
} from '../schemas/warehouse-picking.schema';
import { prisma } from '@/lib/db/prisma';

export const createPickingTaskFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      data: CreatePickingTaskSchema,
      actorEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'sales.fulfillment.pick',
      isMutation: true,
    });
    const { fulfillmentPickingService } = await import(
      '../services/fulfillment-picking.service'
    );
    return await fulfillmentPickingService.createPickingTask(
      { ...payload.data, companyId: ctx.companyId.toString() },
      ctx.employeeId.toString()
    );
  });

export const assignPickingTaskFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      data: AssignPickingTaskSchema,
      actorEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'sales.fulfillment.pick',
      isMutation: true,
    });
    const { fulfillmentPickingService } = await import(
      '../services/fulfillment-picking.service'
    );
    return await fulfillmentPickingService.assignTask(
      { ...payload.data, companyId: ctx.companyId.toString() },
      ctx.employeeId.toString()
    );
  });

export const startPickingFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      taskId: z.string(),
      companyId: z.string().optional(),
      actorEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'sales.fulfillment.pick',
      isMutation: true,
    });
    const { fulfillmentPickingService } = await import(
      '../services/fulfillment-picking.service'
    );
    return await fulfillmentPickingService.startPicking(
      payload.taskId,
      ctx.companyId.toString(),
      ctx.employeeId.toString()
    );
  });

export const confirmPickingTaskFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      data: ConfirmPickingTaskSchema,
      actorEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'sales.fulfillment.pick',
      isMutation: true,
    });
    const { fulfillmentPickingService } = await import(
      '../services/fulfillment-picking.service'
    );
    return await fulfillmentPickingService.confirmPickedItems(
      { ...payload.data, companyId: ctx.companyId.toString() },
      ctx.employeeId.toString()
    );
  });

export const recordShortageFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      data: RecordShortageSchema,
      actorEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'sales.fulfillment.pick',
      isMutation: true,
    });
    const { fulfillmentPickingService } = await import(
      '../services/fulfillment-picking.service'
    );
    return await fulfillmentPickingService.recordShortage(
      { ...payload.data, companyId: ctx.companyId.toString() },
      ctx.employeeId.toString()
    );
  });

export const recordDamagedStockFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      data: RecordDamagedStockSchema,
      actorEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'sales.fulfillment.pick',
      isMutation: true,
    });
    const { fulfillmentPickingService } = await import(
      '../services/fulfillment-picking.service'
    );
    return await fulfillmentPickingService.recordDamagedItems(
      { ...payload.data, companyId: ctx.companyId.toString() },
      ctx.employeeId.toString()
    );
  });

export const listPickingTasksFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      companyId: z.string().optional(),
      warehouseId: z.string().optional(),
      status: z.string().optional(),
      assignedToEmployeeId: z.string().optional(),
      search: z.string().optional(),
      limit: z.number().optional().default(50),
      offset: z.number().optional().default(0),
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'sales.fulfillment.view',
    });
    const companyIdBigInt = ctx.companyId;

    const tasks = await prisma.pickingTask.findMany({
      where: {
        companyId: companyIdBigInt,
        warehouseId: payload.warehouseId ? BigInt(payload.warehouseId) : undefined,
        status: payload.status ? (payload.status as any) : undefined,
        assignedToEmployeeId: payload.assignedToEmployeeId
          ? BigInt(payload.assignedToEmployeeId)
          : undefined,
        taskNumber: payload.search
          ? { contains: payload.search, mode: 'insensitive' }
          : undefined,
      },
      include: {
        warehouse: { select: { id: true, name: true } },
        fulfillment: { select: { id: true, fulfillmentNumber: true } },
        assignedToEmployee: { select: { id: true, firstName: true, lastName: true } },
        items: true,
      },
      orderBy: { createdAt: 'desc' },
      take: payload.limit,
      skip: payload.offset,
    });

    return tasks.map((t) => ({
      id: t.id.toString(),
      taskNumber: t.taskNumber,
      fulfillmentId: t.fulfillmentId.toString(),
      fulfillmentNumber: t.fulfillment.fulfillmentNumber,
      warehouseId: t.warehouseId.toString(),
      warehouseName: t.warehouse.name,
      status: t.status,
      assignedToEmployeeId: t.assignedToEmployeeId?.toString() ?? null,
      assignedToEmployeeName: t.assignedToEmployee
        ? `${t.assignedToEmployee.firstName} ${t.assignedToEmployee.lastName}`
        : null,
      itemsCount: t.items.length,
      startedAt: t.startedAt?.toISOString() ?? null,
      completedAt: t.completedAt?.toISOString() ?? null,
      createdAt: t.createdAt.toISOString(),
    }));
  });

export const getPickingTaskByIdFn = createServerFn({ method: 'GET' })
  .validator(z.object({ id: z.string(), companyId: z.string().optional() }))
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'sales.fulfillment.view',
    });
    const task = await prisma.pickingTask.findFirst({
      where: {
        id: BigInt(payload.id),
        companyId: ctx.companyId,
      },
      include: {
        warehouse: { select: { id: true, name: true } },
        fulfillment: { select: { id: true, fulfillmentNumber: true } },
        assignedToEmployee: { select: { id: true, firstName: true, lastName: true } },
        items: {
          include: {
            inventoryItem: { select: { inventoryCode: true, description: true } },
            location: { select: { locationCode: true } },
            batch: { select: { batchNumber: true } },
            serials: true,
          },
        },
      },
    });

    if (!task) return null;

    return {
      id: task.id.toString(),
      taskNumber: task.taskNumber,
      fulfillmentId: task.fulfillmentId.toString(),
      fulfillmentNumber: task.fulfillment.fulfillmentNumber,
      warehouseId: task.warehouseId.toString(),
      warehouseName: task.warehouse.name,
      status: task.status,
      assignedToEmployeeId: task.assignedToEmployeeId?.toString() ?? null,
      assignedToEmployeeName: task.assignedToEmployee
        ? `${task.assignedToEmployee.firstName} ${task.assignedToEmployee.lastName}`
        : null,
      startedAt: task.startedAt?.toISOString() ?? null,
      completedAt: task.completedAt?.toISOString() ?? null,
      notes: task.notes,
      items: task.items.map((i) => ({
        id: i.id.toString(),
        inventoryItemId: i.inventoryItemId.toString(),
        productName: i.inventoryItem.inventoryCode,
        sku: i.inventoryItem.inventoryCode,
        locationCode: i.location?.locationCode ?? null,
        batchNumber: i.batch?.batchNumber ?? null,
        requestedQuantity: Number(i.requestedQuantity),
        pickedQuantity: Number(i.pickedQuantity),
        shortageQuantity: Number(i.shortageQuantity),
        damagedQuantity: Number(i.damagedQuantity),
        serials: i.serials.map((s) => s.serialNumber),
      })),
    };
  });
