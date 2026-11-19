/**
 * Shipment Management & Goods Issue Orchestration Interface Contracts & Zod Schemas
 * Feature: 020-fulfillment-shipment-management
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
  secondaryPhone: z.string().optional(),
  country: z.string().min(2),
  region: z.string().optional(),
  city: z.string().min(1),
  district: z.string().optional(),
  street: z.string().min(1),
  building: z.string().optional(),
  floor: z.string().optional(),
  apartment: z.string().optional(),
  postalCode: z.string().optional(),
  latitude: z.number().optional(),
  longitude: z.number().optional(),
  deliveryInstructions: z.string().optional(),
});

export const CreateShipmentSchema = z.object({
  companyId: z.string().min(1),
  fulfillmentId: z.string().min(1),
  shipmentType: ShipmentTypeEnum.default('COMPANY_DELIVERY'),
  carrierCode: z.string().optional(),
  deliveryMethodCode: z.string().optional(),
  assignedDriverEmployeeId: z.string().optional(),
  deliveryFee: z.number().min(0).default(0),
  addressSnapshot: AddressSnapshotSchema,
  packageIds: z.array(z.string()).optional(),
  notes: z.string().optional(),
});

export const PostGoodsIssueForShipmentSchema = z.object({
  companyId: z.string().min(1),
  shipmentId: z.string().min(1),
  idempotencyKey: z.string().min(1),
});

export const CourierHandoverSchema = z.object({
  companyId: z.string().min(1),
  shipmentId: z.string().min(1),
  carrierCode: z.string().min(1),
  trackingNumber: z.string().min(1),
  handoverRecipientName: z.string().min(1),
  notes: z.string().optional(),
});

export const CustomerPickupHandoverSchema = z.object({
  companyId: z.string().min(1),
  shipmentId: z.string().min(1),
  pickupVerificationCode: z.string().min(4, 'Valid verification code required'),
  recipientIdDocument: z.string().optional(),
  handoverNotes: z.string().optional(),
});

export type CreateShipmentRequest = z.infer<typeof CreateShipmentSchema>;
export type PostGoodsIssueForShipmentRequest = z.infer<typeof PostGoodsIssueForShipmentSchema>;
export type CourierHandoverRequest = z.infer<typeof CourierHandoverSchema>;
export type CustomerPickupHandoverRequest = z.infer<typeof CustomerPickupHandoverSchema>;

export interface ShipmentDTO {
  id: string;
  shipmentNumber: string;
  fulfillmentId: string;
  fulfillmentNumber: string;
  shipmentType: z.infer<typeof ShipmentTypeEnum>;
  status: z.infer<typeof ShipmentStatusEnum>;
  carrierCode?: string;
  trackingNumber?: string;
  fleetbaseOrderId?: string;
  assignedDriverEmployeeName?: string;
  goodsIssueTransactionId?: string;
  isLocked: boolean;
  addressSnapshot: z.infer<typeof AddressSnapshotSchema>;
  packagesCount: number;
  dispatchedAt?: string;
  deliveredAt?: string;
}
