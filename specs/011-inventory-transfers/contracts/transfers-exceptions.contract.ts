/**
 * Transfers Exceptions & Investigation Contract & Schemas
 * Feature: 011-inventory-transfers
 */

import { z } from 'zod';

export const TransferExceptionCategorySchema = z.enum([
  'SHORTAGE',
  'OVERAGE',
  'DAMAGED_GOODS',
  'WRONG_PRODUCT',
  'WRONG_BATCH',
  'WRONG_SERIAL',
]);
export type TransferExceptionCategory = z.infer<typeof TransferExceptionCategorySchema>;

export const ExceptionStatusSchema = z.enum([
  'OPEN',
  'UNDER_INVESTIGATION',
  'RESOLUTION_PROPOSED',
  'RESOLVED',
  'CLOSED',
  'REJECTED',
]);
export type ExceptionStatus = z.infer<typeof ExceptionStatusSchema>;

export const ExceptionResolutionSchema = z.enum([
  'CONFIRMED_CARRIER_LOSS',
  'CONFIRMED_TRANSIT_THEFT',
  'LATE_DELIVERY_LOCATED',
  'RETURN_TO_SOURCE',
  'RECEIVING_COUNT_ERROR',
  'INVENTORY_WRITE_OFF',
]);
export type ExceptionResolution = z.infer<typeof ExceptionResolutionSchema>;

export const AssignInvestigatorSchema = z.object({
  exceptionId: z.string().min(1),
  investigatorEmployeeId: z.string().min(1),
  idempotencyKey: z.string().uuid(),
});
export type AssignInvestigator = z.infer<typeof AssignInvestigatorSchema>;

export const RecordInvestigationFindingsSchema = z.object({
  exceptionId: z.string().min(1),
  investigationNotes: z.string().min(10, 'Investigation notes must be at least 10 characters'),
  evidenceDocumentUrls: z.array(z.string().url()).optional(),
  proposedResolution: ExceptionResolutionSchema,
  resolutionNotes: z.string().min(5, 'Resolution notes are required'),
  idempotencyKey: z.string().uuid(),
});
export type RecordInvestigationFindings = z.infer<typeof RecordInvestigationFindingsSchema>;

export const ApproveExceptionResolutionSchema = z.object({
  exceptionId: z.string().min(1),
  decision: z.enum(['APPROVED', 'REJECTED']),
  comments: z.string().min(5, 'Review comments are required'),
  idempotencyKey: z.string().uuid(),
});
export type ApproveExceptionResolution = z.infer<typeof ApproveExceptionResolutionSchema>;

