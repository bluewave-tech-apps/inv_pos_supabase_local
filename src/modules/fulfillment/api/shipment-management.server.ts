/**
 * Server Functions for Shipment Management & Goods Issue Orchestration
 * Feature: 020-fulfillment-shipment-management
 * Task: T041
 * @module modules/fulfillment/api/shipment-management.server
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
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
    const ctx = await requireAuthenticatedContext();
    const { shipmentOrchestrationService } = await import(
      '../services/shipment-orchestration.service'
    );
    return await shipmentOrchestrationService.createShipmentForFulfillment(
      { ...payload.data, companyId: ctx.companyId.toString() },
      ctx.employeeId.toString()
    );
  });

export const postGoodsIssueForShipmentFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      data: PostGoodsIssueForShipmentSchema,
      actorEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext();
    const { shipmentOrchestrationService } = await import(
      '../services/shipment-orchestration.service'
    );
    return await shipmentOrchestrationService.postGoodsIssueForShipment(
      { ...payload.data, companyId: ctx.companyId.toString() },
      ctx.employeeId.toString()
    );
  });

export const recordCourierHandoverFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      data: CourierHandoverSchema,
      actorEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext();
    const { shipmentOrchestrationService } = await import(
      '../services/shipment-orchestration.service'
    );
    return await shipmentOrchestrationService.recordCourierHandover(
      { ...payload.data, companyId: ctx.companyId.toString() },
      ctx.employeeId.toString()
    );
  });

export const verifyCustomerPickupAndHandoverFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      data: CustomerPickupHandoverSchema,
      actorEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext();
    const { shipmentOrchestrationService } = await import(
      '../services/shipment-orchestration.service'
    );
    return await shipmentOrchestrationService.verifyCustomerPickupAndHandover(
      { ...payload.data, companyId: ctx.companyId.toString() },
      ctx.employeeId.toString()
    );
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
    const ctx = await requireAuthenticatedContext();
    const { shipmentOrchestrationService } = await import(
      '../services/shipment-orchestration.service'
    );
    return await shipmentOrchestrationService.snapshotDeliveryAddress(
      ctx.companyId.toString(),
      payload.shipmentId,
      payload.address
    );
  });

export const getShipmentDetailsFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      companyId: z.string().min(1).optional(),
      shipmentId: z.string().min(1),
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext();
    const { shipmentOrchestrationService } = await import(
      '../services/shipment-orchestration.service'
    );
    return await shipmentOrchestrationService.getShipmentDetails(
      ctx.companyId.toString(),
      payload.shipmentId
    );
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
    const ctx = await requireAuthenticatedContext();
    const { shipmentOrchestrationService } = await import(
      '../services/shipment-orchestration.service'
    );
    return await shipmentOrchestrationService.listShipments({
      ...payload,
      companyId: ctx.companyId.toString(),
    });
  });
