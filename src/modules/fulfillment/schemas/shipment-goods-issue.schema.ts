/**
 * Shipment Management & Goods Issue Zod Schemas
 * Feature: 020-fulfillment-shipment-management
 * @module modules/fulfillment/schemas/shipment-goods-issue.schema
 */

import { z } from 'zod';

export const ShipmentTypeEnum = z.enum([
  'COURIER_DELIVERY',
  'COMPANY_DELIVERY',
  'CUSTOMER_PICKUP',
  'INTERNAL_TRANSFER_DELIVERY',
]);

export const ShipmentStatusEnum = z.enum([
  'DRAFT',
  'READY_FOR_DISPATCH',
  'PENDING_PROVIDER',
  'DISPATCHED',
  'IN_TRANSIT',
  'DELIVERY_FAILED',
  'DELIVERED',
  'AWAITING_REVIEW',
  'RETURNED',
  'CANCELLED',
]);

export const AddressSnapshotSchema = z.object({
  recipientName: z.string().min(1, 'Recipient name is required'),
  recipientPhone: z.string().min(6, 'Valid recipient phone is required'),
  secondaryPhone: z.string().optional().nullable(),
  country: z.string().min(2, 'Country is required'),
  region: z.string().optional().nullable(),
  city: z.string().min(1, 'City is required'),
  district: z.string().optional().nullable(),
  street: z.string().min(1, 'Street is required'),
  building: z.string().optional().nullable(),
  floor: z.string().optional().nullable(),
  apartment: z.string().optional().nullable(),
  postalCode: z.string().optional().nullable(),
  latitude: z.number().optional().nullable(),
  longitude: z.number().optional().nullable(),
  deliveryInstructions: z.string().optional().nullable(),
});

export const CreateShipmentSchema = z.object({
  companyId: z.string().min(1, 'Company ID is required'),
  fulfillmentId: z.string().min(1, 'Fulfillment ID is required'),
  shipmentType: ShipmentTypeEnum.default('COMPANY_DELIVERY'),
  carrierCode: z.string().optional(),
  deliveryMethodCode: z.string().optional(),
  assignedDriverEmployeeId: z.string().optional(),
  deliveryFee: z.number().min(0).default(0),
  addressSnapshot: AddressSnapshotSchema,
  fleetbaseDropoffPlaceId: z.string().optional().nullable(),
  fleetbaseCustomerId: z.string().optional().nullable(),
  fleetbaseCustomerName: z.string().optional().nullable(),
  fleetbaseOrderConfigId: z.string().optional().nullable(),
  fleetbaseServiceType: z.string().optional().nullable(),
  fleetbaseServiceRateId: z.string().optional().nullable(),
  fleetbaseServiceRateName: z.string().optional().nullable(),
  fleetbaseServiceRateFeeMajor: z.number().min(0).optional().nullable(),
  fleetbaseServiceRateCurrency: z.string().optional().nullable(),
  packageIds: z.array(z.string()).optional(),
  notes: z.string().optional(),
});

export const PostGoodsIssueForShipmentSchema = z.object({
  companyId: z.string().min(1, 'Company ID is required'),
  shipmentId: z.string().min(1, 'Shipment ID is required'),
  idempotencyKey: z.string().min(1, 'Idempotency key is required'),
});

export const CourierHandoverSchema = z.object({
  companyId: z.string().min(1, 'Company ID is required'),
  shipmentId: z.string().min(1, 'Shipment ID is required'),
  carrierCode: z.string().min(1, 'Carrier code is required'),
  trackingNumber: z.string().min(1, 'Tracking number is required'),
  handoverRecipientName: z.string().min(1, 'Handover recipient name is required'),
  notes: z.string().optional(),
});

export const CustomerPickupHandoverSchema = z.object({
  companyId: z.string().min(1, 'Company ID is required'),
  shipmentId: z.string().min(1, 'Shipment ID is required'),
  pickupVerificationCode: z.string().min(4, 'Valid verification code required'),
  recipientIdDocument: z.string().optional(),
  handoverNotes: z.string().optional(),
});

export type CreateShipmentRequest = z.infer<typeof CreateShipmentSchema>;
export type PostGoodsIssueForShipmentRequest = z.infer<typeof PostGoodsIssueForShipmentSchema>;
export type CourierHandoverRequest = z.infer<typeof CourierHandoverSchema>;
export type CustomerPickupHandoverRequest = z.infer<typeof CustomerPickupHandoverSchema>;
export type AddressSnapshotInput = z.infer<typeof AddressSnapshotSchema>;
