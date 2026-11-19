/**
 * Quality Inspection Operations Zod Schemas
 * Feature: 020-fulfillment-shipment-management
 * @module modules/fulfillment/schemas/quality-inspection.schema
 */

import { z } from 'zod';

export const QualityInspectionOutcomeEnum = z.enum([
  'PASSED',
  'PARTIALLY_PASSED',
  'FAILED',
  'PENDING_REINSPECTION',
]);

export const InspectItemInputSchema = z.object({
  fulfillmentLineId: z.string().min(1, 'Fulfillment Line ID is required'),
  checkedQuantity: z.number().positive('Checked quantity must be positive'),
  passedQuantity: z.number().min(0, 'Passed quantity cannot be negative'),
  failedQuantity: z.number().min(0, 'Failed quantity cannot be negative').default(0),
  failureReasonCode: z.string().optional(),
  defectDescription: z.string().optional(),
}).refine(
  (data) => data.passedQuantity + data.failedQuantity <= data.checkedQuantity + 0.0001,
  {
    message: 'Passed quantity plus failed quantity cannot exceed checked quantity',
    path: ['passedQuantity'],
  }
);

export const RecordQualityInspectionSchema = z.object({
  companyId: z.string().min(1, 'Company ID is required'),
  fulfillmentId: z.string().min(1, 'Fulfillment ID is required'),
  items: z.array(InspectItemInputSchema).min(1, 'At least one inspected item is required'),
  notes: z.string().optional(),
});

export const ManagerQualityOverrideSchema = z.object({
  companyId: z.string().min(1, 'Company ID is required'),
  qualityInspectionId: z.string().min(1, 'Quality inspection ID is required'),
  overrideReason: z.string().min(10, 'A detailed override justification of at least 10 characters is required'),
  acceptedQuantityOverrides: z.array(
    z.object({
      fulfillmentLineId: z.string().min(1),
      acceptedQuantity: z.number().positive('Override quantity must be positive'),
    })
  ),
  notes: z.string().optional(),
});

export type RecordQualityInspectionRequest = z.infer<typeof RecordQualityInspectionSchema>;
export type ManagerQualityOverrideRequest = z.infer<typeof ManagerQualityOverrideSchema>;
export type InspectItemInput = z.infer<typeof InspectItemInputSchema>;
