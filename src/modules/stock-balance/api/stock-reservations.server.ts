/**
 * Stock Reservations Server Functions
 * Feature: 007-stock-balance-engine (US4 / T031)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server';
import { getTenantContext } from '@/modules/products/api/tenant-context.server';
import { authorizeOperation } from '@/modules/rbac/services/operation-authorizer.server';
import { StockReservationsService } from '../services/stock-reservations.service';
import {
  CreateReservationRequestSchema,
  FulfillReservationRequestSchema,
  ReleaseReservationRequestSchema,
  GetReservationByIdRequestSchema,
} from '../schemas/stock-reservation.schema';

const reservationService = new StockReservationsService();

export const createStockReservationServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => CreateReservationRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ isMutation: true });
    await authorizeOperation({
      requiredPermission: 'inventory.stock.view',
      employeeId: ctx.employeeId?.toString(),
      throwOnDenied: true,
    });

    return await reservationService.createReservation(
      {
        ...data,
        companyId: ctx.companyId.toString(),
      },
      ctx.employeeId?.toString()
    );
  });

export const fulfillStockReservationServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => FulfillReservationRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ isMutation: true });
    await authorizeOperation({
      requiredPermission: 'inventory.stock.view',
      employeeId: ctx.employeeId?.toString(),
      throwOnDenied: true,
    });

    return await reservationService.fulfillReservation(data, ctx.employeeId?.toString());
  });

export const releaseStockReservationServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => ReleaseReservationRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ isMutation: true });
    await authorizeOperation({
      requiredPermission: 'inventory.stock.view',
      employeeId: ctx.employeeId?.toString(),
      throwOnDenied: true,
    });

    return await reservationService.releaseReservation(data, ctx.employeeId?.toString());
  });

export const expireOverdueReservationsServerFn = createServerFn({ method: 'POST' })
  .handler(async () => {
    const ctx = await requireAuthenticatedContext({ isMutation: true });
    await authorizeOperation({
      requiredPermission: 'inventory.stock.view',
      employeeId: ctx.employeeId?.toString(),
      throwOnDenied: true,
    });

    return await reservationService.expireOverdueReservations(ctx.companyId);
  });

export const getStockReservationByIdServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => GetReservationByIdRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    await authorizeOperation({
      requiredPermission: 'inventory.stock.view',
      employeeId: ctx.employeeId?.toString(),
      throwOnDenied: true,
    });

    return await reservationService.getReservationById(
      data.reservationId,
      ctx.companyId.toString()
    );
  });

export const listStockReservationsServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        status: z.string().optional(),
        referenceType: z.string().optional(),
        page: z.number().int().min(1).default(1),
        pageSize: z.number().int().min(1).max(100).default(50),
      })
      .optional()
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    const where: any = { companyId: ctx.companyId };

    if (data?.status) {
      where.status = data.status;
    }
    if (data?.referenceType) {
      where.referenceType = data.referenceType;
    }

    const page = data?.page ?? 1;
    const pageSize = data?.pageSize ?? 50;
    const skip = (page - 1) * pageSize;

    const [reservations, total] = await Promise.all([
      prisma.stockReservation.findMany({
        where,
        include: {
          createdByEmployee: { select: { firstName: true, lastName: true } },
          lines: {
            include: {
              inventoryItem: { select: { inventoryCode: true } },
              warehouse: { select: { name: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: pageSize,
      }),
      prisma.stockReservation.count({ where }),
    ]);

    return {
      data: reservations.map((r) => ({
        id: r.id.toString(),
        reservationNumber: r.reservationNumber,
        referenceType: r.referenceType,
        referenceId: r.referenceId,
        status: r.status,
        expiresAt: r.expiresAt.toISOString(),
        notes: r.notes,
        createdByEmployeeName: r.createdByEmployee
          ? `${r.createdByEmployee.firstName} ${r.createdByEmployee.lastName}`.trim()
          : null,
        createdAt: r.createdAt.toISOString(),
        linesCount: r.lines.length,
        lines: r.lines.map((l) => ({
          id: l.id.toString(),
          inventoryItemId: l.inventoryItemId.toString(),
          inventoryCode: l.inventoryItem.inventoryCode,
          warehouseName: l.warehouse.name,
          quantityRequested: l.quantityRequested.toString(),
          quantityReserved: l.quantityReserved.toString(),
          quantityFulfilled: l.quantityFulfilled.toString(),
          quantityReleased: l.quantityReleased.toString(),
        })),
      })),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  });

