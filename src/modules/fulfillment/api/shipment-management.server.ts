/**
 * Server Functions for Shipment Management & Goods Issue Orchestration
 * Feature: 020-fulfillment-shipment-management
 * Task: T041
 * @module modules/fulfillment/api/shipment-management.server
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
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
    const { shipmentOrchestrationService } = await import(
      '../services/shipment-orchestration.service'
    );
    return await shipmentOrchestrationService.createShipmentForFulfillment(
      payload.data,
      payload.actorEmployeeId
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
    const { shipmentOrchestrationService } = await import(
      '../services/shipment-orchestration.service'
    );
    return await shipmentOrchestrationService.postGoodsIssueForShipment(
      payload.data,
      payload.actorEmployeeId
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
    const { shipmentOrchestrationService } = await import(
      '../services/shipment-orchestration.service'
    );
    return await shipmentOrchestrationService.recordCourierHandover(
      payload.data,
      payload.actorEmployeeId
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
    const { shipmentOrchestrationService } = await import(
      '../services/shipment-orchestration.service'
    );
    return await shipmentOrchestrationService.verifyCustomerPickupAndHandover(
      payload.data,
      payload.actorEmployeeId
    );
  });

export const updateShipmentAddressSnapshotFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      companyId: z.string().min(1),
      shipmentId: z.string().min(1),
      address: AddressSnapshotSchema,
    })
  )
  .handler(async ({ data: payload }) => {
    const { shipmentOrchestrationService } = await import(
      '../services/shipment-orchestration.service'
    );
    return await shipmentOrchestrationService.snapshotDeliveryAddress(
      payload.companyId,
      payload.shipmentId,
      payload.address
    );
  });

export const getShipmentDetailsFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      companyId: z.string().min(1),
      shipmentId: z.string().min(1),
    })
  )
  .handler(async ({ data: payload }) => {
    const { shipmentOrchestrationService } = await import(
      '../services/shipment-orchestration.service'
    );
    return await shipmentOrchestrationService.getShipmentDetails(
      payload.companyId,
      payload.shipmentId
    );
  });

export const listShipmentsFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      companyId: z.string().min(1),
      branchId: z.string().optional(),
      status: z.any().optional(),
      shipmentType: z.any().optional(),
      search: z.string().optional(),
      limit: z.number().optional(),
      offset: z.number().optional(),
    })
  )
  .handler(async ({ data: payload }) => {
    const { shipmentOrchestrationService } = await import(
      '../services/shipment-orchestration.service'
    );
    return await shipmentOrchestrationService.listShipments(payload);
  });
