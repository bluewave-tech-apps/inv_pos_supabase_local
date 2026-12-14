/**
 * Server Functions for Fulfillment Creation & Allocation
 * Feature: 020-fulfillment-shipment-management
 * @module modules/fulfillment/api/fulfillment-allocation.server
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server';
import {
  CreateFulfillmentRequestSchema,
  AllocateFulfillmentRequestSchema,
  CrossBranchApprovalRequestSchema,
  CancelFulfillmentRequestSchema,
} from '../schemas/fulfillment-allocation.schema';
import { prisma } from '@/lib/db/prisma';

export const createFulfillmentFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      data: CreateFulfillmentRequestSchema,
      actorEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'sales.fulfillment.create',
      isMutation: true,
    });
    const { fulfillmentAllocationService } = await import(
      '../services/fulfillment-allocation.service'
    );
    return await fulfillmentAllocationService.createFulfillmentFromOrder(
      { ...payload.data, companyId: ctx.companyId.toString() },
      ctx.employeeId.toString()
    );
  });

export const allocateFulfillmentFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      data: AllocateFulfillmentRequestSchema,
      actorEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'sales.fulfillment.create',
      isMutation: true,
    });
    const { fulfillmentAllocationService } = await import(
      '../services/fulfillment-allocation.service'
    );
    return await fulfillmentAllocationService.allocateFulfillment(
      { ...payload.data, companyId: ctx.companyId.toString() },
      ctx.employeeId.toString()
    );
  });

export const approveCrossBranchFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      data: CrossBranchApprovalRequestSchema,
      actorEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'sales.fulfillment.manage_backorders',
      isMutation: true,
    });
    const { fulfillmentAllocationService } = await import(
      '../services/fulfillment-allocation.service'
    );
    return await fulfillmentAllocationService.approveCrossBranchFulfillment(
      { ...payload.data, companyId: ctx.companyId.toString() },
      ctx.employeeId.toString()
    );
  });

export const cancelFulfillmentFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      data: CancelFulfillmentRequestSchema,
      actorEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'sales.fulfillment.cancel',
      isMutation: true,
    });
    const { fulfillmentAllocationService } = await import(
      '../services/fulfillment-allocation.service'
    );
    return await fulfillmentAllocationService.cancelFulfillment(
      { ...payload.data, companyId: ctx.companyId.toString() },
      ctx.employeeId.toString()
    );
  });

export const splitAllocationFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      fulfillmentId: z.string(),
      companyId: z.string().optional(),
      actorEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['sales.fulfillment.partial', 'sales.fulfillment.create'],
      isMutation: true,
    });
    const { fulfillmentAllocationService } = await import(
      '../services/fulfillment-allocation.service'
    );
    return await fulfillmentAllocationService.splitAllocationAcrossWarehouses(
      payload.fulfillmentId,
      ctx.companyId.toString(),
      ctx.employeeId.toString()
    );
  });

export const listAwaitingFulfillmentFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      companyId: z.string().optional(),
      branchId: z.string().optional(),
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

    const orders = await prisma.salesOrder.findMany({
      where: {
        companyId: companyIdBigInt,
        branchId: payload.branchId ? BigInt(payload.branchId) : undefined,
        status: { in: ['CONFIRMED', 'PROCESSING', 'PARTIALLY_FULFILLED'] },
        fulfillmentStatus: { not: 'FULFILLED' },
        orderNumber: payload.search
          ? { contains: payload.search, mode: 'insensitive' }
          : undefined,
      },
      include: {
        customer: { select: { id: true, name: true, phone: true } },
        lines: {
          include: {
            inventoryItem: { select: { id: true, inventoryCode: true, stockUomId: true } },
            warehouse: { select: { id: true, name: true } },
          },
        },
        orderFulfillments: {
          where: { status: { not: 'CANCELLED' } },
          select: {
            id: true,
            fulfillmentNumber: true,
            status: true,
            lines: {
              select: {
                salesOrderLineId: true,
                requestedQuantity: true,
                issuedQuantity: true,
                cancelledQuantity: true,
              },
            },
          },
        },
      },
      orderBy: { orderDate: 'desc' },
      take: payload.limit,
      skip: payload.offset,
    });

    return orders
      .map((o) => {
        const allocatedByLine = new Map<string, number>();
        for (const f of o.orderFulfillments) {
          for (const fl of f.lines) {
            const openAllocated = Math.max(
              0,
              Number(fl.requestedQuantity) -
                Number(fl.issuedQuantity) -
                Number(fl.cancelledQuantity)
            );
            const key = fl.salesOrderLineId.toString();
            allocatedByLine.set(key, (allocatedByLine.get(key) ?? 0) + openAllocated);
          }
        }

        const remainingLines = o.lines
          .map((l) => {
            const orderedQuantity = Number(l.orderedQuantity);
            const fulfilledQuantity = Number(l.fulfilledQuantity);
            const allocatedQuantity = allocatedByLine.get(l.id.toString()) ?? 0;
            const remainingToAllocate = Math.max(
              0,
              orderedQuantity - fulfilledQuantity - allocatedQuantity
            );
            return {
              id: l.id.toString(),
              inventoryItemId: l.inventoryItemId.toString(),
              inventoryCode: l.inventoryItem.inventoryCode,
              unitOfMeasureId: (l.unitOfMeasureId ?? l.inventoryItem.stockUomId).toString(),
              orderedQuantity,
              fulfilledQuantity,
              allocatedQuantity,
              remainingToAllocate,
              warehouseId: l.warehouseId.toString(),
              warehouseName: l.warehouse.name,
            };
          })
          .filter((l) => l.remainingToAllocate > 0);

        return {
          id: o.id.toString(),
          orderNumber: o.orderNumber,
          orderDate: o.orderDate.toISOString(),
          customerName: o.customer.name,
          customerPhone: o.customer.phone,
          grandTotal: Number(o.grandTotal),
          linesCount: remainingLines.length,
          fulfillmentsCount: o.orderFulfillments.length,
          lines: remainingLines,
        };
      })
      .filter((o) => o.lines.length > 0);
  });

export const listFulfillmentsFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      companyId: z.string().optional(),
      warehouseId: z.string().optional(),
      status: z.string().optional(),
      priority: z.string().optional(),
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

    const fulfillments = await prisma.fulfillment.findMany({
      where: {
        companyId: companyIdBigInt,
        warehouseId: payload.warehouseId ? BigInt(payload.warehouseId) : undefined,
        status: payload.status ? (payload.status as any) : undefined,
        priority: payload.priority ? (payload.priority as any) : undefined,
        fulfillmentNumber: payload.search
          ? { contains: payload.search, mode: 'insensitive' }
          : undefined,
      },
      include: {
        warehouse: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true } },
        salesOrder: { select: { id: true, orderNumber: true } },
        lines: true,
        _count: {
          select: {
            pickingTasks: true,
            packages: true,
            shipments: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: payload.limit,
      skip: payload.offset,
    });

    return fulfillments.map((f) => ({
      id: f.id.toString(),
      fulfillmentNumber: f.fulfillmentNumber,
      salesOrderNumber: f.salesOrder.orderNumber,
      salesOrderId: f.salesOrderId.toString(),
      warehouseId: f.warehouseId.toString(),
      warehouseName: f.warehouse.name,
      branchId: f.branchId.toString(),
      branchName: f.branch.name,
      status: f.status,
      priority: f.priority,
      sourceChannel: f.sourceChannel ?? null,
      linesCount: f.lines.length,
      pickingTasksCount: f._count.pickingTasks,
      packagesCount: f._count.packages,
      shipmentsCount: f._count.shipments,
      allocatedAt: f.allocatedAt?.toISOString() ?? null,
      createdAt: f.createdAt.toISOString(),
      updatedAt: f.updatedAt.toISOString(),
    }));
  });

export const getFulfillmentByIdFn = createServerFn({ method: 'GET' })
  .validator(z.object({ id: z.string(), companyId: z.string().optional() }))
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'sales.fulfillment.view',
    });
    const fulfillment = await prisma.fulfillment.findFirst({
      where: {
        id: BigInt(payload.id),
        companyId: ctx.companyId,
      },
      include: {
        warehouse: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true } },
        salesOrder: {
          select: {
            id: true,
            orderNumber: true,
            customer: { select: { name: true, phone: true } },
            shippingAddress: {
              include: {
                country: { select: { name: true, iso2: true } },
                region: { select: { name: true } },
              },
            },
          },
        },
        shippingAddress: {
          include: {
            country: { select: { name: true, iso2: true } },
            region: { select: { name: true } },
          },
        },
        lines: {
          include: {
            inventoryItem: { select: { inventoryCode: true } },
            unitOfMeasure: { select: { name: true } },
          },
        },
        pickingTasks: { orderBy: { createdAt: 'desc' } },
        packages: { orderBy: { packedAt: 'asc' } },
        shipments: { orderBy: { createdAt: 'desc' } },
        statusHistory: { orderBy: { createdAt: 'desc' } },
        exceptions: { orderBy: { createdAt: 'desc' } },
      },
    });

    if (!fulfillment) return null;

    const { fulfillmentSettingsService } = await import(
      '../services/fulfillment-settings.service'
    );
    const settings = await fulfillmentSettingsService.resolveEffectiveSettings(
      ctx.companyId.toString(),
      fulfillment.branchId.toString(),
      fulfillment.warehouseId.toString()
    );

    const resolvedAddress =
      fulfillment.shippingAddress ?? fulfillment.salesOrder.shippingAddress ?? null;

    return {
      id: fulfillment.id.toString(),
      fulfillmentNumber: fulfillment.fulfillmentNumber,
      salesOrderId: fulfillment.salesOrderId.toString(),
      salesOrderNumber: fulfillment.salesOrder.orderNumber,
      customerName: fulfillment.salesOrder.customer?.name ?? '',
      customerPhone: fulfillment.salesOrder.customer?.phone ?? '',
      warehouseId: fulfillment.warehouseId.toString(),
      warehouseName: fulfillment.warehouse.name,
      branchId: fulfillment.branchId.toString(),
      branchName: fulfillment.branch.name,
      status: fulfillment.status,
      priority: fulfillment.priority,
      sourceChannel: fulfillment.sourceChannel ?? null,
      requireQualityInspection: Boolean(settings?.requireQualityInspection),
      crossBranchApproved: fulfillment.crossBranchApproved,
      notes: fulfillment.notes,
      allocatedAt: fulfillment.allocatedAt?.toISOString() ?? null,
      pickedAt: fulfillment.pickedAt?.toISOString() ?? null,
      packedAt: fulfillment.packedAt?.toISOString() ?? null,
      completedAt: fulfillment.completedAt?.toISOString() ?? null,
      createdAt: fulfillment.createdAt.toISOString(),
      defaultShippingAddress: {
        recipientName: fulfillment.salesOrder.customer?.name ?? '',
        recipientPhone: fulfillment.salesOrder.customer?.phone ?? '',
        country:
          resolvedAddress?.country?.iso2 || resolvedAddress?.country?.name || '',
        region: resolvedAddress?.region?.name ?? null,
        city: resolvedAddress?.cityName ?? '',
        district: resolvedAddress?.district ?? null,
        street: resolvedAddress?.street ?? '',
        building: resolvedAddress?.buildingNumber ?? null,
        floor: resolvedAddress?.floorNumber ?? null,
        apartment: resolvedAddress?.apartmentNumber ?? null,
        postalCode: resolvedAddress?.postalCode ?? null,
      },
      lines: fulfillment.lines.map((l) => ({
        id: l.id.toString(),
        inventoryItemId: l.inventoryItemId.toString(),
        productName: l.inventoryItem.inventoryCode,
        requestedQuantity: Number(l.requestedQuantity),
        reservedQuantity: Number(l.reservedQuantity),
        pickedQuantity: Number(l.pickedQuantity),
        acceptedQuantity: Number(l.acceptedQuantity),
        packedQuantity: Number(l.packedQuantity),
        issuedQuantity: Number(l.issuedQuantity),
        unitOfMeasureName: l.unitOfMeasure.name,
      })),
      pickingTasksCount: fulfillment.pickingTasks.length,
      packagesCount: fulfillment.packages.length,
      shipmentsCount: fulfillment.shipments.length,
      pickingTasks: fulfillment.pickingTasks.map((pt) => ({
        id: pt.id.toString(),
        taskNumber: pt.taskNumber,
        status: pt.status,
        createdAt: pt.createdAt.toISOString(),
      })),
      packages: fulfillment.packages.map((pkg) => ({
        id: pkg.id.toString(),
        packageNumber: pkg.packageNumber,
        packageBarcode: pkg.packageBarcode,
        packageType: pkg.packageType,
        isLocked: pkg.isLocked,
        packedAt: pkg.packedAt.toISOString(),
      })),
      shipments: fulfillment.shipments.map((shp) => ({
        id: shp.id.toString(),
        shipmentNumber: shp.shipmentNumber,
        shipmentType: shp.shipmentType,
        status: shp.status,
        trackingNumber: shp.trackingNumber ?? null,
        pickupVerificationCode: shp.pickupVerificationCode ?? null,
        goodsIssueTransactionId: shp.goodsIssueTransactionId?.toString() ?? null,
        createdAt: shp.createdAt.toISOString(),
      })),
      statusHistory: fulfillment.statusHistory.map((sh) => ({
        id: sh.id.toString(),
        previousStatus: sh.previousStatus,
        newStatus: sh.newStatus,
        operationType: sh.operationType,
        reason: sh.reason,
        createdAt: sh.createdAt.toISOString(),
      })),
      exceptions: fulfillment.exceptions.map((ex) => ({
        id: ex.id.toString(),
        exceptionType: ex.exceptionType,
        severity: ex.severity,
        status: ex.status,
        description: ex.description,
        createdAt: ex.createdAt.toISOString(),
      })),
    };
  });

export const listCandidateWarehousesFn = createServerFn({ method: 'GET' }).handler(
  async () => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'sales.fulfillment.view',
    });
    const { FULFILLABLE_WAREHOUSE_WHERE } = await import(
      '@/modules/warehouse/utils/warehouse-filters'
    );
    const warehouses = await prisma.warehouse.findMany({
      where: {
        branch: { companyId: ctx.companyId },
        ...FULFILLABLE_WAREHOUSE_WHERE,
      },
      include: {
        branch: { select: { name: true } },
      },
      orderBy: [{ isCentral: 'desc' }, { name: 'asc' }],
    });

    return warehouses.map((w) => ({
      id: w.id.toString(),
      name: w.name,
      branchName: w.branch?.name ?? '',
      isCentral: w.isCentral,
      canFullyFulfill: true,
    }));
  }
);
