/**
 * Fulfillment Configuration & Settings Interface Contracts & Zod Schemas
 * Feature: 020-fulfillment-shipment-management
 */

import { z } from 'zod';

export const PodSettingsSchema = z.object({
  requireRecipientName: z.boolean().default(true),
  requireSignature: z.boolean().default(false),
  requirePhoto: z.boolean().default(false),
  requireOtp: z.boolean().default(false),
  allowManualConfirmation: z.boolean().default(true),
});

export const UpdateFulfillmentSettingsSchema = z.object({
  companyId: z.string().min(1),
  branchId: z.string().optional().nullable(),
  warehouseId: z.string().optional().nullable(),
  allowPartialFulfillment: z.boolean().default(true),
  autoAllocateOnConfirmation: z.boolean().default(true),
  requireQualityInspection: z.boolean().default(false),
  requireMultiPackagePacking: z.boolean().default(false),
  requireDeliveryReview: z.boolean().default(false),
  pod: PodSettingsSchema.default({
    requireRecipientName: true,
    requireSignature: false,
    requirePhoto: false,
    requireOtp: false,
    allowManualConfirmation: true,
  }),
  fleetbaseEnabled: z.boolean().default(false),
  fleetbaseAutoDispatch: z.boolean().default(false),
  fleetbaseHost: z.string().url().optional().nullable(),
  allocationPrecedence: z.array(z.string()).optional(),
});

export type UpdateFulfillmentSettingsRequest = z.infer<typeof UpdateFulfillmentSettingsSchema>;

export interface FulfillmentSettingsDTO {
  id: string;
  companyId: string;
  branchId?: string | null;
  warehouseId?: string | null;
  allowPartialFulfillment: boolean;
  autoAllocateOnConfirmation: boolean;
  requireQualityInspection: boolean;
  requireMultiPackagePacking: boolean;
  requireDeliveryReview: boolean;
  pod: {
    requireRecipientName: boolean;
    requireSignature: boolean;
    requirePhoto: boolean;
    requireOtp: boolean;
    allowManualConfirmation: boolean;
  };
  fleetbaseEnabled: boolean;
  fleetbaseAutoDispatch: boolean;
  fleetbaseHost?: string | null;
  allocationPrecedence?: string[];
  updatedAt: string;
}
