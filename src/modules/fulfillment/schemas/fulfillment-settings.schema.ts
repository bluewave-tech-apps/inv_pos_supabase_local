/**
 * Fulfillment Configuration Settings Zod Schemas
 * Feature: 020-fulfillment-shipment-management
 * Task: T070
 * @module modules/fulfillment/schemas/fulfillment-settings.schema
 */

import { z } from 'zod';

export const UpdateFulfillmentSettingsSchema = z.object({
  companyId: z.string().min(1, 'Company ID is required'),
  branchId: z.string().optional().nullable(),
  warehouseId: z.string().optional().nullable(),
  allowPartialFulfillment: z.boolean().default(true),
  autoAllocateOnConfirmation: z.boolean().default(true),
  requireQualityInspection: z.boolean().default(false),
  requireMultiPackagePacking: z.boolean().default(false),
  requireDeliveryReview: z.boolean().default(false),
  podRequireRecipientName: z.boolean().default(true),
  podRequireSignature: z.boolean().default(false),
  podRequirePhoto: z.boolean().default(false),
  podRequireOtp: z.boolean().default(false),
  podAllowManualConfirmation: z.boolean().default(true),
  fleetbaseEnabled: z.boolean().default(false),
  fleetbaseAutoDispatch: z.boolean().default(false),
  fleetbaseHost: z.string().optional().nullable(),
  allocationPrecedence: z.array(z.string()).optional().nullable(),
});

export type UpdateFulfillmentSettingsRequest = z.infer<typeof UpdateFulfillmentSettingsSchema>;
