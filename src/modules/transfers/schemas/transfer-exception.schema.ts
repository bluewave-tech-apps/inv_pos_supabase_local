/**
 * Zod Validation Schemas: Transfer Discrepancies, Shortage Investigations & Resolutions
 * Feature: 011-inventory-transfers (US9: T062)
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

export const ExceptionStatusSchema = z.enum([
  'OPEN',
  'UNDER_INVESTIGATION',
  'RESOLUTION_PROPOSED',
  'RESOLVED',
  'CLOSED',
  'REJECTED',
]);

export const ExceptionResolutionSchema = z.enum([
  'CONFIRMED_CARRIER_LOSS',
  'CONFIRMED_TRANSIT_THEFT',
  'LATE_DELIVERY_LOCATED',
  'RETURN_TO_SOURCE',
  'RECEIVING_COUNT_ERROR',
  'INVENTORY_WRITE_OFF',
]);

export const AssignInvestigatorSchema = z.object({
  companyId: z.union([z.string(), z.number()]).transform(String),
  exceptionId: z.union([z.string(), z.number()]).transform(String),
  assignedInvestigatorEmployeeId: z.union([z.string(), z.number()]).transform(String),
  actorEmployeeId: z.union([z.string(), z.number()]).transform(String),
  notes: z.string().trim().max(1000).nullable().optional(),
});

export const SubmitInvestigationFindingsSchema = z.object({
  companyId: z.union([z.string(), z.number()]).transform(String),
  exceptionId: z.union([z.string(), z.number()]).transform(String),
  investigatorEmployeeId: z.union([z.string(), z.number()]).transform(String),
  investigationNotes: z
    .string()
    .trim()
    .min(5, 'Investigation notes must be at least 5 characters')
    .max(2000),
  evidenceDocumentUrls: z.array(z.string().trim().min(1)).nullable().optional(),
  proposedResolution: ExceptionResolutionSchema,
  resolutionNotes: z.string().trim().max(1000).nullable().optional(),
});

export const ResolveExceptionSchema = z.object({
  companyId: z.union([z.string(), z.number()]).transform(String),
  exceptionId: z.union([z.string(), z.number()]).transform(String),
  resolvedByEmployeeId: z.union([z.string(), z.number()]).transform(String),
  resolution: ExceptionResolutionSchema.optional(),
  resolutionNotes: z.string().trim().max(1000).nullable().optional(),
  approveResolution: z.boolean().default(true),
  idempotencyKey: z.string().trim().min(4).max(120).optional(),
});

export const ListExceptionsFilterSchema = z.object({
  companyId: z.union([z.string(), z.number()]).transform(String),
  transferId: z.union([z.string(), z.number()]).transform(String).optional(),
  category: TransferExceptionCategorySchema.optional(),
  status: ExceptionStatusSchema.optional(),
});

export type AssignInvestigatorInput = z.infer<typeof AssignInvestigatorSchema>;
export type SubmitInvestigationFindingsInput = z.infer<typeof SubmitInvestigationFindingsSchema>;
export type ResolveExceptionInput = z.infer<typeof ResolveExceptionSchema>;
export type ListExceptionsFilterInput = z.infer<typeof ListExceptionsFilterSchema>;

