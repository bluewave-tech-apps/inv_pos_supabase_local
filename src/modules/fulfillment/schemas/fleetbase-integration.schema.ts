/**
 * Fleetbase Platform Integration Zod Schemas
 * Feature: 020-fulfillment-shipment-management
 * Task: T062
 * @module modules/fulfillment/schemas/fleetbase-integration.schema
 */

import { z } from 'zod';

export const FleetbaseDispatchRequestSchema = z.object({
  companyId: z.string().min(1, 'Company ID is required'),
  shipmentId: z.string().min(1, 'Shipment ID is required'),
  serviceType: z.string().default('parcel'),
  scheduledAt: z.string().datetime().optional().nullable(),
  autoDispatch: z.boolean().default(false),
});

export const FleetbaseAssignDriverSchema = z.object({
  companyId: z.string().min(1, 'Company ID is required'),
  shipmentId: z.string().min(1, 'Shipment ID is required'),
  driverId: z.string().min(1, 'Driver ID is required'),
  driverName: z.string().min(1, 'Driver name is required'),
  driverPhone: z.string().optional().nullable(),
});

export const FleetbaseDriverTelemetrySchema = z.object({
  driverId: z.string().min(1),
  latitude: z.number(),
  longitude: z.number(),
  heading: z.number().optional().nullable(),
  speed: z.number().optional().nullable(),
  updatedAt: z.string(),
});

export const FleetbaseWebhookPayloadSchema = z.object({
  id: z.string().min(1, 'Event ID is required'),
  event: z.string().min(1, 'Event name is required'),
  api_version: z.string().optional(),
  data: z.object({
    id: z.string(),
    status: z.string().optional(),
    tracking_number: z.string().optional(),
    driver: z
      .object({
        id: z.string(),
        name: z.string().optional(),
        phone: z.string().optional(),
      })
      .optional()
      .nullable(),
    location: z
      .object({
        coordinates: z.array(z.number()).optional(),
        latitude: z.number().optional(),
        longitude: z.number().optional(),
      })
      .optional()
      .nullable(),
    meta: z.record(z.string(), z.any()).optional().nullable(),
  }),
  created_at: z.string().optional(),
});

export type FleetbaseDispatchRequest = z.infer<typeof FleetbaseDispatchRequestSchema>;
export type FleetbaseAssignDriverRequest = z.infer<typeof FleetbaseAssignDriverSchema>;
export type FleetbaseDriverTelemetry = z.infer<typeof FleetbaseDriverTelemetrySchema>;
export type FleetbaseWebhookPayload = z.infer<typeof FleetbaseWebhookPayloadSchema>;
