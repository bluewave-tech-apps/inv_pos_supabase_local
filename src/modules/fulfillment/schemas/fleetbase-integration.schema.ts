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
  dropoffPlaceId: z.string().optional().nullable(),
  fleetbaseCustomerId: z.string().optional().nullable(),
  fleetbaseCustomerName: z.string().optional().nullable(),
  serviceRateId: z.string().optional().nullable(),
  serviceRateName: z.string().optional().nullable(),
  serviceQuoteId: z.string().optional().nullable(),
  quotedAmountMajor: z.number().min(0).optional().nullable(),
  quotedCurrency: z.string().optional().nullable(),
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
  building: z.string().optional().nullable(),
  district: z.string().optional().nullable(),
  neighborhood: z.string().optional().nullable(),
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
// Active Customers, Service Rates & Quotes Schemas
// =============================================================================

export const FleetbaseCustomerSchema = z.object({
  id: z.string(),
  customer_id: z.string().optional().nullable(),
  kind: z.enum(['contact', 'vendor']),
  name: z.string(),
  title: z.string().optional().nullable(),
  business_name: z.string().optional().nullable(),
  email: z.string().optional().nullable(),
  phone: z.string().optional().nullable(),
  status: z.string().default('active'),
  type: z.string().optional().nullable(),
  place: FleetbasePlaceSchema.optional().nullable(),
  places: z.array(FleetbasePlaceSchema).optional().default([]),
});

export const FleetbaseServiceRateSchema = z.object({
  id: z.string(),
  order_config: z.string().optional().nullable(),
  service_name: z.string(),
  service_type: z.string(),
  base_fee: z.number().default(0),
  base_fee_major: z.number().default(0),
  currency: z.string().default('EGP'),
  rate_calculation_method: z.string().optional().nullable(),
  duration_terms: z.string().optional().nullable(),
  estimated_days: z.number().optional().nullable(),
  max_distance: z.number().optional().nullable(),
  max_distance_unit: z.string().optional().nullable(),
  service_area: z.string().optional().nullable(),
  zone: z.string().optional().nullable(),
});

export const FleetbaseServiceQuoteItemSchema = z.object({
  amount: z.number(),
  amount_major: z.number(),
  currency: z.string().default('EGP'),
  details: z.string().optional().nullable(),
  code: z.string().optional().nullable(),
});

