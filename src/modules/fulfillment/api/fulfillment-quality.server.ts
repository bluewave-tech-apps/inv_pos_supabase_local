/**
 * Server Functions for Quality Inspection Operations
 * Feature: 020-fulfillment-shipment-management
 * @module modules/fulfillment/api/fulfillment-quality.server
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server';
import {
  RecordQualityInspectionSchema,
  ManagerQualityOverrideSchema,
} from '../schemas/quality-inspection.schema';
import { prisma } from '@/lib/db/prisma';

export const recordQualityInspectionFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      data: RecordQualityInspectionSchema,
      actorEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['sales.fulfillment.pack', 'sales.fulfillment.pick'],
      isMutation: true,
    });
    const { fulfillmentQualityService } = await import(
      '../services/fulfillment-quality.service'
    );
    return await fulfillmentQualityService.recordInspection(
      { ...payload.data, companyId: ctx.companyId.toString() },
      ctx.employeeId.toString()
    );
  });

export const approveQualityOverrideFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      data: ManagerQualityOverrideSchema,
      actorEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'sales.fulfillment.manage_backorders',
      isMutation: true,
    });
    const { fulfillmentQualityService } = await import(
      '../services/fulfillment-quality.service'
    );
    return await fulfillmentQualityService.approveQualityOverride(
      { ...payload.data, companyId: ctx.companyId.toString() },
      ctx.employeeId.toString()
    );
  });

export const listQualityInspectionsFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      companyId: z.string().optional(),
      fulfillmentId: z.string().optional(),
      overallOutcome: z.string().optional(),
      limit: z.number().optional().default(50),
      offset: z.number().optional().default(0),
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'sales.fulfillment.view',
    });
    const companyIdBigInt = ctx.companyId;

    const inspections = await prisma.qualityInspectionRecord.findMany({
      where: {
        companyId: companyIdBigInt,
        fulfillmentId: payload.fulfillmentId ? BigInt(payload.fulfillmentId) : undefined,
        overallOutcome: payload.overallOutcome ? (payload.overallOutcome as any) : undefined,
      },
      include: {
        fulfillment: { select: { id: true, fulfillmentNumber: true } },
        inspectorEmployee: { select: { id: true, firstName: true, lastName: true } },
        items: true,
      },
      orderBy: { inspectedAt: 'desc' },
      take: payload.limit,
      skip: payload.offset,
    });

    return inspections.map((i) => ({
      id: i.id.toString(),
      inspectionNumber: i.inspectionNumber,
      fulfillmentId: i.fulfillmentId.toString(),
      fulfillmentNumber: i.fulfillment.fulfillmentNumber,
      roundNumber: i.roundNumber,
      overallOutcome: i.overallOutcome,
      isManagerOverride: i.isManagerOverride,
      inspectorEmployeeName: i.inspectorEmployee
        ? `${i.inspectorEmployee.firstName} ${i.inspectorEmployee.lastName}`
        : null,
      itemsCount: i.items.length,
      inspectedAt: i.inspectedAt.toISOString(),
    }));
  });
