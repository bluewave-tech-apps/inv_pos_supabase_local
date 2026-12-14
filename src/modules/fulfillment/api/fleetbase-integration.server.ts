/**
 * Server Functions for Fleetbase Integration & Telemetry Polling
 * Feature: 020-fulfillment-shipment-management
 * @module modules/fulfillment/api/fleetbase-integration.server
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server';
import { serializeForClient } from '@/lib/serialization/serialize-prisma';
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
    await requireAuthenticatedContext({
      requiredPermission: 'sales.fulfillment.view',
    });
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
    await requireAuthenticatedContext({
      requiredPermission: 'sales.fulfillment.view',
    });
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
    await requireAuthenticatedContext({
      requiredPermission: 'sales.fulfillment.view',
    });
    const { fleetbaseAdapterService } = await import(
      '../services/fleetbase-adapter.service'
    );
    return await fleetbaseAdapterService.getPlaces(
      data?.query ? { query: data.query } : {}
    );
  });

/**
 * Returns active Fleetbase customers (active customer contacts + active vendors)
 */
export const getFleetbaseCustomersFn = createServerFn({ method: 'GET' })
  .validator(
    z
      .object({
        query: z.string().optional(),
      })
      .optional()
  )
  .handler(async ({ data }) => {
    await requireAuthenticatedContext({
      requiredPermission: 'sales.fulfillment.view',
    });
    const { fleetbaseAdapterService } = await import(
      '../services/fleetbase-adapter.service'
    );
    return await fleetbaseAdapterService.getActiveCustomers(
      data?.query ? { query: data.query } : {}
    );
  });

/**
 * Returns Fleetbase service rates filtered by service type and/or order config
 */
export const getFleetbaseServiceRatesFn = createServerFn({ method: 'GET' })
  .validator(
    z
      .object({
        serviceType: z.string().optional(),
        orderConfigId: z.string().optional(),
      })
      .optional()
  )
  .handler(async ({ data }) => {
    await requireAuthenticatedContext({
      requiredPermission: 'sales.fulfillment.view',
    });
    const { fleetbaseAdapterService } = await import(
      '../services/fleetbase-adapter.service'
    );
    return await fleetbaseAdapterService.getServiceRates({
      serviceType: data?.serviceType,
      orderConfigId: data?.orderConfigId,
    });
  });

/**
 * Returns preliminary Fleetbase service quotes for a pickup/dropoff pair
 */
export const getFleetbaseServiceQuotesFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      pickup: z.string().min(1),
      dropoff: z.string().min(1),
      serviceType: z.string().optional(),
      currency: z.string().optional(),
    })
  )
  .handler(async ({ data }) => {
    await requireAuthenticatedContext({
      requiredPermission: 'sales.fulfillment.view',
    });
    const { fleetbaseAdapterService } = await import(
      '../services/fleetbase-adapter.service'
    );
    return await fleetbaseAdapterService.getServiceQuotes({
      pickup: data.pickup,
      dropoff: data.dropoff,
      serviceType: data.serviceType,
      currency: data.currency,
    });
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
    await requireAuthenticatedContext({
      requiredPermission: 'sales.fulfillment.view',
    });
    const { fleetbaseAdapterService } = await import(
      '../services/fleetbase-adapter.service'
    );
    return await fleetbaseAdapterService.getOrders(
      data?.status ? { status: data.status } : {}
    );
  });

/**
 * Approves a prepared shipment and creates the order in Fleetbase
 * Requires an authenticated active employee context and posts Goods Issue if required
 */
export const approveAndDispatchToFleetbaseFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      data: FleetbaseApproveAndDispatchSchema,
      actorEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'sales.fulfillment.dispatch',
      isMutation: true,
    });
    const { prisma } = await import('@/lib/db/prisma');
    const { shipmentOrchestrationService } = await import(
      '../services/shipment-orchestration.service'
    );
    const { fleetbaseAdapterService } = await import(
      '../services/fleetbase-adapter.service'
    );

    const input = payload.data;
    const companyIdStr = ctx.companyId.toString();
    const actorEmployeeIdStr = ctx.employeeId.toString();
    const shipmentIdBig = BigInt(input.shipmentId);
    const companyIdBig = ctx.companyId;

    // 1. Fetch shipment and ensure Goods Issue is posted
    // (Active employee + company ownership already verified by requireAuthenticatedContext)
    const shipment = await prisma.shipment.findFirst({
      where: { id: shipmentIdBig, companyId: companyIdBig },
    });

    if (!shipment) {
      throw new Error(`Shipment #${input.shipmentId} not found.`);
    }

    if (!shipment.goodsIssueTransactionId) {
      await shipmentOrchestrationService.postGoodsIssueForShipment(
        {
          companyId: companyIdStr,
          shipmentId: input.shipmentId,
          idempotencyKey: `GI-FLB-${input.shipmentId}-${Date.now()}`,
        },
        actorEmployeeIdStr
      );
    }

    // 2. Synchronize to Fleetbase with chosen customer, orderConfigId, service rate/quote, origin place, and optional dropoff place
    return await fleetbaseAdapterService.syncShipmentToFleetbase({
      companyId: companyIdStr,
      shipmentId: input.shipmentId,
      orderConfigId: input.orderConfigId,
      fleetbaseCustomerId: input.fleetbaseCustomerId,
      fleetbaseCustomerName: input.fleetbaseCustomerName,
      pickupPlaceId: input.pickupPlaceId,
      dropoffPlaceId: input.dropoffPlaceId,
      notes: input.notes,
      autoDispatch: input.autoDispatch,
      serviceType: input.serviceType || 'transport',
      serviceRateId: input.serviceRateId,
      serviceRateName: input.serviceRateName,
      serviceQuoteId: input.serviceQuoteId,
      quotedAmountMajor: input.quotedAmountMajor,
      quotedCurrency: input.quotedCurrency,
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
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'sales.fulfillment.dispatch',
      isMutation: true,
    });
    const { fleetbaseAdapterService } = await import(
      '../services/fleetbase-adapter.service'
    );
    return await fleetbaseAdapterService.syncShipmentToFleetbase({
      ...payload.data,
      companyId: ctx.companyId.toString(),
    });
  });

/**
 * Reconciles active or unlinked Fleetbase shipments for the authenticated company
 */
export const syncFleetbaseShipmentsFn = createServerFn({ method: 'POST' })
  .validator(
    z
      .object({
        shipmentIds: z.array(z.string().min(1)).optional(),
      })
      .optional()
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'sales.fulfillment.dispatch',
      isMutation: true,
    });
    const { fleetbaseSyncService } = await import(
      '../services/fleetbase-sync.service'
    );
    return await fleetbaseSyncService.syncCompanyShipmentsFromFleetbase(
      ctx.companyId.toString(),
      payload?.shipmentIds ? { shipmentIds: payload.shipmentIds } : undefined
    );
  });

/**
 * Reconciles a single shipment against live Fleetbase API
 */
export const syncSingleShipmentFromFleetbaseFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      shipmentId: z.string().min(1),
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'sales.fulfillment.dispatch',
      isMutation: true,
    });
    const { fleetbaseSyncService } = await import(
      '../services/fleetbase-sync.service'
    );
    const result = await fleetbaseSyncService.syncSingleShipmentFromFleetbase(
      ctx.companyId.toString(),
      payload.shipmentId
    );
    return serializeForClient({
      shipmentId: result.shipment.id.toString(),
      shipmentNumber: result.shipment.shipmentNumber,
      status: result.shipment.status,
      trackingNumber: result.shipment.trackingNumber ?? null,
      fleetbaseOrderId: result.shipment.fleetbaseOrderId ?? null,
      reconcileResult: result.reconcileResult,
    });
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
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'sales.fulfillment.dispatch',
      isMutation: true,
    });
    const { fleetbaseAdapterService } = await import(
      '../services/fleetbase-adapter.service'
    );
    const result = await fleetbaseAdapterService.assignDriver({
      ...payload.data,
      companyId: ctx.companyId.toString(),
    });
    return serializeForClient(result);
  });

/**
 * Retrieves driver telemetry for an active shipment
 */
export const getDriverTelemetryFn = createServerFn({ method: 'GET' })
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
    const { fleetbaseAdapterService } = await import(
      '../services/fleetbase-adapter.service'
    );
    return await fleetbaseAdapterService.getDriverTelemetry(
      ctx.companyId.toString(),
      payload.shipmentId
    );
  });

/**
 * Synchronizes and retrieves the complete live Fleetbase tracking snapshot for a shipment
 */
export const getShipmentLiveTrackingFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      shipmentId: z.string().min(1),
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'sales.fulfillment.view',
    });
    const { fleetbaseAdapterService } = await import(
      '../services/fleetbase-adapter.service'
    );
    return await fleetbaseAdapterService.getShipmentLiveTracking(
      ctx.companyId.toString(),
      payload.shipmentId
    );
  });
