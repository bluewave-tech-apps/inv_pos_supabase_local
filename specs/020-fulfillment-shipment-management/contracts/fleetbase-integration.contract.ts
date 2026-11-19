/**
 * Fleetbase Dispatch & Tracking Integration Interface Contracts & Zod Schemas
 * Feature: 020-fulfillment-shipment-management
 */

import { z } from 'zod';

export const FleetbaseWebhookPayloadSchema = z.object({
  id: z.string().min(1, 'Event ID is required'),
  event: z.string().min(1, 'Event type is required'),
  created_at: z.string().or(z.number()),
  data: z.record(z.any()),
});

export const DispatchToFleetbaseSchema = z.object({
  companyId: z.string().min(1),
  shipmentId: z.string().min(1),
  autoDispatch: z.boolean().default(false),
  driverId: z.string().optional(),
});

export type FleetbaseWebhookPayload = z.infer<typeof FleetbaseWebhookPayloadSchema>;
export type DispatchToFleetbaseRequest = z.infer<typeof DispatchToFleetbaseSchema>;

export interface FleetbaseOrderSyncResult {
  success: boolean;
  shipmentId: string;
  fleetbaseOrderId: string;
  fleetbaseTrackingNumber?: string;
  dispatchStatus: 'PENDING' | 'DISPATCHED';
  customerId: string;
  destinationPlaceId: string;
}

export interface DriverTelemetryDTO {
  shipmentId: string;
  driverName: string;
  driverPhone?: string;
  vehicleDescription?: string;
  currentLatitude: number;
  currentLongitude: number;
  heading?: number;
  speed?: number;
  recordedAt: string;
}
