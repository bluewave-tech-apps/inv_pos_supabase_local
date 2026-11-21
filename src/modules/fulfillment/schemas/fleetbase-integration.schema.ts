/**
 * Fleetbase Platform Integration Zod Schemas & Types
 * Feature: 020-fulfillment-shipment-management
 * @module modules/fulfillment/schemas/fleetbase-integration.schema
 */

import { z } from 'zod';

// =============================================================================
// Dispatch & Driver Schemas
// =============================================================================

export const FleetbaseDispatchRequestSchema = z.object({
  companyId: z.string().min(1, 'Company ID is required'),
  shipmentId: z.string().min(1, 'Shipment ID is required'),
  orderConfigId: z.string().optional().nullable(),
  serviceType: z.string().default('transport'),
  scheduledAt: z.string().datetime().optional().nullable(),
  autoDispatch: z.boolean().default(false),
  pickupPlaceId: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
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
  driverName: z.string().optional().nullable(),
  driverPhone: z.string().optional().nullable(),
  vehicleName: z.string().optional().nullable(),
  vehiclePlate: z.string().optional().nullable(),
});

// =============================================================================
// Order Configuration & Workflow Schemas
// =============================================================================

export const FleetbaseFlowStepSchema = z.object({
  code: z.string(),
  status: z.string(),
  details: z.string().optional().nullable(),
  color: z.string().optional().nullable(),
  complete: z.boolean().optional().default(false),
  pod_method: z.string().optional().nullable(),
  require_pod: z.boolean().optional().default(false),
  sequence: z.number().optional().default(0),
  activities: z.array(z.string()).optional().default([]),
});

export const FleetbaseOrderConfigSchema = z.object({
  id: z.string(),
  key: z.string().optional().nullable(),
  name: z.string(),
  namespace: z.string(),
  description: z.string().optional().nullable(),
  tags: z.array(z.string()).optional().default([]),
  status: z.string().optional().nullable(),
  version: z.string().optional().nullable(),
  flow: z.array(FleetbaseFlowStepSchema).optional().default([]),
  created_at: z.string().optional().nullable(),
  updated_at: z.string().optional().nullable(),
});

// =============================================================================
// Places & Addresses Schemas
// =============================================================================

export const FleetbasePlaceLocationSchema = z.object({
  type: z.string().default('Point'),
  coordinates: z.array(z.number()),
});

export const FleetbasePlaceSchema = z.object({
  id: z.string(),
  name: z.string().optional().nullable(),
  address: z.string().optional().nullable(),
  street1: z.string().optional().nullable(),
  street2: z.string().optional().nullable(),
  city: z.string().optional().nullable(),
  province: z.string().optional().nullable(),
  postal_code: z.string().optional().nullable(),
  country: z.string().optional().nullable(),
  phone: z.string().optional().nullable(),
  avatar_url: z.string().optional().nullable(),
  location: FleetbasePlaceLocationSchema.optional().nullable(),
  type: z.string().optional().nullable(),
  created_at: z.string().optional().nullable(),
  updated_at: z.string().optional().nullable(),
});

// =============================================================================
// Account & Organization Schemas
// =============================================================================

export const FleetbaseOwnerUserSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string().email(),
  phone: z.string().optional().nullable(),
  username: z.string().optional().nullable(),
  avatar_url: z.string().optional().nullable(),
  status: z.string().optional().nullable(),
  country: z.string().optional().nullable(),
  timezone: z.string().optional().nullable(),
});

export const FleetbaseAccountInfoSchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string().optional().nullable(),
  phone: z.string().optional().nullable(),
  timezone: z.string().optional().nullable(),
  logo_url: z.string().optional().nullable(),
  owner: FleetbaseOwnerUserSchema.optional().nullable(),
  connected: z.boolean().default(true),
  host: z.string(),
});

// =============================================================================
// Live Order Summary Schema
// =============================================================================

export const FleetbaseOrderSummarySchema = z.object({
  id: z.string(),
  internal_id: z.string().optional().nullable(),
  order_config: z.string().optional().nullable(),
  type: z.string().optional().nullable(),
  status: z.string().optional().nullable(),
  tracking_number: z.string().optional().nullable(),
  tracking_status: z.string().optional().nullable(),
  pickup_name: z.string().optional().nullable(),
  dropoff_name: z.string().optional().nullable(),
  driver_name: z.string().optional().nullable(),
  driver_phone: z.string().optional().nullable(),
  created_at: z.string().optional().nullable(),
  updated_at: z.string().optional().nullable(),
});

// =============================================================================
// Webhook & Approval Schemas
// =============================================================================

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

export const FleetbaseApproveAndDispatchSchema = z.object({
  companyId: z.string().min(1, 'Company ID is required'),
  shipmentId: z.string().min(1, 'Shipment ID is required'),
  orderConfigId: z.string().min(1, 'Fleetbase Order Type is required'),
  pickupPlaceId: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
  autoDispatch: z.boolean().default(true),
});

// Type definitions
export type FleetbaseDispatchRequest = z.infer<typeof FleetbaseDispatchRequestSchema>;
export type FleetbaseAssignDriverRequest = z.infer<typeof FleetbaseAssignDriverSchema>;
export type FleetbaseDriverTelemetry = z.infer<typeof FleetbaseDriverTelemetrySchema>;
export type FleetbaseFlowStep = z.infer<typeof FleetbaseFlowStepSchema>;
export type FleetbaseOrderConfigDTO = z.infer<typeof FleetbaseOrderConfigSchema>;
export type FleetbasePlaceDTO = z.infer<typeof FleetbasePlaceSchema>;
export type FleetbaseAccountInfoDTO = z.infer<typeof FleetbaseAccountInfoSchema>;
export type FleetbaseOrderSummaryDTO = z.infer<typeof FleetbaseOrderSummarySchema>;
export type FleetbaseWebhookPayload = z.infer<typeof FleetbaseWebhookPayloadSchema>;
export type FleetbaseApproveAndDispatchInput = z.infer<typeof FleetbaseApproveAndDispatchSchema>;
