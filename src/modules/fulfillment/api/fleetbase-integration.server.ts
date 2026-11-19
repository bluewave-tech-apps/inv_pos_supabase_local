/**
 * Server Functions for Fleetbase Integration & Telemetry Polling
 * Feature: 020-fulfillment-shipment-management
 * Task: T066
 * @module modules/fulfillment/api/fleetbase-integration.server
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import {
  FleetbaseDispatchRequestSchema,
  FleetbaseAssignDriverSchema,
} from '../schemas/fleetbase-integration.schema';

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
