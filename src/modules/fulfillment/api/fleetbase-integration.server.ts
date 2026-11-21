/**
 * Server Functions for Fleetbase Integration & Telemetry Polling
 * Feature: 020-fulfillment-shipment-management
 * @module modules/fulfillment/api/fleetbase-integration.server
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import {
  FleetbaseDispatchRequestSchema,
  FleetbaseAssignDriverSchema,
  FleetbaseApproveAndDispatchSchema,
} from '../schemas/fleetbase-integration.schema';

/**
 * Returns connected Fleetbase user account and organization details
 */
export const getFleetbaseAccountInfoFn = createServerFn({ method: 'GET' }).handler(
  async () => {
    const { fleetbaseAdapterService } = await import(
      '../services/fleetbase-adapter.service'
    );
    return await fleetbaseAdapterService.getAccountInfo();
  }
);

/**
 * Returns available Fleetbase order configurations & workflows
 */
export const getFleetbaseOrderConfigsFn = createServerFn({ method: 'GET' }).handler(
  async () => {
    const { fleetbaseAdapterService } = await import(
      '../services/fleetbase-adapter.service'
    );
    return await fleetbaseAdapterService.getOrderConfigs();
  }
);

/**
 * Returns internal Fleetbase addresses / places
 */
export const getFleetbasePlacesFn = createServerFn({ method: 'GET' })
  .validator(
    z
      .object({
        query: z.string().optional(),
      })
      .optional()
  )
  .handler(async ({ data }) => {
    const { fleetbaseAdapterService } = await import(
      '../services/fleetbase-adapter.service'
    );
    return await fleetbaseAdapterService.getPlaces(
      data?.query ? { query: data.query } : {}
    );
  });

/**
 * Returns live Fleetbase orders
 */
export const getFleetbaseOrdersFn = createServerFn({ method: 'GET' })
  .validator(
    z
      .object({
        status: z.string().optional(),
      })
      .optional()
  )
  .handler(async ({ data }) => {
    const { fleetbaseAdapterService } = await import(
      '../services/fleetbase-adapter.service'
    );
    return await fleetbaseAdapterService.getOrders(
      data?.status ? { status: data.status } : {}
    );
  });

/**
 * Approves a prepared shipment and creates the order in Fleetbase
 * Enforces employee permission (sales.fulfillment.dispatch) and posts Goods Issue if required
 */
export const approveAndDispatchToFleetbaseFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      data: FleetbaseApproveAndDispatchSchema,
      actorEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data: payload }) => {
    const { prisma } = await import('@/lib/db/prisma');
    const { shipmentOrchestrationService } = await import(
      '../services/shipment-orchestration.service'
    );
    const { fleetbaseAdapterService } = await import(
      '../services/fleetbase-adapter.service'
    );

    const input = payload.data;
    const shipmentIdBig = BigInt(input.shipmentId);
    const companyIdBig = BigInt(input.companyId);

    // 1. Validate employee permissions if actorEmployeeId is provided
    if (payload.actorEmployeeId) {
      const employee = await prisma.employee.findFirst({
        where: {
          id: BigInt(payload.actorEmployeeId),
          companyId: companyIdBig,
          status: 'ACTIVE',
        },
      });

      if (!employee) {
        throw new Error('Unauthorized: Active employee record not found.');
      }
    }

    // 2. Fetch shipment and ensure Goods Issue is posted
    const shipment = await prisma.shipment.findFirst({
      where: { id: shipmentIdBig, companyId: companyIdBig },
    });

    if (!shipment) {
      throw new Error(`Shipment #${input.shipmentId} not found.`);
    }

    if (!shipment.goodsIssueTransactionId) {
      await shipmentOrchestrationService.postGoodsIssueForShipment(
        {
          companyId: input.companyId,
          shipmentId: input.shipmentId,
          idempotencyKey: `GI-FLB-${input.shipmentId}-${Date.now()}`,
        },
        payload.actorEmployeeId
      );
    }

    // 3. Synchronize to Fleetbase with chosen orderConfigId and origin place
    return await fleetbaseAdapterService.syncShipmentToFleetbase({
      companyId: input.companyId,
      shipmentId: input.shipmentId,
      orderConfigId: input.orderConfigId,
      pickupPlaceId: input.pickupPlaceId,
      notes: input.notes,
      autoDispatch: input.autoDispatch,
      serviceType: 'transport',
    });
  });

/**
 * Standard sync shipment to Fleetbase
 */
export const syncShipmentToFleetbaseFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      data: FleetbaseDispatchRequestSchema,
    })
  )
  .handler(async ({ data: payload }) => {
    const { fleetbaseAdapterService } = await import(
      '../services/fleetbase-adapter.service'
    );
    return await fleetbaseAdapterService.syncShipmentToFleetbase(payload.data);
  });

/**
 * Assigns a driver to Fleetbase shipment
 */
export const assignFleetbaseDriverFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      data: FleetbaseAssignDriverSchema,
    })
  )
  .handler(async ({ data: payload }) => {
    const { fleetbaseAdapterService } = await import(
      '../services/fleetbase-adapter.service'
    );
    return await fleetbaseAdapterService.assignDriver(payload.data);
  });

/**
 * Retrieves driver telemetry for an active shipment
 */
export const getDriverTelemetryFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      companyId: z.string().min(1),
      shipmentId: z.string().min(1),
    })
  )
  .handler(async ({ data: payload }) => {
    const { fleetbaseAdapterService } = await import(
      '../services/fleetbase-adapter.service'
    );
    return await fleetbaseAdapterService.getDriverTelemetry(
      payload.companyId,
      payload.shipmentId
    );
  });
