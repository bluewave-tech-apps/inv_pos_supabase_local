/**
 * POS Delivery & Fulfillment Integration Schemas
 * Feature: 020-fulfillment-shipment-management
 * Task: T046
 * @module modules/pos/schemas/pos-delivery.schema
 */

import { z } from 'zod';

export const POSDeliveryMethodEnum = z.enum([
  'IMMEDIATE_SALE',
  'CUSTOMER_PICKUP',
  'STORE_DELIVERY',
  'COMPANY_DELIVERY',
  'EXTERNAL_COURIER',
  'PREPARE_LATER',
]);

export type POSDeliveryMethod = z.infer<typeof POSDeliveryMethodEnum>;

export const POSDeliveryAddressInputSchema = z.object({
  recipientName: z.string().min(1, 'Recipient name is required'),
  recipientPhone: z.string().min(6, 'Valid phone number is required'),
  secondaryPhone: z.string().optional().nullable(),
  country: z.string().default('SA'),
  region: z.string().optional().nullable(),
  city: z.string().min(1, 'City is required'),
  district: z.string().optional().nullable(),
  street: z.string().min(1, 'Street address is required'),
  building: z.string().optional().nullable(),
  floor: z.string().optional().nullable(),
  apartment: z.string().optional().nullable(),
  postalCode: z.string().optional().nullable(),
  latitude: z.number().optional().nullable(),
  longitude: z.number().optional().nullable(),
  deliveryInstructions: z.string().optional().nullable(),
});

export type POSDeliveryAddressInput = z.infer<typeof POSDeliveryAddressInputSchema>;

export const POSDeliveryDetailsSchema = z
  .object({
    deliveryMethod: POSDeliveryMethodEnum.default('IMMEDIATE_SALE'),
    deliveryFee: z.number().min(0, 'Delivery fee cannot be negative').default(0),
    destinationAddressId: z.string().optional().nullable(),
    inlineAddress: POSDeliveryAddressInputSchema.optional().nullable(),
    recipientName: z.string().optional().nullable(),
    recipientPhone: z.string().optional().nullable(),
    deliveryInstructions: z.string().optional().nullable(),
    preferredDeliveryDate: z.string().datetime().optional().nullable(),
    carrierCode: z.string().optional().nullable(),
  })
  .superRefine((data, ctx) => {
    // If not immediate sale, delivery or pickup details are required
    if (data.deliveryMethod !== 'IMMEDIATE_SALE') {
      if (
        data.deliveryMethod === 'STORE_DELIVERY' ||
        data.deliveryMethod === 'COMPANY_DELIVERY' ||
        data.deliveryMethod === 'EXTERNAL_COURIER'
      ) {
        if (!data.destinationAddressId && !data.inlineAddress) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'A delivery destination address is required for dispatch orders.',
            path: ['destinationAddressId'],
          });
        }
      }

      if (data.deliveryMethod === 'CUSTOMER_PICKUP') {
        if (!data.recipientName && !data.inlineAddress?.recipientName) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Recipient contact name is required for customer pickup.',
            path: ['recipientName'],
          });
        }
      }
    }
  });

export type POSDeliveryDetails = z.infer<typeof POSDeliveryDetailsSchema>;
