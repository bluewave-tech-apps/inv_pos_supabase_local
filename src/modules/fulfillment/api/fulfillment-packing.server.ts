/**
 * Server Functions for Multi-Package Packing Operations
 * Feature: 020-fulfillment-shipment-management
 * @module modules/fulfillment/api/fulfillment-packing.server
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server';
import {
  CreatePackageSchema,
  UpdatePackageDimensionsSchema,
  CompletePackingSchema,
} from '../schemas/packing-operations.schema';
import { prisma } from '@/lib/db/prisma';

export const createPackageFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      data: CreatePackageSchema,
      actorEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'sales.fulfillment.pack',
      isMutation: true,
    });
    const { fulfillmentPackingService } = await import(
      '../services/fulfillment-packing.service'
    );
    return await fulfillmentPackingService.createPackage(
      { ...payload.data, companyId: ctx.companyId.toString() },
      ctx.employeeId.toString()
    );
  });

export const updatePackageDimensionsFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      data: UpdatePackageDimensionsSchema,
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'sales.fulfillment.pack',
      isMutation: true,
    });
    const { fulfillmentPackingService } = await import(
      '../services/fulfillment-packing.service'
    );
    return await fulfillmentPackingService.updateDimensions({
      ...payload.data,
      companyId: ctx.companyId.toString(),
    });
  });

export const completePackingFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      data: CompletePackingSchema,
      actorEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'sales.fulfillment.pack',
      isMutation: true,
    });
    const { fulfillmentPackingService } = await import(
      '../services/fulfillment-packing.service'
    );
    return await fulfillmentPackingService.completePacking(
      { ...payload.data, companyId: ctx.companyId.toString() },
      ctx.employeeId.toString()
    );
  });

export const listPackagesForFulfillmentFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      fulfillmentId: z.string(),
      companyId: z.string().optional(),
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'sales.fulfillment.view',
    });
    const packages = await prisma.package.findMany({
      where: {
        fulfillmentId: BigInt(payload.fulfillmentId),
        companyId: ctx.companyId,
      },
      include: {
        items: {
          include: {
            inventoryItem: { select: { inventoryCode: true } },
            unitOfMeasure: { select: { name: true } },
          },
        },
        packedByEmployee: { select: { firstName: true, lastName: true } },
      },
      orderBy: { packedAt: 'asc' },
    });

    return packages.map((pkg) => ({
      id: pkg.id.toString(),
      packageNumber: pkg.packageNumber,
      packageBarcode: pkg.packageBarcode,
      packageType: pkg.packageType,
      grossWeightKg: pkg.grossWeightKg ? Number(pkg.grossWeightKg) : null,
      netWeightKg: pkg.netWeightKg ? Number(pkg.netWeightKg) : null,
      lengthCm: pkg.lengthCm ? Number(pkg.lengthCm) : null,
      widthCm: pkg.widthCm ? Number(pkg.widthCm) : null,
      heightCm: pkg.heightCm ? Number(pkg.heightCm) : null,
      isLocked: pkg.isLocked,
      packedByEmployeeName: pkg.packedByEmployee
        ? `${pkg.packedByEmployee.firstName} ${pkg.packedByEmployee.lastName}`
        : null,
      itemsCount: pkg.items.length,
      items: pkg.items.map((i) => ({
        id: i.id.toString(),
        productName: i.inventoryItem.inventoryCode,
        packedQuantity: Number(i.packedQuantity),
        unitOfMeasureName: i.unitOfMeasure.name,
      })),
      packedAt: pkg.packedAt.toISOString(),
    }));
  });
