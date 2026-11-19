/**
 * Proof of Delivery & Delivery Review Interface Contracts & Zod Schemas
 * Feature: 020-fulfillment-shipment-management
 */

import { z } from 'zod';

export const SubmitProofOfDeliverySchema = z.object({
  companyId: z.string().min(1),
  shipmentId: z.string().min(1),
  recipientName: z.string().optional(),
  signatureAssetUrl: z.string().optional(),
  photoAssetUrl: z.string().optional(),
  otpCode: z.string().optional(),
  manualConfirmation: z.boolean().default(false),
  deliveryLatitude: z.number().optional(),
  deliveryLongitude: z.number().optional(),
  deliveryNotes: z.string().optional(),
});

export const DeliveryFailureReportSchema = z.object({
  companyId: z.string().min(1),
  shipmentId: z.string().min(1),
  failureReasonCode: z.string().min(1, 'Failure reason code is required'),
  failureNotes: z.string().min(5, 'Failure description is required'),
  attemptLatitude: z.number().optional(),
  attemptLongitude: z.number().optional(),
});

export const DeliveryReviewDecisionSchema = z.object({
  companyId: z.string().min(1),
  shipmentId: z.string().min(1),
  decision: z.enum(['APPROVED', 'REJECTED']),
  rejectionReasonCode: z.string().optional(), // Required if decision is REJECTED
  rejectionNotes: z.string().optional(),
  notes: z.string().optional(),
}).refine(
  (data) => data.decision !== 'REJECTED' || (!!data.rejectionReasonCode && !!data.rejectionNotes),
  {
    message: 'Rejection reason code and notes are mandatory when rejecting a delivery',
    path: ['rejectionReasonCode'],
  }
);

export type SubmitProofOfDeliveryRequest = z.infer<typeof SubmitProofOfDeliverySchema>;
export type DeliveryFailureReportRequest = z.infer<typeof DeliveryFailureReportSchema>;
export type DeliveryReviewDecisionRequest = z.infer<typeof DeliveryReviewDecisionSchema>;

export interface ProofOfDeliveryDTO {
  id: string;
  shipmentId: string;
  recipientName?: string;
  signatureAssetSignedUrl?: string;
  photoAssetSignedUrl?: string;
  isOtpVerified: boolean;
  isManualConfirmed: boolean;
  confirmedByEmployeeName?: string;
  deliveryLatitude?: number;
  deliveryLongitude?: number;
  deliveryNotes?: string;
  recordedAt: string;
}

export interface DeliveryReviewDTO {
  id: string;
  shipmentId: string;
  reviewerEmployeeName: string;
  reviewStatus: 'APPROVED' | 'REJECTED';
  rejectionReasonCode?: string;
  rejectionNotes?: string;
  reviewedAt: string;
}
