/**
 * Server Functions for Shipment Management & Goods Issue Orchestration
 * Feature: 020-fulfillment-shipment-management
 * Task: T041
 * @module modules/fulfillment/api/shipment-management.server
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { serializeForClient } from '@/lib/serialization/serialize-prisma';
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server';
import {
  CreateShipmentSchema,
  PostGoodsIssueForShipmentSchema,
  CourierHandoverSchema,
  CustomerPickupHandoverSchema,
  AddressSnapshotSchema,
} from '../schemas/shipment-goods-issue.schema';

export const createShipmentFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      data: CreateShipmentSchema,
      actorEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'sales.fulfillment.dispatch',
      isMutation: true,
    });
    const { shipmentOrchestrationService } = await import(
      '../services/shipment-orchestration.service'
    );
    const created = await shipmentOrchestrationService.createShipmentForFulfillment(
      { ...payload.data, companyId: ctx.companyId.toString() },
      ctx.employeeId.toString()
    );
    return {
      id: created.id.toString(),
      shipmentNumber: created.shipmentNumber,
      fulfillmentId: created.fulfillmentId.toString(),
      shipmentType: created.shipmentType,
      status: created.status,
      pickupVerificationCode: created.pickupVerificationCode ?? null,
      createdAt: created.createdAt.toISOString(),
    };
  });

export const postGoodsIssueForShipmentFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      data: PostGoodsIssueForShipmentSchema,
      actorEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'sales.fulfillment.dispatch',
      isMutation: true,
    });
    const { shipmentOrchestrationService } = await import(
      '../services/shipment-orchestration.service'
    );
    const result = await shipmentOrchestrationService.postGoodsIssueForShipment(
      { ...payload.data, companyId: ctx.companyId.toString() },
      ctx.employeeId.toString()
    );
    return serializeForClient(result);
  });

export const recordCourierHandoverFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      data: CourierHandoverSchema,
      actorEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'sales.fulfillment.dispatch',
      isMutation: true,
    });
    const { shipmentOrchestrationService } = await import(
      '../services/shipment-orchestration.service'
    );
    const updated = await shipmentOrchestrationService.recordCourierHandover(
      { ...payload.data, companyId: ctx.companyId.toString() },
      ctx.employeeId.toString()
    );
    return serializeForClient(updated);
  });

export const verifyCustomerPickupAndHandoverFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      data: CustomerPickupHandoverSchema,
      actorEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'sales.fulfillment.dispatch',
      isMutation: true,
    });
    const { shipmentOrchestrationService } = await import(
      '../services/shipment-orchestration.service'
    );
    const updated = await shipmentOrchestrationService.verifyCustomerPickupAndHandover(
      { ...payload.data, companyId: ctx.companyId.toString() },
      ctx.employeeId.toString()
    );
    return serializeForClient(updated);
  });

export const updateShipmentAddressSnapshotFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      companyId: z.string().min(1).optional(),
      shipmentId: z.string().min(1),
      address: AddressSnapshotSchema,
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'sales.fulfillment.dispatch',
      isMutation: true,
    });
    const { shipmentOrchestrationService } = await import(
      '../services/shipment-orchestration.service'
    );
    const snapshot = await shipmentOrchestrationService.snapshotDeliveryAddress(
      ctx.companyId.toString(),
      payload.shipmentId,
      payload.address
    );
    return serializeForClient(snapshot);
  });

export const getShipmentDetailsFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      companyId: z.string().min(1).optional(),
      shipmentId: z.string().min(1),
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'sales.fulfillment.view',
    });
    const { shipmentOrchestrationService } = await import(
      '../services/shipment-orchestration.service'
    );
    const details = await shipmentOrchestrationService.getShipmentDetails(
      ctx.companyId.toString(),
      payload.shipmentId
    );
    return serializeForClient(details);
  });

export const listShipmentsFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      companyId: z.string().min(1).optional(),
      branchId: z.string().optional(),
      status: z.any().optional(),
      shipmentType: z.any().optional(),
      search: z.string().optional(),
      limit: z.number().optional(),
      offset: z.number().optional(),
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'sales.fulfillment.view',
    });
    const { shipmentOrchestrationService } = await import(
      '../services/shipment-orchestration.service'
    );
    const result = await shipmentOrchestrationService.listShipments({
      ...payload,
      companyId: ctx.companyId.toString(),
    });
    return serializeForClient(result);
  });