export const FleetbaseServiceQuoteSchema = z.object({
  id: z.string(),
  service_rate: z.string().optional().nullable(),
  service_rate_name: z.string().optional().nullable(),
  service_name: z.string().optional().nullable(),
  amount: z.number(),
  amount_major: z.number(),
  currency: z.string().default('EGP'),
  request_id: z.string().optional().nullable(),
  items: z.array(FleetbaseServiceQuoteItemSchema).optional().default([]),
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

export const FleetbaseWebhookTrackingNumberSchema = z.union([
  z.string(),
  z
    .object({
      id: z.string().optional(),
      tracking_number: z.string().optional().nullable(),
      status: z.string().optional().nullable(),
      status_code: z.string().optional().nullable(),
      url: z.string().optional().nullable(),
    })
    .passthrough(),
]);

export const FleetbaseWebhookDriverSchema = z
  .object({
    id: z.string().optional(),
    name: z.string().optional().nullable(),
    phone: z.string().optional().nullable(),
    location: z.any().optional().nullable(),
  })
  .passthrough();

export const FleetbaseWebhookPayloadSchema = z.object({
  id: z.string().min(1, 'Event ID is required'),
  event: z.string().min(1, 'Event name is required'),
  api_version: z.string().optional(),
  data: z
    .object({
      id: z.string(),
      public_id: z.string().optional().nullable(),
      status: z.string().optional(),
      tracking_number: FleetbaseWebhookTrackingNumberSchema.optional().nullable(),
      driver: FleetbaseWebhookDriverSchema.optional().nullable(),
      driver_assigned: FleetbaseWebhookDriverSchema.optional().nullable(),
      location: z
        .object({
          coordinates: z.union([z.array(z.number()), z.string()]).optional(),
          latitude: z.number().optional(),
          longitude: z.number().optional(),
        })
        .optional()
        .nullable(),
      meta: z.record(z.string(), z.any()).optional().nullable(),
    })
    .passthrough(),
  created_at: z.string().optional(),
});

export const FleetbaseApproveAndDispatchSchema = z.object({
  companyId: z.string().min(1, 'Company ID is required'),
  shipmentId: z.string().min(1, 'Shipment ID is required'),
  orderConfigId: z.string().min(1, 'Fleetbase Order Type is required'),
  fleetbaseCustomerId: z.string().min(1, 'Active Fleetbase customer is required'),
  fleetbaseCustomerName: z.string().optional().nullable(),
  serviceType: z.string().optional().nullable(),
  serviceRateId: z.string().optional().nullable(),
  serviceRateName: z.string().optional().nullable(),
  serviceQuoteId: z.string().optional().nullable(),
  quotedAmountMajor: z.number().min(0).optional().nullable(),
  quotedCurrency: z.string().optional().nullable(),
  pickupPlaceId: z.string().optional().nullable(),
  dropoffPlaceId: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
  autoDispatch: z.boolean().default(true),
});

// =============================================================================
// Sync & Live Tracking Snapshot Schemas
// =============================================================================

export const FleetbaseTrackingStatusItemSchema = z.object({
  id: z.string(),
  status: z.string(),
  code: z.string().nullable(),
  details: z.string().nullable(),
  createdAt: z.string().nullable(),
});

export const FleetbaseSyncResultSchema = z.object({
  checkedCount: z.number(),
  updatedCount: z.number(),
  completedCount: z.number(),
  backfilledTrackingCount: z.number(),
  errors: z.array(z.string()),
  syncedAt: z.string(),
});

export const FleetbasePlaceSummarySchema = z.object({
  id: z.string().nullable(),
  name: z.string().nullable(),
  address: z.string().nullable(),
  latitude: z.number().nullable(),
  longitude: z.number().nullable(),
});

export const FleetbaseLiveTrackingSnapshotSchema = z.object({
  shipmentId: z.string(),
  shipmentNumber: z.string(),
  shipmentStatus: z.string(),
  fulfillmentStatus: z.string().nullable(),
  carrierCode: z.string().nullable(),
  fleetbaseOrderId: z.string().nullable(),
  trackingNumber: z.string().nullable(),
  trackingUrl: z.string().nullable(),
  fleetbaseStatus: z.string().nullable(),
  trackingStatusLabel: z.string().nullable(),
  trackingStatuses: z.array(FleetbaseTrackingStatusItemSchema),
  isActive: z.boolean(),
  telemetry: FleetbaseDriverTelemetrySchema.nullable(),
  driver: z
    .object({
      id: z.string().nullable(),
      name: z.string().nullable(),
      phone: z.string().nullable(),
      vehicleName: z.string().nullable(),
      vehiclePlate: z.string().nullable(),
    })
    .nullable(),
  pickup: FleetbasePlaceSummarySchema.nullable(),
  dropoff: FleetbasePlaceSummarySchema.nullable(),
  syncedAt: z.string(),
  statusChanged: z.boolean(),
});

// Type definitions
export type FleetbaseDispatchRequest = z.infer<typeof FleetbaseDispatchRequestSchema>;
export type FleetbaseDispatchRequestInput = z.input<typeof FleetbaseDispatchRequestSchema>;
export type FleetbaseAssignDriverRequest = z.infer<typeof FleetbaseAssignDriverSchema>;
export type FleetbaseDriverTelemetry = z.infer<typeof FleetbaseDriverTelemetrySchema>;
export type FleetbaseFlowStep = z.infer<typeof FleetbaseFlowStepSchema>;
export type FleetbaseOrderConfigDTO = z.infer<typeof FleetbaseOrderConfigSchema>;
export type FleetbasePlaceDTO = z.infer<typeof FleetbasePlaceSchema>;
export type FleetbaseCustomerDTO = z.infer<typeof FleetbaseCustomerSchema>;
export type FleetbaseServiceRateDTO = z.infer<typeof FleetbaseServiceRateSchema>;
export type FleetbaseServiceQuoteItemDTO = z.infer<typeof FleetbaseServiceQuoteItemSchema>;
export type FleetbaseServiceQuoteDTO = z.infer<typeof FleetbaseServiceQuoteSchema>;
export type FleetbaseAccountInfoDTO = z.infer<typeof FleetbaseAccountInfoSchema>;
export type FleetbaseOrderSummaryDTO = z.infer<typeof FleetbaseOrderSummarySchema>;
export type FleetbaseWebhookPayload = z.infer<typeof FleetbaseWebhookPayloadSchema>;
export type FleetbaseApproveAndDispatchInput = z.infer<typeof FleetbaseApproveAndDispatchSchema>;
export type FleetbaseTrackingStatusItemDTO = z.infer<typeof FleetbaseTrackingStatusItemSchema>;
export type FleetbaseSyncResultDTO = z.infer<typeof FleetbaseSyncResultSchema>;
export type FleetbasePlaceSummaryDTO = z.infer<typeof FleetbasePlaceSummarySchema>;
export type FleetbaseLiveTrackingSnapshotDTO = z.infer<typeof FleetbaseLiveTrackingSnapshotSchema>;
