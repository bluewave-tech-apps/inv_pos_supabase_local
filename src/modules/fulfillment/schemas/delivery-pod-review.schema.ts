/**
 * Proof of Delivery, Delivery Review & Fulfillment Exception Zod Schemas
 * Feature: 020-fulfillment-shipment-management
 * Task: T053
 * @module modules/fulfillment/schemas/delivery-pod-review.schema
 */

import { z } from 'zod';

export const ExceptionTypeEnum = z.enum([
  'PICKING_SHORTAGE',
  'DAMAGED_STOCK',
  'QUALITY_FAILURE',
  'RESERVATION_CONFLICT',
  'DELIVERY_FAILED',
  'FLEETBASE_SYNC_FAILED',
  'COUNT_LOCK_BLOCKED',
]);

export const ExceptionSeverityEnum = z.enum([
  'LOW',
  'MEDIUM',
  'HIGH',
  'CRITICAL',
]);

export const FulfillmentExceptionStatusEnum = z.enum([
  'OPEN',
  'INVESTIGATING',
  'RESOLVED',
  'IGNORED',
]);

export const DeliveryReviewStatusEnum = z.enum(['APPROVED', 'REJECTED']);

export const SubmitProofOfDeliverySchema = z.object({
  companyId: z.string().min(1, 'Company ID is required'),
  shipmentId: z.string().min(1, 'Shipment ID is required'),
  recipientName: z.string().optional().nullable(),
  signatureAssetUrl: z.string().optional().nullable(),
  photoAssetUrl: z.string().optional().nullable(),
  otpCode: z.string().optional().nullable(),
  isManualConfirmed: z.boolean().default(false),
  deliveryLatitude: z.number().optional().nullable(),
  deliveryLongitude: z.number().optional().nullable(),
  deliveryNotes: z.string().optional().nullable(),
});

export const RecordDeliveryFailureSchema = z.object({
  companyId: z.string().min(1, 'Company ID is required'),
  shipmentId: z.string().min(1, 'Shipment ID is required'),
  failureReasonCode: z.string().min(1, 'Failure reason code is required'),
  notes: z.string().min(3, 'Detailed failure notes are required'),
  attemptedLatitude: z.number().optional().nullable(),
  attemptedLongitude: z.number().optional().nullable(),
});

export const ReviewDeliveryOutcomeSchema = z
  .object({
    companyId: z.string().min(1, 'Company ID is required'),
    shipmentId: z.string().min(1, 'Shipment ID is required'),
    reviewStatus: DeliveryReviewStatusEnum,
    rejectionReasonCode: z.string().optional().nullable(),
    rejectionNotes: z.string().optional().nullable(),
  })
  .superRefine((data, ctx) => {
    if (data.reviewStatus === 'REJECTED') {
      if (!data.rejectionReasonCode || !data.rejectionReasonCode.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Rejection reason code is mandatory when rejecting a delivery outcome.',
          path: ['rejectionReasonCode'],
        });
      }
      if (!data.rejectionNotes || !data.rejectionNotes.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Detailed rejection notes are mandatory when rejecting a delivery outcome.',
          path: ['rejectionNotes'],
        });
      }
    }
  });

export const CreateFulfillmentExceptionSchema = z.object({
  companyId: z.string().min(1, 'Company ID is required'),
  fulfillmentId: z.string().min(1, 'Fulfillment ID is required'),
  exceptionType: ExceptionTypeEnum,
  severity: ExceptionSeverityEnum.default('MEDIUM'),
  description: z.string().min(5, 'Detailed description is required'),
});

export const ResolveFulfillmentExceptionSchema = z.object({
  companyId: z.string().min(1, 'Company ID is required'),
  exceptionId: z.string().min(1, 'Exception ID is required'),
  resolutionNotes: z.string().min(5, 'Resolution notes are required'),
});

export const CancelShipmentSchema = z.object({
  companyId: z.string().min(1, 'Company ID is required'),
  shipmentId: z.string().min(1, 'Shipment ID is required'),
  cancellationReason: z.string().min(5, 'Cancellation reason is required'),
});

export type SubmitProofOfDeliveryRequest = z.infer<typeof SubmitProofOfDeliverySchema>;
export type RecordDeliveryFailureRequest = z.infer<typeof RecordDeliveryFailureSchema>;
export type ReviewDeliveryOutcomeRequest = z.infer<typeof ReviewDeliveryOutcomeSchema>;
export type CreateFulfillmentExceptionRequest = z.infer<typeof CreateFulfillmentExceptionSchema>;
export type ResolveFulfillmentExceptionRequest = z.infer<typeof ResolveFulfillmentExceptionSchema>;
export type CancelShipmentRequest = z.infer<typeof CancelShipmentSchema>;
