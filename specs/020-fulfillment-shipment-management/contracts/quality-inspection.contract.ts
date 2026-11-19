/**
 * Quality Inspection Operations Interface Contracts & Zod Schemas
 * Feature: 020-fulfillment-shipment-management
 */

import { z } from 'zod';

export const QualityInspectionOutcomeEnum = z.enum([
  'PASSED',
  'PARTIALLY_PASSED',
  'FAILED',
  'PENDING_REINSPECTION',
]);

export const InspectItemInputSchema = z.object({
  fulfillmentLineId: z.string().min(1),
  checkedQuantity: z.number().positive(),
  passedQuantity: z.number().min(0),
  failedQuantity: z.number().min(0).default(0),
  failureReasonCode: z.string().optional(),
  defectDescription: z.string().optional(),
});

export const RecordQualityInspectionSchema = z.object({
  companyId: z.string().min(1),
  fulfillmentId: z.string().min(1),
  items: z.array(InspectItemInputSchema).min(1),
  notes: z.string().optional(),
});

export const ManagerQualityOverrideSchema = z.object({
  companyId: z.string().min(1),
  qualityInspectionId: z.string().min(1),
  overrideReason: z.string().min(10, 'A detailed override justification is required'),
  acceptedQuantityOverrides: z.array(
    z.object({
      fulfillmentLineId: z.string().min(1),
      acceptedQuantity: z.number().positive(),
    })
  ),
  notes: z.string().optional(),
});

export type RecordQualityInspectionRequest = z.infer<typeof RecordQualityInspectionSchema>;
export type ManagerQualityOverrideRequest = z.infer<typeof ManagerQualityOverrideSchema>;
export type InspectItemInput = z.infer<typeof InspectItemInputSchema>;

export interface QualityInspectionDTO {
  id: string;
  inspectionNumber: string;
  fulfillmentId: string;
  roundNumber: number;
  overallOutcome: z.infer<typeof QualityInspectionOutcomeEnum>;
  isManagerOverride: boolean;
  overrideByEmployeeName?: string;
  overrideReason?: string;
  inspectedAt: string;
  items: Array<{
    id: string;
    fulfillmentLineId: string;
    productName: string;
    checkedQuantity: number;
    passedQuantity: number;
    failedQuantity: number;
    failureReasonCode?: string;
    defectDescription?: string;
  }>;
}
