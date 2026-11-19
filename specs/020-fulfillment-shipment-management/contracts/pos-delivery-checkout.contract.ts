/**
 * POS Shipping & Delivery Checkout Interface Contracts & Zod Schemas
 * Feature: 020-fulfillment-shipment-management
 */

import { z } from 'zod';
import { AddressSnapshotSchema } from './shipment-goods-issue.contract';

export const PosDeliveryMethodEnum = z.enum([
  'IMMEDIATE_SALE',
  'CUSTOMER_PICKUP',
  'STORE_DELIVERY',
  'COMPANY_DELIVERY',
  'EXTERNAL_COURIER',
  'PREPARE_LATER',
]);

export const PosDeliveryDetailsSchema = z.object({
  deliveryMethod: PosDeliveryMethodEnum,
  customerId: z.string().min(1, 'Customer is required for delivery or pickup'),
  addressId: z.string().optional(), // Existing saved address
  inlineNewAddress: AddressSnapshotSchema.optional(), // Inline created address
  deliveryFee: z.number().min(0).default(0),
  preferredWarehouseId: z.string().optional(),
  deliveryInstructions: z.string().optional(),
  expectedDeliveryDate: z.string().optional(),
}).refine(
  (data) => {
    if (['STORE_DELIVERY', 'COMPANY_DELIVERY', 'EXTERNAL_COURIER'].includes(data.deliveryMethod)) {
      return !!data.addressId || !!data.inlineNewAddress;
    }
    return true;
  },
  {
    message: 'Delivery address is required when selecting a delivery method',
    path: ['addressId'],
  }
);

export type PosDeliveryDetails = z.infer<typeof PosDeliveryDetailsSchema>;

export interface PosFulfillmentSummaryDTO {
  salesOrderId: string;
  orderNumber: string;
  fulfillmentId?: string;
  fulfillmentNumber?: string;
  shipmentId?: string;
  shipmentNumber?: string;
  status: string;
  deliveryMethod: z.infer<typeof PosDeliveryMethodEnum>;
  pickupVerificationCode?: string;
  isDirectDeduction: boolean;
}
